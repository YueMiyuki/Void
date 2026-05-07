'use client';

import { nanoid } from 'nanoid';
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { KeySequenceDialog } from '@/components/key-sequence-dialog';
import { MessageDialog } from '@/components/message-dialog';
import { PendingUsersList } from '@/components/pending-users';
import { SelfDestructTimer } from '@/components/self-destruct-timer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { UsersList } from '@/components/users-list';
import type { Attachment, Message, Room, User } from '@/lib/chat-types';

interface ChatRoomProps {
  room: Room;
  currentUserId: string;
  isOwner: boolean;
  onLeave: (options?: { skipRequest?: boolean }) => Promise<{
    success: boolean;
    error?: string;
  }>;
}

export function ChatRoom({
  room: initialRoom,
  currentUserId,
  isOwner,
  onLeave,
}: ChatRoomProps) {
  const [messages, setMessages] = useState<Message[]>(initialRoom.messages);
  const [users, setUsers] = useState<Record<string, User>>(initialRoom.users);
  const [pendingUsers, setPendingUsers] = useState<Record<string, User>>(
    initialRoom.pendingUsers,
  );
  const [newMessage, setNewMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const initialLastTimestamp = Math.max(
    Date.now(),
    ...initialRoom.messages.map((m) => m.timestamp),
  );
  const lastTimestampRef = useRef(initialLastTimestamp);
  const isPollingRef = useRef(false);
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingAckTimersRef = useRef(
    new Map<string, ReturnType<typeof setTimeout>>(),
  );
  const disassembledToastShownRef = useRef(false);

  const [isDisassembling, setIsDisassembling] = useState(false);
  const [currentVote, setCurrentVote] = useState<string | null>(null);
  const [voteCounts, setVoteCounts] = useState<Record<string, number>>({});
  const [eligibleVoters, setEligibleVoters] = useState(0);
  const [roomOwnerId, setRoomOwnerId] = useState(initialRoom.ownerId);
  const [amIOwner, setAmIOwner] = useState(isOwner);
  const [showDisassembleDialog, setShowDisassembleDialog] = useState(false);
  const [showFileSizeError, setShowFileSizeError] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [transferTargetId, setTransferTargetId] = useState<string | null>(null);
  const [showTransferDialog, setShowTransferDialog] = useState(false);
  const [isTransferringOwnership, setIsTransferringOwnership] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [isSocketConnected, setIsSocketConnected] = useState(false);

  const clearPendingAck = useCallback((clientMessageId: string) => {
    const timer = pendingAckTimersRef.current.get(clientMessageId);
    if (timer) {
      clearTimeout(timer);
      pendingAckTimersRef.current.delete(clientMessageId);
    }
  }, []);

  const appendMessages = useCallback((incoming: Message[]) => {
    if (incoming.length === 0) return;

    setMessages((prev) => {
      const known = new Set(prev.map((m) => m.id));
      const fresh = incoming.filter((m) => !known.has(m.id));
      if (fresh.length === 0) {
        return prev;
      }
      return [...prev, ...fresh];
    });

    lastTimestampRef.current = Math.max(
      lastTimestampRef.current,
      ...incoming.map((m) => m.timestamp),
    );
  }, []);

  const copyToClipboard = useCallback(async (text: string, type: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(type);
      setTimeout(() => setCopied(null), 2000);
    } catch (error) {
      console.error('[v0] Copy failed:', error);
    }
  }, []);

  const handleVote = useCallback(
    async (candidateId: string) => {
      try {
        const res = await fetch(`/api/rooms/${initialRoom.id}/users`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'vote',
            userId: currentUserId,
            targetUserId: candidateId,
          }),
        });

        if (res.ok) {
          const data = await res.json();
          setCurrentVote(candidateId);
          if (data.newOwnerId) {
            setRoomOwnerId(data.newOwnerId);
            setAmIOwner(data.newOwnerId === currentUserId);
            setCurrentVote(null);
            setVoteCounts({});
          }
        }
      } catch (error) {
        console.error('[v0] Vote error:', error);
      }
    },
    [initialRoom.id, currentUserId],
  );

  const executeDisassemble = useCallback(async () => {
    setIsDisassembling(true);
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'destroy',
          roomId: initialRoom.id,
          userId: currentUserId,
        }),
      });

      if (res.ok) {
        void onLeave({ skipRequest: true });
      }
    } catch (error) {
      console.error('[v0] Disassemble error:', error);
    } finally {
      setIsDisassembling(false);
      setShowDisassembleDialog(false);
    }
  }, [initialRoom.id, currentUserId, onLeave]);

  const handleDisassemble = useCallback(() => {
    if (!amIOwner) return;
    setShowDisassembleDialog(true);
  }, [amIOwner]);

  const handleExitRoom = useCallback(async () => {
    const result = await onLeave();
    if (!result.success && result.error) {
      setLeaveError(result.error);
    }
  }, [onLeave]);

  const handleTransferOwnership = useCallback(
    async (targetUserId: string) => {
      if (!amIOwner) return;
      setTransferTargetId(targetUserId);
      setShowTransferDialog(true);
    },
    [amIOwner],
  );

  const confirmTransferOwnership = useCallback(async () => {
    if (!transferTargetId) return;

    setIsTransferringOwnership(true);
    try {
      const res = await fetch(`/api/rooms/${initialRoom.id}/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'transfer_ownership',
          ownerId: currentUserId,
          targetUserId: transferTargetId,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setTransferError(
          data.error || 'Failed to transfer ownership. Please try again.',
        );
        return;
      }

      setUsers((prev) => {
        const next = { ...prev };
        if (next[currentUserId]) {
          next[currentUserId] = { ...next[currentUserId], isOwner: false };
        }
        if (next[transferTargetId]) {
          next[transferTargetId] = { ...next[transferTargetId], isOwner: true };
        }
        return next;
      });
      setRoomOwnerId(transferTargetId);
      setAmIOwner(false);
      setCurrentVote(null);
      setVoteCounts({});
      setEligibleVoters(0);
      setShowTransferDialog(false);
      setTransferTargetId(null);
    } catch {
      setTransferError('Failed to transfer ownership. Please try again.');
    } finally {
      setIsTransferringOwnership(false);
    }
  }, [transferTargetId, initialRoom.id, currentUserId]);

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        // Limit file size to 5MB
        if (file.size > 5 * 1024 * 1024) {
          setShowFileSizeError(true);
          return;
        }
        setSelectedFile(file);
      }
    },
    [],
  );

  const clearSelectedFile = useCallback(() => {
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const uploadFile = useCallback(
    async (file: File): Promise<Attachment | null> => {
      try {
        // Convert file to base64 data URL for in-memory storage
        return new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => {
            const attachment: Attachment = {
              id: nanoid(),
              name: file.name,
              type: file.type,
              size: file.size,
              url: reader.result as string,
            };
            resolve(attachment);
          };
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(file);
        });
      } catch {
        return null;
      }
    },
    [],
  );

  const pollMessages = useCallback(async () => {
    if (isPollingRef.current) {
      return;
    }

    isPollingRef.current = true;
    try {
      const res = await fetch(
        `/api/rooms/${initialRoom.id}/messages?userId=${currentUserId}&since=${lastTimestampRef.current}`,
      );
      if (!res.ok) {
        // Room might be destroyed
        if (res.status === 404 || res.status === 410) {
          if (!disassembledToastShownRef.current) {
            disassembledToastShownRef.current = true;
            toast.warning('Room was disassembled by the owner.');
          }
          setTimeout(() => {
            void onLeave({ skipRequest: true });
          }, 250);
        }
        return;
      }

      const data = await res.json();
      if (data.messages?.length > 0) {
        appendMessages(data.messages as Message[]);
      }

      if (data.users) setUsers(data.users);
      if (data.pendingUsers) setPendingUsers(data.pendingUsers);
      if (data.ownerId) {
        setRoomOwnerId(data.ownerId);
        setAmIOwner(data.ownerId === currentUserId);
      }
      if (data.voteStatus) {
        setVoteCounts(data.voteStatus.voteCounts || {});
        setEligibleVoters(data.voteStatus.eligibleVoters || 0);
        if (data.voteStatus.votes) {
          setCurrentVote(data.voteStatus.votes[currentUserId] || null);
        }
      }
    } catch (error) {
      console.error('[v0] Polling error:', error);
    } finally {
      isPollingRef.current = false;
    }
  }, [appendMessages, currentUserId, initialRoom.id, onLeave]);

  // WebSocket message transport (no message storage)
  useEffect(() => {
    let cancelled = false;

    const clearReconnect = () => {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };

    const connect = () => {
      if (cancelled) return;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws?roomId=${encodeURIComponent(initialRoom.id)}&userId=${encodeURIComponent(currentUserId)}`;
      const socket = new WebSocket(wsUrl);
      socketRef.current = socket;

      socket.onopen = () => {
        setIsSocketConnected(true);
      };

      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data as string) as {
            type?: string;
            message?: Message;
            error?: string;
            clientMessageId?: string;
          };

          if (payload.type === 'ack' && payload.clientMessageId) {
            clearPendingAck(payload.clientMessageId);
            return;
          }

          if (payload.type === 'message' && payload.message) {
            appendMessages([payload.message]);
            return;
          }

          if (payload.type === 'error' && payload.error) {
            console.error('[v0] WS error payload:', payload.error);
          }
        } catch (error) {
          console.error('[v0] WS message parse error:', error);
        }
      };

      socket.onerror = () => {
        socket.close();
      };

      socket.onclose = () => {
        setIsSocketConnected(false);
        if (cancelled) return;
        clearReconnect();
        reconnectTimerRef.current = setTimeout(connect, 1000);
      };
    };

    connect();

    return () => {
      cancelled = true;
      clearReconnect();
      setIsSocketConnected(false);

      for (const timer of pendingAckTimersRef.current.values()) {
        clearTimeout(timer);
      }
      pendingAckTimersRef.current.clear();

      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [appendMessages, clearPendingAck, currentUserId, initialRoom.id]);

  // Poll for updates, including background tabs
  useEffect(() => {
    void pollMessages();

    let interval: ReturnType<typeof setInterval> | undefined;
    let worker: Worker | null = null;

    if (typeof Worker !== 'undefined') {
      worker = new Worker('/poll-worker.js');
      worker.onmessage = (event: MessageEvent<{ type?: string }>) => {
        if (event.data?.type === 'tick') {
          void pollMessages();
        }
      };
      worker.postMessage({ type: 'start', intervalMs: 2000 });
    } else {
      interval = setInterval(() => {
        void pollMessages();
      }, 2000);
    }

    const triggerImmediateSync = () => {
      void pollMessages();
    };

    window.addEventListener('focus', triggerImmediateSync);
    window.addEventListener('pageshow', triggerImmediateSync);
    window.addEventListener('online', triggerImmediateSync);
    document.addEventListener('visibilitychange', triggerImmediateSync);

    return () => {
      if (interval) {
        clearInterval(interval);
      }

      if (worker) {
        worker.terminate();
      }

      window.removeEventListener('focus', triggerImmediateSync);
      window.removeEventListener('pageshow', triggerImmediateSync);
      window.removeEventListener('online', triggerImmediateSync);
      document.removeEventListener('visibilitychange', triggerImmediateSync);
    };
  }, [pollMessages]);

  // Auto scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, []);

  const sendMessage = useCallback(async () => {
    if ((!newMessage.trim() && !selectedFile) || isSending || isUploading)
      return;

    setIsSending(true);
    setIsUploading(!!selectedFile);

    try {
      let attachment: Attachment | undefined;

      if (selectedFile) {
        const uploaded = await uploadFile(selectedFile);
        if (uploaded) {
          attachment = uploaded;
        }
      }

      const socket = socketRef.current;
      if (socket && socket.readyState === WebSocket.OPEN) {
        const clientMessageId = nanoid();
        const timeout = setTimeout(() => {
          pendingAckTimersRef.current.delete(clientMessageId);
          toast.error('Message delivery timed out (no ACK).');
        }, 5000);
        pendingAckTimersRef.current.set(clientMessageId, timeout);

        socket.send(
          JSON.stringify({
            type: 'message',
            clientMessageId,
            content: newMessage.trim(),
            attachment,
          }),
        );

        setNewMessage('');
        clearSelectedFile();
        inputRef.current?.focus();
        return;
      }

      toast.error('Realtime socket is offline. Wait for reconnect.');
    } catch (error) {
      console.error('[v0] Send error:', error);
    } finally {
      setIsSending(false);
      setIsUploading(false);
    }
  }, [
    newMessage,
    selectedFile,
    isSending,
    isUploading,
    uploadFile,
    clearSelectedFile,
  ]);

  const handleApprove = async (userId: string) => {
    try {
      const res = await fetch(`/api/rooms/${initialRoom.id}/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve',
          targetUserId: userId,
          ownerId: currentUserId,
        }),
      });
      if (res.ok) {
        const user = pendingUsers[userId];
        if (user) {
          setPendingUsers((prev) => {
            const next = { ...prev };
            delete next[userId];
            return next;
          });
          setUsers((prev) => ({
            ...prev,
            [userId]: { ...user, isApproved: true },
          }));
        }
      }
    } catch (error) {
      console.error('[v0] Approve error:', error);
    }
  };

  const handleReject = async (userId: string) => {
    try {
      await fetch(`/api/rooms/${initialRoom.id}/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reject',
          targetUserId: userId,
          ownerId: currentUserId,
        }),
      });
      setPendingUsers((prev) => {
        const next = { ...prev };
        delete next[userId];
        return next;
      });
    } catch (error) {
      console.error('[v0] Reject error:', error);
    }
  };

  const formatTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const currentUser = users[currentUserId];

  return (
    <div className="flex flex-col h-[calc(100vh-80px)] max-w-6xl mx-auto">
      {/* Room Header */}
      <div className="border-b border-border px-4 py-3 bg-card/50">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="font-mono text-sm">
              <span className="text-muted-foreground">[</span>
              <span className="text-primary">{initialRoom.slug}</span>
              <span className="text-muted-foreground">]</span>
            </div>
            <span className="text-xs text-muted-foreground font-mono">
              {Object.keys(users).length} user
              {Object.keys(users).length !== 1 ? 's' : ''} online
            </span>
            <span className="text-xs text-muted-foreground font-mono">
              WS:{isSocketConnected ? 'ON' : 'OFF'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <SelfDestructTimer
              roomId={initialRoom.id}
              onDestroyed={() => {
                void onLeave({ skipRequest: true });
              }}
            />
            {amIOwner && (
              <span className="text-xs font-mono px-2 py-0.5 bg-primary/20 text-primary rounded">
                OWNER
              </span>
            )}
            {amIOwner && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleDisassemble}
                disabled={isDisassembling}
                className="font-mono text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
              >
                {isDisassembling ? '[...]' : '[DISASSEMBLE]'}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                void handleExitRoom();
              }}
              className="font-mono text-xs text-muted-foreground hover:text-foreground"
            >
              [EXIT]
            </Button>
          </div>
        </div>

        {/* Copy buttons for owner */}
        {amIOwner && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] text-muted-foreground">
              SHARE:
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => copyToClipboard(initialRoom.slug, 'slug')}
              className="font-mono text-[10px] h-5 px-2 text-muted-foreground hover:text-primary"
            >
              {copied === 'slug' ? '[COPIED]' : '[SLUG]'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => copyToClipboard(initialRoom.id, 'id')}
              className="font-mono text-[10px] h-5 px-2 text-muted-foreground hover:text-primary"
            >
              {copied === 'id' ? '[COPIED]' : '[ID]'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                copyToClipboard(
                  `${window.location.origin}/${initialRoom.slug}`,
                  'url',
                )
              }
              className="font-mono text-[10px] h-5 px-2 text-muted-foreground hover:text-primary"
            >
              {copied === 'url' ? '[COPIED]' : '[URL]'}
            </Button>
          </div>
        )}

        {currentUser && (
          <div className="mt-1 flex items-center gap-2 font-mono text-xs text-muted-foreground">
            <span>
              identity:{' '}
              <span className="text-accent">{currentUser.displayName}</span>
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => copyToClipboard(currentUserId, 'user-id')}
              className="font-mono text-[10px] h-5 px-2 text-muted-foreground hover:text-primary"
            >
              {copied === 'user-id' ? '[COPIED]' : '[USER_ID]'}
            </Button>
          </div>
        )}
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Main Chat Area */}
        <div className="flex-1 flex flex-col">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4" ref={scrollRef}>
            <div className="space-y-2 font-mono text-sm">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col gap-1 ${msg.isSystem ? 'opacity-60' : ''}`}
                >
                  <div className="flex gap-2">
                    <span className="text-muted-foreground shrink-0">
                      [{formatTime(msg.timestamp)}]
                    </span>
                    <span
                      className={`shrink-0 ${
                        msg.isSystem
                          ? 'text-warning'
                          : msg.userId === currentUserId
                            ? 'text-primary'
                            : 'text-accent'
                      }`}
                    >
                      &lt;{msg.displayName}&gt;
                    </span>
                    {msg.content && (
                      <span className="text-foreground break-all">
                        {msg.content}
                      </span>
                    )}
                  </div>
                  {msg.attachment && (
                    <div className="ml-20 mt-1">
                      {msg.attachment.type.startsWith('image/') ? (
                        <a
                          href={msg.attachment.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block"
                        >
                          <div className="relative max-w-xs max-h-48 overflow-hidden rounded border border-border hover:border-primary transition-colors">
                            <Image
                              src={msg.attachment.url}
                              alt={msg.attachment.name}
                              width={320}
                              height={192}
                              className="object-contain"
                              unoptimized
                            />
                          </div>
                        </a>
                      ) : (
                        <a
                          href={msg.attachment.url}
                          download={msg.attachment.name}
                          className="inline-flex items-center gap-2 px-3 py-2 bg-card border border-border rounded hover:border-primary transition-colors"
                        >
                          <span className="text-primary">[FILE]</span>
                          <span className="text-foreground">
                            {msg.attachment.name}
                          </span>
                          <span className="text-muted-foreground text-xs">
                            ({(msg.attachment.size / 1024).toFixed(1)}KB)
                          </span>
                        </a>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Input */}
          <div className="border-t border-border p-4 bg-card/30 space-y-2">
            {/* Selected file preview */}
            {selectedFile && (
              <div className="flex items-center gap-2 px-3 py-2 bg-card border border-border rounded">
                <span className="text-primary font-mono text-xs">[FILE]</span>
                <span className="text-foreground font-mono text-xs truncate flex-1">
                  {selectedFile.name}
                </span>
                <span className="text-muted-foreground font-mono text-xs">
                  ({(selectedFile.size / 1024).toFixed(1)}KB)
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearSelectedFile}
                  className="font-mono text-xs h-5 px-2 text-destructive hover:text-destructive"
                >
                  [X]
                </Button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <span className="font-mono text-primary text-sm shrink-0">
                {currentUser?.displayName || 'anon'}@void:~$
              </span>

              {/* Hidden file input */}
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileSelect}
                className="hidden"
                accept="image/*,.pdf,.txt,.md,.json,.xml,.csv"
              />

              {/* File upload button */}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="font-mono text-xs h-8 px-2 text-muted-foreground hover:text-primary shrink-0"
                disabled={isSending || isUploading}
                title="Attach file (max 5MB)"
              >
                [+FILE]
              </Button>

              <Input
                ref={inputRef}
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="type message..."
                className="flex-1 font-mono text-sm bg-transparent border-none focus-visible:ring-0 focus-visible:ring-offset-0 placeholder:text-muted-foreground/50"
                disabled={isSending || isUploading}
              />
              <Button
                onClick={sendMessage}
                disabled={
                  (!newMessage.trim() && !selectedFile) ||
                  isSending ||
                  isUploading
                }
                size="sm"
                className="font-mono text-xs"
              >
                {isUploading
                  ? 'UPLOADING...'
                  : isSending
                    ? 'SENDING...'
                    : 'SEND'}
              </Button>
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="w-64 border-l border-border bg-card/30 hidden md:flex flex-col">
          <UsersList
            users={users}
            currentUserId={currentUserId}
            ownerId={roomOwnerId}
            onVote={handleVote}
            onTransferOwnership={handleTransferOwnership}
            currentVote={currentVote}
            voteCounts={voteCounts}
            eligibleVoters={eligibleVoters}
          />
          {amIOwner && Object.keys(pendingUsers).length > 0 && (
            <PendingUsersList
              pendingUsers={pendingUsers}
              onApprove={handleApprove}
              onReject={handleReject}
            />
          )}
        </div>
      </div>

      {/* Dialogs */}
      <KeySequenceDialog
        open={showDisassembleDialog}
        onOpenChange={setShowDisassembleDialog}
        title="DISASSEMBLE ROOM"
        description="This will permanently destroy this room and disconnect all users. This action cannot be undone."
        sequence={['X', 'E', 'E', 'E']}
        onComplete={executeDisassemble}
      />

      <MessageDialog
        open={showFileSizeError}
        onOpenChange={setShowFileSizeError}
        title="FILE TOO LARGE"
        description="File size must be less than 5MB"
        buttonText="OK"
        variant="error"
      />

      <ConfirmDialog
        open={showTransferDialog}
        onOpenChange={setShowTransferDialog}
        title="TRANSFER OWNERSHIP"
        description={`Transfer ownership to ${transferTargetId ? users[transferTargetId]?.displayName || 'selected user' : 'selected user'}?\n\nAfter transfer, you cannot disassemble this room unless ownership is returned to you.`}
        confirmText={isTransferringOwnership ? 'TRANSFERRING...' : 'TRANSFER'}
        cancelText="CANCEL"
        onConfirm={() => {
          void confirmTransferOwnership();
        }}
        variant="destructive"
      />

      <MessageDialog
        open={Boolean(leaveError)}
        onOpenChange={(open) => {
          if (!open) setLeaveError(null);
        }}
        title="CANNOT LEAVE ROOM"
        description={leaveError || ''}
        buttonText="OK"
        variant="warning"
      />

      <MessageDialog
        open={Boolean(transferError)}
        onOpenChange={(open) => {
          if (!open) setTransferError(null);
        }}
        title="TRANSFER FAILED"
        description={transferError || ''}
        buttonText="OK"
        variant="error"
      />
    </div>
  );
}
