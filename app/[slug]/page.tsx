import { ChatApp } from '@/components/chat-app';
import { TerminalHeader } from '@/components/terminal-header';

export default function RoomPage() {
  return (
    <main className="min-h-screen bg-background noise-overlay">
      <TerminalHeader />
      <ChatApp />
    </main>
  );
}
