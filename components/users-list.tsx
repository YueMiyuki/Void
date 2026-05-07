'use client';

import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { User } from '@/lib/chat-types';

interface UsersListProps {
  users: Record<string, User>;
  currentUserId: string;
  ownerId: string;
  onVote?: (candidateId: string) => void;
  onTransferOwnership?: (targetUserId: string) => void;
  currentVote?: string | null;
  voteCounts?: Record<string, number>;
  eligibleVoters?: number;
}

export function UsersList({
  users,
  currentUserId,
  ownerId,
  onVote,
  onTransferOwnership,
  currentVote,
  voteCounts = {},
  eligibleVoters = 0,
}: UsersListProps) {
  const userList = Object.values(users).sort((a, b) => {
    if (a.isOwner) return -1;
    if (b.isOwner) return 1;
    return a.joinedAt - b.joinedAt;
  });

  const isOwner = currentUserId === ownerId;
  const canVote = !isOwner && Object.keys(users).length > 2; // Need at least 3 users to vote

  return (
    <div className="flex-1 flex flex-col">
      <div className="px-3 py-2 border-b border-border">
        <span className="font-mono text-xs text-muted-foreground">
          CONNECTED_NODES ({userList.length})
        </span>
      </div>
      <ScrollArea className="flex-1">
        <div className="p-2 space-y-1">
          {userList.map((user) => {
            const isCurrentUser = user.id === currentUserId;
            const isUserOwner = user.id === ownerId;
            const hasVotedFor = currentVote === user.id;
            const voteCount = voteCounts[user.id] || 0;
            const showVoteButton =
              canVote && !isCurrentUser && !isUserOwner && onVote;
            const showTransferButton =
              isOwner && !isCurrentUser && !isUserOwner && onTransferOwnership;

            return (
              <div
                key={user.id}
                className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-secondary/50 transition-colors"
              >
                <div
                  className={`w-1.5 h-1.5 rounded-full ${
                    isCurrentUser ? 'bg-primary' : 'bg-accent'
                  }`}
                />
                <span
                  className={`font-mono text-xs truncate flex-1 ${
                    isCurrentUser ? 'text-primary' : 'text-foreground'
                  }`}
                >
                  {user.displayName}
                </span>

                {/* Vote count indicator */}
                {voteCount > 0 && !isUserOwner && (
                  <span className="font-mono text-[9px] px-1 py-0.5 bg-accent/20 text-accent rounded shrink-0">
                    {voteCount}/
                    {eligibleVoters > 0
                      ? Math.ceil(eligibleVoters / 2) + 1
                      : '?'}
                  </span>
                )}

                {/* Vote button for peers */}
                {showVoteButton && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onVote(user.id)}
                    className={`font-mono text-[9px] h-5 px-1 shrink-0 ${
                      hasVotedFor
                        ? 'text-accent bg-accent/20'
                        : 'text-muted-foreground hover:text-primary'
                    }`}
                    title={
                      hasVotedFor
                        ? 'Your current vote'
                        : `Vote for ${user.displayName} as owner`
                    }
                  >
                    {hasVotedFor ? '[VOTED]' : '[VOTE]'}
                  </Button>
                )}

                {showTransferButton && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onTransferOwnership(user.id)}
                    className="font-mono text-[9px] h-5 px-1 shrink-0 text-warning hover:text-warning hover:bg-warning/20"
                    title={`Transfer ownership to ${user.displayName}`}
                  >
                    [TRANSFER]
                  </Button>
                )}

                {isUserOwner && (
                  <span className="font-mono text-[9px] px-1 py-0.5 bg-warning/20 text-warning rounded shrink-0">
                    ROOT
                  </span>
                )}
                {isCurrentUser && !isUserOwner && (
                  <span className="font-mono text-[9px] px-1 py-0.5 bg-primary/20 text-primary rounded shrink-0">
                    YOU
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </ScrollArea>

      {/* Vote info for non-owners */}
      {canVote && (
        <div className="px-3 py-2 border-t border-border">
          <p className="font-mono text-[9px] text-muted-foreground">
            Vote to elect new owner (&gt;50% needed)
          </p>
        </div>
      )}
    </div>
  );
}
