import { nanoid } from 'nanoid';
import type { Attachment, Message, Room, User } from './chat-types';
import {
  generateRoomId,
  generateRoomSlug,
  generateUserId,
  generateUsername,
} from './username-generator';

// KV Store interface for Cloudflare Workers KV
// Falls back to in-memory store for local development
interface KVStore {
  get(key: string): Promise<string | null>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number },
  ): Promise<void>;
  delete(key: string): Promise<void>;
  list(options?: { prefix?: string }): Promise<{ keys: { name: string }[] }>;
}

// In-memory fallback for development
class MemoryKV implements KVStore {
  private store = new Map<string, { value: string; expires?: number }>();

  async get(key: string): Promise<string | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expires && Date.now() > entry.expires) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  async put(
    key: string,
    value: string,
    options?: { expirationTtl?: number },
  ): Promise<void> {
    this.store.set(key, {
      value,
      expires: options?.expirationTtl
        ? Date.now() + options.expirationTtl * 1000
        : undefined,
    });
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }

  async list(options?: {
    prefix?: string;
  }): Promise<{ keys: { name: string }[] }> {
    const keys: { name: string }[] = [];
    for (const key of this.store.keys()) {
      if (!options?.prefix || key.startsWith(options.prefix)) {
        const entry = this.store.get(key);
        if (entry && (!entry.expires || Date.now() <= entry.expires)) {
          keys.push({ name: key });
        }
      }
    }
    return { keys };
  }
}

// Singleton memory store for development
const memoryKV = new MemoryKV();

type GlobalWithKV = typeof globalThis & {
  VOID_KV?: KVStore;
  __VOID_MEMORY_KV_NOTICE_SHOWN__?: boolean;
};

// Get KV store - uses Cloudflare KV in production, memory in development
function getKV(): KVStore {
  // In Cloudflare Workers, the KV namespace is bound via wrangler.toml
  // Access it via the global scope or environment
  const globalScope = globalThis as GlobalWithKV;
  if (globalScope.VOID_KV) {
    return globalScope.VOID_KV;
  }

  const isDev =
    typeof process === 'undefined' || process.env.NODE_ENV !== 'production';
  if (isDev && !globalScope.__VOID_MEMORY_KV_NOTICE_SHOWN__) {
    console.warn(
      '[void] Using in-memory KV fallback. Data is ephemeral and local-only. For production on Cloudflare Workers, bind VOID_KV.',
    );
    globalScope.__VOID_MEMORY_KV_NOTICE_SHOWN__ = true;
  }

  return memoryKV;
}

const ROOM_PREFIX = 'room:';
const SLUG_PREFIX = 'slug:';
const DISASSEMBLED_PREFIX = 'disassembled:';
const ROOM_TTL = 3600; // 1 hour TTL for rooms
const DISASSEMBLED_TTL = 60; // Keep room disassembled signal for 1 minute

async function getRoom(roomId: string): Promise<Room | null> {
  const kv = getKV();
  const data = await kv.get(`${ROOM_PREFIX}${roomId}`);
  if (!data) return null;
  return JSON.parse(data) as Room;
}

async function saveRoom(room: Room): Promise<void> {
  const kv = getKV();
  // Persist room metadata only; messages are stored as independent ephemeral keys
  const roomWithoutMessages: Room = {
    ...room,
    messages: [],
  };

  await kv.put(
    `${ROOM_PREFIX}${room.id}`,
    JSON.stringify(roomWithoutMessages),
    {
      expirationTtl: ROOM_TTL,
    },
  );
  await kv.put(`${SLUG_PREFIX}${room.slug}`, room.id, {
    expirationTtl: ROOM_TTL,
  });
}

async function putSystemMessage(
  _roomId: string,
  content: string,
): Promise<void> {
  void content;
}

export async function getRoomMessages(
  _roomId: string,
  _since?: number,
): Promise<Message[]> {
  return [];
}

async function deleteRoom(room: Room): Promise<void> {
  const kv = getKV();
  await kv.delete(`${ROOM_PREFIX}${room.id}`);
  await kv.delete(`${SLUG_PREFIX}${room.slug}`);
}

async function getRoomIdBySlug(slug: string): Promise<string | null> {
  const kv = getKV();
  return await kv.get(`${SLUG_PREFIX}${slug}`);
}

async function markRoomDisassembled(roomId: string): Promise<void> {
  const kv = getKV();
  await kv.put(`${DISASSEMBLED_PREFIX}${roomId}`, '1', {
    expirationTtl: DISASSEMBLED_TTL,
  });
}

export async function isRoomDisassembled(roomId: string): Promise<boolean> {
  const kv = getKV();
  const value = await kv.get(`${DISASSEMBLED_PREFIX}${roomId}`);
  return value === '1';
}

export async function createRoom(
  ownerId: string,
  ownerDisplayName: string,
  customSlug?: string,
): Promise<Room> {
  const roomId = generateRoomId();
  let slug =
    customSlug && customSlug.length >= 3 ? customSlug : generateRoomSlug();

  // Ensure slug is unique
  const existingRoomId = await getRoomIdBySlug(slug);
  if (existingRoomId) {
    slug = generateRoomSlug(); // Fallback to generated slug
  }

  const owner: User = {
    id: ownerId,
    displayName: ownerDisplayName,
    isOwner: true,
    isApproved: true,
    joinedAt: Date.now(),
  };

  const now = Date.now();
  const room: Room = {
    id: roomId,
    slug,
    ownerId,
    users: { [ownerId]: owner },
    messages: [],
    pendingUsers: {},
    createdAt: now,
    lastActivity: now,
    ownerVotes: {},
  };

  await saveRoom(room);
  return room;
}

export async function getRoomBySlug(slug: string): Promise<Room | null> {
  const roomId = await getRoomIdBySlug(slug);
  if (!roomId) return null;
  return await getRoom(roomId);
}

export async function getRoomById(roomId: string): Promise<Room | null> {
  return await getRoom(roomId);
}

export async function requestJoinRoom(
  roomId: string,
  userId: string,
  displayName: string,
  preApprovalMessage?: string,
): Promise<{ success: boolean; error?: string }> {
  const room = await getRoom(roomId);
  if (!room) return { success: false, error: 'Room not found' };

  if (room.users[userId]) {
    return { success: true };
  }

  if (room.pendingUsers[userId]) {
    if (preApprovalMessage) {
      room.pendingUsers[userId].preApprovalMessage = preApprovalMessage;
      await saveRoom(room);
    }
    return { success: true };
  }

  const pendingUser: User = {
    id: userId,
    displayName,
    isOwner: false,
    isApproved: false,
    joinedAt: Date.now(),
    preApprovalMessage,
  };

  room.pendingUsers[userId] = pendingUser;

  await putSystemMessage(
    room.id,
    `${displayName} is requesting to join the room.${preApprovalMessage ? ` Message: "${preApprovalMessage}"` : ''}`,
  );

  await saveRoom(room);
  return { success: true };
}

export async function approveUser(
  roomId: string,
  userId: string,
  approvedByOwnerId: string,
): Promise<{ success: boolean; error?: string }> {
  const room = await getRoom(roomId);
  if (!room) return { success: false, error: 'Room not found' };

  if (room.ownerId !== approvedByOwnerId) {
    return { success: false, error: 'Only the room owner can approve users' };
  }

  const pendingUser = room.pendingUsers[userId];
  if (!pendingUser)
    return { success: false, error: 'User not found in pending list' };

  pendingUser.isApproved = true;
  room.users[userId] = pendingUser;
  delete room.pendingUsers[userId];

  await putSystemMessage(
    room.id,
    `${pendingUser.displayName} has joined the room.`,
  );

  await saveRoom(room);
  return { success: true };
}

export async function rejectUser(
  roomId: string,
  userId: string,
  rejectedByOwnerId: string,
): Promise<{ success: boolean; error?: string }> {
  const room = await getRoom(roomId);
  if (!room) return { success: false, error: 'Room not found' };

  if (room.ownerId !== rejectedByOwnerId) {
    return { success: false, error: 'Only the room owner can reject users' };
  }

  const pendingUser = room.pendingUsers[userId];
  if (!pendingUser)
    return { success: false, error: 'User not found in pending list' };

  delete room.pendingUsers[userId];
  await saveRoom(room);

  return { success: true };
}

export async function sendMessage(
  roomId: string,
  userId: string,
  content: string,
  attachment?: Attachment,
): Promise<{ success: boolean; error?: string; message?: Message }> {
  const room = await getRoom(roomId);
  if (!room) return { success: false, error: 'Room not found' };

  const user = room.users[userId];
  if (!user) return { success: false, error: 'User not in room' };

  if (!user.isApproved) return { success: false, error: 'User not approved' };

  const now = Date.now();
  const message: Message = {
    id: nanoid(),
    userId,
    displayName: user.displayName,
    content,
    timestamp: now,
    attachment,
  };

  room.lastActivity = now;

  await saveRoom(room);
  return { success: true, message };
}

export async function updateDisplayName(
  roomId: string,
  userId: string,
  newDisplayName: string,
): Promise<{ success: boolean; error?: string }> {
  const room = await getRoom(roomId);
  if (!room) return { success: false, error: 'Room not found' };

  const user = room.users[userId] || room.pendingUsers[userId];
  if (!user) return { success: false, error: 'User not found' };

  const oldName = user.displayName;
  user.displayName = newDisplayName;

  if (user.isApproved) {
    await putSystemMessage(
      room.id,
      `${oldName} is now known as ${newDisplayName}`,
    );
  }

  await saveRoom(room);
  return { success: true };
}

export async function leaveRoom(
  roomId: string,
  userId: string,
): Promise<{ success: boolean; error?: string }> {
  const room = await getRoom(roomId);
  if (!room) return { success: false, error: 'Room not found' };

  if (room.ownerId === userId) {
    return {
      success: false,
      error:
        'Room owner cannot leave. Transfer ownership first or disassemble the room.',
    };
  }

  const user = room.users[userId];
  if (user) {
    delete room.users[userId];

    await putSystemMessage(room.id, `${user.displayName} has left the room.`);
  }

  // Clean up votes cast by this user and votes targeting this user
  delete room.ownerVotes[userId];
  room.ownerVotes = Object.fromEntries(
    Object.entries(room.ownerVotes).filter(
      ([, votedFor]) => votedFor !== userId,
    ),
  );

  delete room.pendingUsers[userId];

  if (Object.keys(room.users).length === 0) {
    await deleteRoom(room);
  } else {
    await saveRoom(room);
  }

  return { success: true };
}

export async function transferOwnership(
  roomId: string,
  currentOwnerId: string,
  newOwnerId: string,
): Promise<{ success: boolean; error?: string }> {
  const room = await getRoom(roomId);
  if (!room) return { success: false, error: 'Room not found' };

  if (room.ownerId !== currentOwnerId) {
    return {
      success: false,
      error: 'Only the current room owner can transfer ownership',
    };
  }

  if (currentOwnerId === newOwnerId) {
    return {
      success: false,
      error: 'Cannot transfer ownership to yourself',
    };
  }

  const currentOwner = room.users[currentOwnerId];
  const newOwner = room.users[newOwnerId];

  if (!currentOwner?.isApproved || !newOwner?.isApproved) {
    return {
      success: false,
      error: 'New owner must be an approved room member',
    };
  }

  currentOwner.isOwner = false;
  newOwner.isOwner = true;
  room.ownerId = newOwnerId;
  room.ownerVotes = {};

  await putSystemMessage(
    room.id,
    `${currentOwner.displayName} transferred ownership to ${newOwner.displayName}.`,
  );

  await saveRoom(room);
  return { success: true };
}

export async function getUserStatus(
  roomId: string,
  userId: string,
): Promise<'approved' | 'pending' | 'not_found'> {
  const room = await getRoom(roomId);
  if (!room) return 'not_found';

  if (room.users[userId]?.isApproved) return 'approved';
  if (room.pendingUsers[userId]) return 'pending';
  return 'not_found';
}

export async function destroyRoom(
  roomId: string,
  requestingUserId?: string,
): Promise<{ success: boolean; error?: string }> {
  const room = await getRoom(roomId);
  if (!room) return { success: false, error: 'Room not found' };

  if (requestingUserId && room.ownerId !== requestingUserId) {
    return {
      success: false,
      error: 'Only the room owner can destroy the room',
    };
  }

  await markRoomDisassembled(room.id);
  await deleteRoom(room);
  return { success: true };
}

export async function checkAndCleanupExpiredRooms(): Promise<string[]> {
  // KV handles expiration automatically via TTL
  return [];
}

export async function getRoomTimeRemaining(
  roomId: string,
): Promise<number | null> {
  const INACTIVITY_TIMEOUT = 60 * 60 * 1000; // 60 minutes
  const room = await getRoom(roomId);
  if (!room) return null;

  const elapsed = Date.now() - room.lastActivity;
  const remaining = INACTIVITY_TIMEOUT - elapsed;
  return Math.max(0, remaining);
}

export function createNewUser(): { userId: string; displayName: string } {
  return {
    userId: generateUserId(),
    displayName: generateUsername(),
  };
}

export async function voteForOwner(
  roomId: string,
  voterId: string,
  candidateId: string,
): Promise<{ success: boolean; error?: string; newOwnerId?: string }> {
  const room = await getRoom(roomId);
  if (!room) return { success: false, error: 'Room not found' };

  if (!room.users[voterId]?.isApproved) {
    return { success: false, error: 'Only approved users can vote' };
  }

  if (voterId === room.ownerId) {
    return { success: false, error: 'Owner cannot vote' };
  }

  if (!room.users[candidateId]?.isApproved) {
    return { success: false, error: 'Candidate must be an approved user' };
  }

  if (candidateId === room.ownerId) {
    return { success: false, error: 'Cannot vote for current owner' };
  }

  room.ownerVotes[voterId] = candidateId;

  const voteCounts: Record<string, number> = {};
  for (const targetId of Object.values(room.ownerVotes)) {
    voteCounts[targetId] = (voteCounts[targetId] || 0) + 1;
  }

  const eligibleVoters = Object.values(room.users).filter(
    (u) => u.isApproved && u.id !== room.ownerId,
  ).length;

  for (const [candidateUserId, voteCount] of Object.entries(voteCounts)) {
    if (voteCount > eligibleVoters / 2) {
      const oldOwner = room.users[room.ownerId];
      const newOwner = room.users[candidateUserId];

      if (oldOwner) oldOwner.isOwner = false;
      if (newOwner) newOwner.isOwner = true;

      room.ownerId = candidateUserId;
      room.ownerVotes = {};

      await putSystemMessage(
        room.id,
        `Ownership transferred to ${newOwner?.displayName} by peer vote (${voteCount}/${eligibleVoters} votes).`,
      );

      await saveRoom(room);
      return { success: true, newOwnerId: candidateUserId };
    }
  }

  const voter = room.users[voterId];
  const candidate = room.users[candidateId];
  await putSystemMessage(
    room.id,
    `${voter?.displayName} voted for ${candidate?.displayName} as new owner.`,
  );

  await saveRoom(room);
  return { success: true };
}

export async function getVoteStatus(roomId: string): Promise<{
  votes: Record<string, string>;
  voteCounts: Record<string, number>;
  eligibleVoters: number;
} | null> {
  const room = await getRoom(roomId);
  if (!room) return null;

  const voteCounts: Record<string, number> = {};
  for (const targetId of Object.values(room.ownerVotes)) {
    voteCounts[targetId] = (voteCounts[targetId] || 0) + 1;
  }

  const eligibleVoters = Object.values(room.users).filter(
    (u) => u.isApproved && u.id !== room.ownerId,
  ).length;

  return {
    votes: room.ownerVotes,
    voteCounts,
    eligibleVoters,
  };
}
