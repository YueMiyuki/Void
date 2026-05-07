'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface WaitingRoomProps {
  roomSlug: string;
  displayName: string;
  userId: string;
  onApproved: () => void;
  onCancel: () => void;
}

export function WaitingRoom({
  roomSlug,
  displayName,
  userId,
  onApproved,
  onCancel,
}: WaitingRoomProps) {
  const [status, setStatus] = useState<'pending' | 'approved' | 'rejected'>(
    'pending',
  );
  const [dots, setDots] = useState('');
  const [hasSentMessage, setHasSentMessage] = useState(false);
  const [preMessage, setPreMessage] = useState('');
  const [roomId, setRoomId] = useState<string | null>(null);
  const [resolvedSlug, setResolvedSlug] = useState(roomSlug);

  const handleRoomDisassembled = useCallback(() => {
    toast.warning('Room was disassembled by the owner.');
    setTimeout(onCancel, 250);
  }, [onCancel]);

  // Get room ID
  useEffect(() => {
    const fetchRoomId = async () => {
      const bySlugRes = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'lookup',
          slug: roomSlug.toLowerCase(),
        }),
      });

      if (bySlugRes.ok) {
        const data = await bySlugRes.json();
        setRoomId(data.roomId);
        setResolvedSlug(data.slug || roomSlug.toLowerCase());
        return;
      }

      const byIdRes = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'lookup', roomId: roomSlug }),
      });

      if (byIdRes.ok) {
        const data = await byIdRes.json();
        setRoomId(data.roomId);
        setResolvedSlug(data.slug || roomSlug);
      } else {
        const data = await byIdRes.json().catch(() => ({}));
        if (data.disassembled || byIdRes.status === 410) {
          handleRoomDisassembled();
        }
      }
    };
    fetchRoomId();
  }, [roomSlug, handleRoomDisassembled]);

  // Animate dots
  useEffect(() => {
    const interval = setInterval(() => {
      setDots((prev) => (prev.length >= 3 ? '' : `${prev}.`));
    }, 500);
    return () => clearInterval(interval);
  }, []);

  // Poll for approval status
  useEffect(() => {
    if (!roomId) return;

    const checkStatus = async () => {
      try {
        const res = await fetch(`/api/rooms/${roomId}/users?userId=${userId}`);
        if (res.ok) {
          const data = await res.json();
          if (data.status === 'approved') {
            setStatus('approved');
            setTimeout(onApproved, 1000);
          } else if (data.status === 'not_found') {
            const roomRes = await fetch(
              `/api/rooms?roomId=${roomId}&userId=${userId}`,
            );
            const roomData = await roomRes.json().catch(() => ({}));
            if (roomRes.status === 410 || roomData.disassembled) {
              handleRoomDisassembled();
            } else if (hasSentMessage) {
              setStatus('rejected');
            }
          }
        } else if (res.status === 410) {
          handleRoomDisassembled();
        }
      } catch (error) {
        console.error('[v0] Status check error:', error);
      }
    };

    const interval = setInterval(checkStatus, 2000);
    return () => clearInterval(interval);
  }, [roomId, userId, hasSentMessage, onApproved, handleRoomDisassembled]);

  const sendPreApprovalMessage = async () => {
    if (!roomId || hasSentMessage) return;

    try {
      await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'join',
          roomId,
          slug: resolvedSlug,
          userId,
          displayName,
          preApprovalMessage: preMessage.trim() || undefined,
        }),
      });
      setHasSentMessage(true);
    } catch (error) {
      console.error('[v0] Send message error:', error);
    }
  };

  if (status === 'rejected') {
    return (
      <div className="p-6 bg-card border border-destructive/30 rounded-lg max-w-md mx-auto text-center">
        <div className="font-mono text-destructive text-lg mb-4">
          ACCESS_DENIED
        </div>
        <p className="font-mono text-sm text-muted-foreground mb-4">
          Your request to join [{roomSlug}] was rejected.
        </p>
        <Button onClick={onCancel} variant="outline" className="font-mono">
          [RETURN]
        </Button>
      </div>
    );
  }

  if (status === 'approved') {
    return (
      <div className="p-6 bg-card border border-primary/30 rounded-lg max-w-md mx-auto text-center">
        <div className="font-mono text-primary text-lg mb-2">
          ACCESS_GRANTED
        </div>
        <p className="font-mono text-sm text-muted-foreground">
          Connecting to secure channel{dots}
        </p>
      </div>
    );
  }

  return (
    <div className="p-6 bg-card border border-border rounded-lg max-w-md mx-auto">
      <div className="text-center mb-6">
        <div className="font-mono text-lg text-warning mb-2">
          AWAITING_AUTHORIZATION{dots}
        </div>
        <p className="font-mono text-sm text-muted-foreground">
          Room owner must approve your access request
        </p>
      </div>

      <div className="space-y-3 font-mono text-xs">
        <div className="flex justify-between text-muted-foreground">
          <span>TARGET_ROOM:</span>
          <span className="text-primary">{roomSlug}</span>
        </div>
        <div className="flex justify-between text-muted-foreground">
          <span>YOUR_IDENTITY:</span>
          <span className="text-accent">{displayName}</span>
        </div>
        <div className="flex justify-between text-muted-foreground">
          <span>STATUS:</span>
          <span className="text-warning">PENDING</span>
        </div>
      </div>

      {!hasSentMessage && (
        <div className="mt-6 space-y-3">
          <div className="font-mono text-xs text-muted-foreground">
            OPTIONAL: Send a message to the room owner (one-time only)
          </div>
          <Input
            value={preMessage}
            onChange={(e) => setPreMessage(e.target.value)}
            placeholder="Your message to the owner..."
            className="font-mono text-sm"
            maxLength={200}
          />
          <Button
            onClick={sendPreApprovalMessage}
            className="w-full font-mono text-sm"
          >
            SEND_REQUEST
          </Button>
        </div>
      )}

      {hasSentMessage && (
        <div className="mt-6 p-3 bg-secondary/50 rounded border border-border">
          <div className="font-mono text-xs text-muted-foreground mb-1">
            REQUEST_SENT
          </div>
          <div className="font-mono text-sm text-foreground/80">
            {preMessage || '(No message attached)'}
          </div>
        </div>
      )}

      <Button
        onClick={onCancel}
        variant="ghost"
        className="w-full mt-4 font-mono text-sm text-muted-foreground"
      >
        [CANCEL]
      </Button>
    </div>
  );
}
