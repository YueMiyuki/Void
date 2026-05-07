export interface User {
  id: string;
  displayName: string;
  isOwner: boolean;
  isApproved: boolean;
  joinedAt: number;
  preApprovalMessage?: string;
}

export interface Attachment {
  id: string;
  name: string;
  type: string;
  size: number;
  url: string;
}

export interface Message {
  id: string;
  userId: string;
  displayName: string;
  content: string;
  timestamp: number;
  isSystem?: boolean;
  attachment?: Attachment;
}

export interface Room {
  id: string;
  slug: string;
  ownerId: string;
  users: Record<string, User>;
  messages: Message[];
  pendingUsers: Record<string, User>;
  createdAt: number;
  lastActivity: number;
  ownerVotes: Record<string, string>; // voterId -> votedForUserId
}

export interface ChatState {
  currentUser: User | null;
  currentRoom: Room | null;
  isConnected: boolean;
  connectionStatus:
    | 'disconnected'
    | 'connecting'
    | 'connected'
    | 'waiting_approval';
}
