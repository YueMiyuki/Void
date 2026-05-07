'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface MessageDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  buttonText?: string;
  variant?: 'default' | 'error' | 'warning';
}

export function MessageDialog({
  open,
  onOpenChange,
  title,
  description,
  buttonText = 'OK',
  variant = 'default',
}: MessageDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="bg-card border-border font-mono"
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle
            className={`font-mono ${
              variant === 'error'
                ? 'text-destructive'
                : variant === 'warning'
                  ? 'text-warning'
                  : 'text-primary'
            }`}
          >
            {title}
          </DialogTitle>
          <DialogDescription className="font-mono text-muted-foreground">
            {description}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            onClick={() => onOpenChange(false)}
            className="font-mono text-xs"
          >
            [{buttonText}]
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
