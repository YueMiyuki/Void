'use client';

export function AsciiLogo() {
  return (
    <pre className="font-mono text-[10px] sm:text-xs md:text-sm text-primary leading-none select-none tracking-tight">
      {`██╗   ██╗ ██████╗ ██╗██████╗ 
██║   ██║██╔═══██╗██║██╔══██╗
██║   ██║██║   ██║██║██║  ██║
╚██╗ ██╔╝██║   ██║██║██║  ██║
 ╚████╔╝ ╚██████╔╝██║██████╔╝
  ╚═══╝   ╚═════╝ ╚═╝╚═════╝`}
    </pre>
  );
}

export function AsciiDivider() {
  return (
    <div className="font-mono text-[10px] text-border/60 overflow-hidden tracking-widest">
      {'─'.repeat(50)}
    </div>
  );
}

export function AsciiBox({
  children,
  title,
}: {
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <div className="font-mono text-xs">
      <div className="text-border">
        ┌{'─'.repeat(title ? title.length + 4 : 40)}┐
      </div>
      {title && (
        <div className="text-border">
          │ <span className="text-primary">{title}</span> │
        </div>
      )}
      <div className="border-l border-r border-border px-2 py-1 text-foreground">
        {children}
      </div>
      <div className="text-border">
        └{'─'.repeat(title ? title.length + 4 : 40)}┘
      </div>
    </div>
  );
}
