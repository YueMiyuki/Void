'use client';

import { useEffect, useState } from 'react';

export function TerminalHeader() {
  const [time, setTime] = useState<string>('');

  useEffect(() => {
    const updateTime = () => {
      setTime(
        new Date().toLocaleTimeString('en-US', {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
      <div className="flex items-center justify-between px-4 py-3 max-w-6xl mx-auto">
        <div className="flex items-center gap-3">
          <div className="flex gap-1.5">
            <div className="w-3 h-3 rounded-full bg-destructive/60" />
            <div className="w-3 h-3 rounded-full bg-warning/60" />
            <div className="w-3 h-3 rounded-full bg-primary/60" />
          </div>
          <div className="font-mono text-sm text-muted-foreground">
            <span className="text-primary">anon</span>
            <span className="text-muted-foreground">@</span>
            <span className="text-accent">void</span>
            <span className="text-muted-foreground">:</span>
            <span className="text-foreground">~</span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden sm:flex items-center gap-2 font-mono text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              SECURE
            </span>
            <span className="text-border">|</span>
            <span>E2E</span>
          </div>
          <div className="font-mono text-sm text-primary tabular-nums">
            {time}
          </div>
        </div>
      </div>
    </header>
  );
}
