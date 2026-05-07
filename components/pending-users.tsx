'use client';

import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { User } from '@/lib/chat-types';

interface PendingUsersListProps {
  pendingUsers: Record<string, User>;
  onApprove: (userId: string) => void;
  onReject: (userId: string) => void;
}

export function PendingUsersList({
  pendingUsers,
  onApprove,
  onReject,
}: PendingUsersListProps) {
  const pendingList = Object.values(pendingUsers);

  if (pendingList.length === 0) return null;

  return (
    <div className="border-t border-border">
      <div className="px-3 py-2 border-b border-border">
        <span className="font-mono text-xs text-warning">
          PENDING_REQUESTS ({pendingList.length})
        </span>
      </div>
      <ScrollArea className="max-h-48">
        <div className="p-2 space-y-2">
          {pendingList.map((user) => (
            <div
              key={user.id}
              className="p-2 bg-secondary/50 rounded border border-border"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-mono text-xs text-accent">
                  {user.displayName}
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {new Date(user.joinedAt).toLocaleTimeString('en-US', {
                    hour12: false,
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>

              {user.preApprovalMessage && (
                <div className="mb-2 p-1.5 bg-background/50 rounded font-mono text-[11px] text-foreground/80 border border-border/50">
                  &quot;{user.preApprovalMessage}&quot;
                </div>
              )}

              <div className="flex gap-1">
                <Button
                  size="sm"
                  onClick={() => onApprove(user.id)}
                  className="flex-1 h-6 font-mono text-[10px] bg-primary/20 hover:bg-primary/30 text-primary border border-primary/30"
                >
                  APPROVE
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onReject(user.id)}
                  className="flex-1 h-6 font-mono text-[10px] text-destructive hover:text-destructive hover:bg-destructive/10"
                >
                  REJECT
                </Button>
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}
