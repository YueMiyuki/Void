'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface KeySequenceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  sequence: string[];
  onComplete: () => void;
}

export function KeySequenceDialog({
  open,
  onOpenChange,
  title,
  description,
  sequence,
  onComplete,
}: KeySequenceDialogProps) {
  const [progress, setProgress] = useState<number>(0);

  // Reset progress when dialog opens/closes
  useEffect(() => {
    if (open) {
      setProgress(0);
    }
  }, [open]);

  const handleKeyPress = useCallback(
    (key: string) => {
      const expectedKey = sequence[progress]?.toUpperCase();
      const pressedKey = key.toUpperCase();

      if (pressedKey === expectedKey) {
        const newProgress = progress + 1;
        setProgress(newProgress);

        if (newProgress === sequence.length) {
          onComplete();
        }
      } else {
        // Reset on wrong key
        setProgress(0);
      }
    },
    [progress, sequence, onComplete],
  );

  // Listen for keyboard events
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Only handle single character keys
      if (e.key.length === 1) {
        handleKeyPress(e.key);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, handleKeyPress]);

  const handleClose = () => {
    setProgress(0);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="bg-card border-2 border-destructive font-mono sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-mono text-destructive text-center text-lg">
            {title}
          </DialogTitle>
          <DialogDescription className="font-mono text-muted-foreground text-center whitespace-pre-line">
            {description}
          </DialogDescription>
        </DialogHeader>

        <div className="py-6">
          {/* Key sequence boxes */}
          <div className="flex justify-center gap-3">
            {[...sequence.entries()].map(([pos, key]) => (
              <div
                key={pos}
                className={`
                  w-14 h-14 flex items-center justify-center
                  border-2 rounded font-mono text-xl font-bold
                  transition-all duration-200
                  ${
                    pos < progress
                      ? 'border-destructive bg-destructive/20 text-destructive'
                      : 'border-border bg-card text-muted-foreground'
                  }
                `}
              >
                {key}
              </div>
            ))}
          </div>

          {/* Progress indicator */}
          <p className="text-center font-mono text-xs text-muted-foreground mt-4">
            Press keys in sequence: {sequence.join(' - ')}
          </p>
          <p className="text-center font-mono text-[10px] text-muted-foreground/60 mt-1">
            Progress: {progress}/{sequence.length}
          </p>
        </div>

        <div className="flex justify-center">
          <Button
            variant="ghost"
            onClick={handleClose}
            className="font-mono text-xs text-muted-foreground hover:text-foreground"
          >
            [CANCEL]
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
