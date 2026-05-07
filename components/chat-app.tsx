'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChatRoom } from '@/components/chat-room';
import { HomeScreen } from '@/components/home-screen';
import { MessageDialog } from '@/components/message-dialog';
import { WaitingRoom } from '@/components/waiting-room';
import type { Room } from '@/lib/chat-types';
import { generateUserId, generateUsername } from '@/lib/username-generator';

type AppState = 'loading' | 'home' | 'waiting' | 'chat';

interface UserData {
  userId: string;
  displayName: string;
}

export function ChatApp() {
  const [appState, setAppState] = useState<AppState>('loading');
  const [userData, setUserData] = useState<UserData | null>(null);
  const [currentRoom, setCurrentRoom] = useState<Room | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [joiningSlug, setJoiningSlug] = useState<string | null>(null);
  const [errorDialog, setErrorDialog] = useState<{
    open: boolean;
    title: string;
    message: string;
  }>({
    open: false,
    title: '',
    message: '',
  });

  // Initialize user
  useEffect(() => {
    const storedUser = sessionStorage.getItem('void_user');
    if (storedUser) {
      try {
        const parsed = JSON.parse(storedUser);
        setUserData(parsed);
      } catch {
        // Generate new user
        const newUser = {
          userId: generateUserId(),
          displayName: generateUsername(),
        };
        sessionStorage.setItem('void_user', JSON.stringify(newUser));
        setUserData(newUser);
      }
    } else {
      const newUser = {
        userId: generateUserId(),
        displayName: generateUsername(),
      };
      sessionStorage.setItem('void_user', JSON.stringify(newUser));
      setUserData(newUser);
    }

    // Check URL for room slug
    const path = window.location.pathname.slice(1);
    if (path && path !== '') {
      setJoiningSlug(path);
      setAppState('waiting');
    } else {
      setAppState('home');
    }
  }, []);

  const handleDisplayNameChange = useCallback(
    (name: string) => {
      if (!userData) return;
      const updated = { ...userData, displayName: name };
      sessionStorage.setItem('void_user', JSON.stringify(updated));
      setUserData(updated);
    },
    [userData],
  );

  const handleRegenerateIdentity = useCallback(() => {
    const newUser = {
      userId: generateUserId(),
      displayName: generateUsername(),
    };
    sessionStorage.setItem('void_user', JSON.stringify(newUser));
    setUserData(newUser);
  }, []);

  const handleCreateRoom = useCallback(
    async (customName?: string) => {
      if (!userData) return;

      try {
        const res = await fetch('/api/rooms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'create',
            userId: userData.userId,
            displayName: userData.displayName,
            customSlug: customName,
          }),
        });

        if (res.ok) {
          const data = await res.json();
          setCurrentRoom(data.room);
          setIsOwner(true);
          setAppState('chat');

          // Update URL
          window.history.pushState({}, '', `/${data.room.slug}`);
        }
      } catch (error) {
        console.error('[v0] Create room error:', error);
      }
    },
    [userData],
  );

  const handleJoinRoom = useCallback(
    async (slugOrId: string) => {
      if (!userData) return;

      try {
        const input = slugOrId.trim();
        const normalizedSlug = input.toLowerCase();

        // First, check by slug (normalized), then by room ID.
        const checkRes = await fetch('/api/rooms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'lookup',
            slug: normalizedSlug,
          }),
        });

        let resolvedSlug = normalizedSlug;
        let resolvedRoomId: string | null = null;

        if (!checkRes.ok) {
          // Try as room ID
          const checkIdRes = await fetch('/api/rooms', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'lookup',
              roomId: input,
            }),
          });

          if (!checkIdRes.ok) {
            const errorData = await checkIdRes.json().catch(() => ({}));
            setErrorDialog({
              open: true,
              title: errorData.disassembled
                ? 'ROOM DISASSEMBLED'
                : 'ROOM NOT FOUND',
              message: errorData.disassembled
                ? 'This room was disassembled by its owner. You can try reconnecting for up to 1 minute to see this notice.'
                : 'The room you are looking for does not exist or has been destroyed.',
            });
            return;
          }

          const idData = await checkIdRes.json();
          resolvedSlug = idData.slug;
          resolvedRoomId = idData.roomId;
        } else {
          const slugData = await checkRes.json();
          resolvedSlug = slugData.slug;
          resolvedRoomId = slugData.roomId;
        }

        // Request to join
        const joinRes = await fetch('/api/rooms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'join',
            slug: resolvedSlug,
            roomId: resolvedRoomId,
            userId: userData.userId,
            displayName: userData.displayName,
          }),
        });

        if (joinRes.ok) {
          const joinData = await joinRes.json();

          // Check if user is owner (auto-approved)
          if (joinData.room.ownerId === userData.userId) {
            setCurrentRoom(joinData.room);
            setIsOwner(true);
            setAppState('chat');
            window.history.pushState({}, '', `/${resolvedSlug}`);
          } else {
            // Check if already approved
            const statusRes = await fetch(
              `/api/rooms/${joinData.room.id}/users?userId=${userData.userId}`,
            );
            const statusData = await statusRes.json();

            if (statusData.status === 'approved') {
              // Fetch full room data
              const roomRes = await fetch(
                `/api/rooms?roomId=${joinData.room.id}&userId=${userData.userId}`,
              );
              const roomData = await roomRes.json();
              setCurrentRoom(roomData.room);
              setIsOwner(false);
              setAppState('chat');
              window.history.pushState({}, '', `/${resolvedSlug}`);
            } else {
              // Go to waiting room
              setJoiningSlug(resolvedSlug);
              setAppState('waiting');
              window.history.pushState({}, '', `/${resolvedSlug}`);
            }
          }
        }
      } catch (error) {
        console.error('[v0] Join room error:', error);
        setErrorDialog({
          open: true,
          title: 'CONNECTION FAILED',
          message:
            'Failed to join the room. Please check your connection and try again.',
        });
      }
    },
    [userData],
  );

  const handleApproved = useCallback(async () => {
    if (!userData || !joiningSlug) return;

    try {
      const res = await fetch(
        `/api/rooms?slug=${joiningSlug}&userId=${userData.userId}`,
      );
      if (res.ok) {
        const data = await res.json();
        setCurrentRoom(data.room);
        setIsOwner(false);
        setAppState('chat');
      }
    } catch (error) {
      console.error('[v0] Fetch room error:', error);
    }
  }, [userData, joiningSlug]);

  const handleLeaveRoom = useCallback(
    async ({ skipRequest = false }: { skipRequest?: boolean } = {}) => {
      if (!userData || !currentRoom) {
        return { success: false, error: 'No active room' };
      }

      if (skipRequest) {
        setCurrentRoom(null);
        setIsOwner(false);
        setJoiningSlug(null);
        setAppState('home');
        window.history.pushState({}, '', '/');
        return { success: true };
      }

      try {
        const res = await fetch(`/api/rooms/${currentRoom.id}/users`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'leave',
            userId: userData.userId,
          }),
        });

        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          return {
            success: false,
            error: data.error || 'Failed to leave room',
          };
        }

        setCurrentRoom(null);
        setIsOwner(false);
        setJoiningSlug(null);
        setAppState('home');
        window.history.pushState({}, '', '/');
        return { success: true };
      } catch (error) {
        console.error('[v0] Leave room error:', error);
        return {
          success: false,
          error: 'Failed to leave room. Please try again.',
        };
      }
    },
    [userData, currentRoom],
  );

  const handleCancelJoin = useCallback(() => {
    setJoiningSlug(null);
    setAppState('home');
    window.history.pushState({}, '', '/');
  }, []);

  if (appState === 'loading' || !userData) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="font-mono text-primary animate-pulse">
          INITIALIZING SECURE CONNECTION...
        </div>
      </div>
    );
  }

  if (appState === 'waiting' && joiningSlug) {
    return (
      <div className="min-h-[calc(100vh-80px)] flex items-center justify-center p-4">
        <WaitingRoom
          roomSlug={joiningSlug}
          displayName={userData.displayName}
          userId={userData.userId}
          onApproved={handleApproved}
          onCancel={handleCancelJoin}
        />
      </div>
    );
  }

  if (appState === 'chat' && currentRoom) {
    return (
      <ChatRoom
        room={currentRoom}
        currentUserId={userData.userId}
        isOwner={isOwner}
        onLeave={handleLeaveRoom}
      />
    );
  }

  return (
    <>
      <HomeScreen
        userId={userData.userId}
        displayName={userData.displayName}
        onDisplayNameChange={handleDisplayNameChange}
        onRegenerateIdentity={handleRegenerateIdentity}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
      />

      <MessageDialog
        open={errorDialog.open}
        onOpenChange={(open) => setErrorDialog((prev) => ({ ...prev, open }))}
        title={errorDialog.title}
        description={errorDialog.message}
        buttonText="OK"
        variant="error"
      />
    </>
  );
}
