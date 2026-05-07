'use client';

import { useState } from 'react';
import { AsciiDivider, AsciiLogo } from '@/components/ascii-logo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { generateHashSlug, generateRoomSlug } from '@/lib/username-generator';

interface HomeScreenProps {
  userId: string;
  displayName: string;
  onDisplayNameChange: (name: string) => void;
  onRegenerateIdentity: () => void;
  onCreateRoom: (customName?: string) => void;
  onJoinRoom: (slugOrId: string) => void;
}

export function HomeScreen({
  userId,
  displayName,
  onDisplayNameChange,
  onRegenerateIdentity,
  onCreateRoom,
  onJoinRoom,
}: HomeScreenProps) {
  const [joinInput, setJoinInput] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [tempName, setTempName] = useState(displayName);
  const [channelNameMode, setChannelNameMode] = useState<'text' | 'hash'>(
    'text',
  );
  const [customRoomName, setCustomRoomName] = useState(() =>
    generateRoomSlug(),
  );
  const [editingChannelName, setEditingChannelName] = useState(false);
  const [tempChannelName, setTempChannelName] = useState('');
  const [error, setError] = useState('');

  const regenerateChannelName = () => {
    if (channelNameMode === 'text') {
      setCustomRoomName(generateRoomSlug());
    } else {
      setCustomRoomName(generateHashSlug());
    }
  };

  const toggleChannelMode = () => {
    const newMode = channelNameMode === 'text' ? 'hash' : 'text';
    setChannelNameMode(newMode);
    if (newMode === 'text') {
      setCustomRoomName(generateRoomSlug());
    } else {
      setCustomRoomName(generateHashSlug());
    }
  };

  const handleJoin = () => {
    const input = joinInput.trim();
    if (!input) {
      setError('Enter a room ID or slug');
      return;
    }
    setError('');
    onJoinRoom(input);
  };

  const handleNameSave = () => {
    const name = tempName.trim();
    if (name.length < 2) {
      setError('Name must be at least 2 characters');
      return;
    }
    if (name.length > 24) {
      setError('Name must be 24 characters or less');
      return;
    }
    setError('');
    onDisplayNameChange(name);
    setEditingName(false);
  };

  return (
    <div className="min-h-[calc(100vh-80px)] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-lg space-y-8">
        {/* Logo */}
        <div className="text-center">
          <AsciiLogo />
          <p className="font-mono text-sm text-muted-foreground mt-4">
            anonymous • encrypted • ephemeral
          </p>
        </div>

        <AsciiDivider />

        {/* Identity Section */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-muted-foreground">
              YOUR_IDENTITY
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setEditingName(!editingName);
                  setTempName(displayName);
                }}
                className="font-mono text-xs text-primary h-6 px-2"
              >
                [{editingName ? 'CANCEL' : 'EDIT'}]
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={onRegenerateIdentity}
                className="font-mono text-xs text-muted-foreground hover:text-primary h-6 px-2"
                title="Generate new random identity"
              >
                [REGEN]
              </Button>
            </div>
          </div>

          {editingName ? (
            <div className="flex gap-2">
              <Input
                value={tempName}
                onChange={(e) => setTempName(e.target.value)}
                placeholder="Enter display name"
                className="font-mono text-sm flex-1"
                maxLength={24}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleNameSave();
                  if (e.key === 'Escape') {
                    setEditingName(false);
                    setTempName(displayName);
                  }
                }}
              />
              <Button
                onClick={handleNameSave}
                size="sm"
                className="font-mono text-xs"
              >
                SAVE
              </Button>
            </div>
          ) : (
            <div className="p-3 bg-card border border-border rounded font-mono">
              <span className="text-primary">{displayName}</span>
              <span className="text-muted-foreground text-xs ml-2">
                #{userId.slice(0, 8)}
              </span>
            </div>
          )}
        </div>

        <AsciiDivider />

        {/* Create Room */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-muted-foreground">
              CHANNEL_NAME
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={toggleChannelMode}
                className="font-mono text-xs text-muted-foreground hover:text-primary h-6 px-2"
                title={`Switch to ${channelNameMode === 'text' ? 'hash' : 'text'} mode`}
              >
                [{channelNameMode === 'text' ? 'TEXT' : 'HASH'}]
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setEditingChannelName(!editingChannelName);
                  setTempChannelName(customRoomName);
                }}
                className="font-mono text-xs text-primary h-6 px-2"
              >
                [{editingChannelName ? 'CANCEL' : 'EDIT'}]
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={regenerateChannelName}
                className="font-mono text-xs text-muted-foreground hover:text-primary h-6 px-2"
                title="Generate random channel name"
              >
                [REGEN]
              </Button>
            </div>
          </div>

          {editingChannelName ? (
            <div className="flex gap-2">
              <Input
                value={tempChannelName}
                onChange={(e) =>
                  setTempChannelName(
                    e.target.value
                      .toLowerCase()
                      .replace(
                        /[^a-z0-9-]/g,
                        channelNameMode === 'hash' ? '' : '-',
                      ),
                  )
                }
                placeholder={
                  channelNameMode === 'text' ? 'custom-name' : 'a1b2c3d4'
                }
                className="font-mono text-sm flex-1"
                maxLength={32}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setCustomRoomName(tempChannelName);
                    setEditingChannelName(false);
                  }
                  if (e.key === 'Escape') {
                    setEditingChannelName(false);
                    setTempChannelName(customRoomName);
                  }
                }}
              />
              <Button
                onClick={() => {
                  setCustomRoomName(tempChannelName);
                  setEditingChannelName(false);
                }}
                size="sm"
                className="font-mono text-xs"
              >
                SAVE
              </Button>
            </div>
          ) : (
            <div className="p-3 bg-card border border-border rounded font-mono">
              <span className="text-primary">{customRoomName}</span>
              <span className="text-muted-foreground text-xs ml-2">
                {channelNameMode === 'text' ? '(text-id)' : '(hash)'}
              </span>
            </div>
          )}

          <Button
            onClick={() => onCreateRoom(customRoomName.trim() || undefined)}
            className="w-full font-mono text-sm h-12 bg-primary/90 hover:bg-primary glow-border"
          >
            <span className="mr-2">+</span>
            INITIALIZE_SECURE_CHANNEL
          </Button>
          <p className="font-mono text-[10px] text-muted-foreground text-center">
            You will become the room owner and can approve who joins
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex-1 h-px bg-border" />
          <span className="font-mono text-xs text-muted-foreground">OR</span>
          <div className="flex-1 h-px bg-border" />
        </div>

        {/* Join Room */}
        <div className="space-y-3">
          <span className="font-mono text-xs text-muted-foreground block">
            JOIN_EXISTING_ROOM
          </span>
          <div className="flex gap-2">
            <Input
              value={joinInput}
              onChange={(e) => {
                setJoinInput(e.target.value);
                setError('');
              }}
              placeholder="room-slug or room-id..."
              className="font-mono text-sm flex-1"
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleJoin();
              }}
            />
            <Button
              onClick={handleJoin}
              variant="outline"
              className="font-mono text-sm shrink-0 text-foreground! bg-card! hover:text-primary! hover:bg-primary/10! hover:border-primary/50! transition-colors"
            >
              CONNECT
            </Button>
          </div>
          <p className="font-mono text-[10px] text-muted-foreground">
            Enter the room slug (e.g., shadow-runner-x4k2) or room ID
          </p>
        </div>

        {error && (
          <div className="p-2 bg-destructive/10 border border-destructive/30 rounded">
            <span className="font-mono text-xs text-destructive">{error}</span>
          </div>
        )}

        {/* Footer Info */}
        <div className="pt-8 space-y-2">
          <AsciiDivider />
          <div className="font-mono text-[10px] text-muted-foreground/60 text-center space-y-1">
            <p>All communications are ephemeral and not stored anywhere.</p>
            <p>No logs • No tracking • No persistence</p>
          </div>
        </div>
      </div>
    </div>
  );
}
