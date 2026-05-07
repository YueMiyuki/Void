'use client';

import { useCallback, useEffect, useState } from 'react';

interface SelfDestructTimerProps {
  roomId: string;
  onDestroyed: () => void;
}

export function SelfDestructTimer({
  roomId,
  onDestroyed,
}: SelfDestructTimerProps) {
  const [timeRemaining, setTimeRemaining] = useState<number | null>(null);
  const [isLow, setIsLow] = useState(false);

  const fetchTimeRemaining = useCallback(async () => {
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'time_remaining',
          roomId,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        if (data.destroyed) {
          onDestroyed();
        }
        return;
      }

      const data = await res.json();
      setTimeRemaining(data.timeRemaining);
    } catch {
      // Ignore errors
    }
  }, [roomId, onDestroyed]);

  useEffect(() => {
    fetchTimeRemaining();

    // Fetch every 30 seconds to sync with server
    const syncInterval = setInterval(fetchTimeRemaining, 30000);

    // Local countdown every second
    const countdownInterval = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev === null) return null;
        const next = prev - 1000;
        if (next <= 0) {
          onDestroyed();
          return 0;
        }
        return next;
      });
    }, 1000);

    return () => {
      clearInterval(syncInterval);
      clearInterval(countdownInterval);
    };
  }, [fetchTimeRemaining, onDestroyed]);

  useEffect(() => {
    if (timeRemaining !== null) {
      // Flash warning when under 10 minutes
      setIsLow(timeRemaining < 10 * 60 * 1000);
    }
  }, [timeRemaining]);

  const formatTime = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  if (timeRemaining === null) {
    return (
      <div className="font-mono text-[10px] text-muted-foreground">
        SELF-DESTRUCT: --:--
      </div>
    );
  }

  return (
    <div
      className={`font-mono text-[10px] ${isLow ? 'text-destructive animate-pulse' : 'text-muted-foreground'}`}
    >
      SELF-DESTRUCT: {formatTime(timeRemaining)}
    </div>
  );
}
