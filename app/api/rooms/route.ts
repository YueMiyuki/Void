import { type NextRequest, NextResponse } from 'next/server';
import {
  checkAndCleanupExpiredRooms,
  createNewUser,
  createRoom,
  destroyRoom,
  getRoomById,
  getRoomBySlug,
  getRoomTimeRemaining,
  isRoomDisassembled,
  requestJoinRoom,
} from '@/lib/kv-store';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      action,
      userId,
      displayName,
      slug,
      roomId,
      preApprovalMessage,
      customSlug,
    } = body;

    if (action === 'create') {
      if (!userId || !displayName) {
        return NextResponse.json(
          { error: 'userId and displayName required' },
          { status: 400 },
        );
      }
      const room = await createRoom(userId, displayName, customSlug);
      return NextResponse.json({ room });
    }

    if (action === 'join') {
      const targetRoom = slug
        ? await getRoomBySlug(slug)
        : roomId
          ? await getRoomById(roomId)
          : null;

      if (!targetRoom) {
        const disassembled = roomId ? await isRoomDisassembled(roomId) : false;
        return NextResponse.json(
          {
            error: disassembled ? 'Room disassembled' : 'Room not found',
            disassembled,
          },
          { status: disassembled ? 410 : 404 },
        );
      }

      const result = await requestJoinRoom(
        targetRoom.id,
        userId,
        displayName,
        preApprovalMessage,
      );

      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }

      return NextResponse.json({ room: targetRoom, status: 'pending' });
    }

    if (action === 'lookup') {
      const targetRoom = slug
        ? await getRoomBySlug(slug)
        : roomId
          ? await getRoomById(roomId)
          : null;

      if (!targetRoom) {
        const disassembled = roomId ? await isRoomDisassembled(roomId) : false;
        return NextResponse.json(
          {
            error: disassembled ? 'Room disassembled' : 'Room not found',
            disassembled,
          },
          { status: disassembled ? 410 : 404 },
        );
      }

      return NextResponse.json({
        exists: true,
        roomId: targetRoom.id,
        slug: targetRoom.slug,
      });
    }

    if (action === 'destroy') {
      if (!roomId || !userId) {
        return NextResponse.json(
          { error: 'roomId and userId required' },
          { status: 400 },
        );
      }

      const result = await destroyRoom(roomId, userId);
      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }

      return NextResponse.json({ success: true });
    }

    if (action === 'time_remaining') {
      await checkAndCleanupExpiredRooms();

      const targetRoom = roomId ? await getRoomById(roomId) : null;
      if (!targetRoom) {
        return NextResponse.json(
          { error: 'Room not found', destroyed: true },
          { status: 404 },
        );
      }

      const timeRemaining = await getRoomTimeRemaining(roomId);
      return NextResponse.json({
        timeRemaining,
        lastActivity: targetRoom.lastActivity,
      });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 },
    );
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const slug = searchParams.get('slug');
  const roomId = searchParams.get('roomId');
  const userId = searchParams.get('userId');

  if (!userId) {
    const newUser = createNewUser();
    return NextResponse.json({ user: newUser });
  }

  const room = slug
    ? await getRoomBySlug(slug)
    : roomId
      ? await getRoomById(roomId)
      : null;

  if (!room) {
    const disassembled = roomId ? await isRoomDisassembled(roomId) : false;
    return NextResponse.json(
      {
        error: disassembled ? 'Room disassembled' : 'Room not found',
        disassembled,
      },
      { status: disassembled ? 410 : 404 },
    );
  }

  const user = room.users[userId];
  const pendingUser = room.pendingUsers[userId];

  return NextResponse.json({
    room: {
      ...room,
      messages: user?.isApproved ? room.messages : [],
      users: user?.isApproved ? room.users : {},
      pendingUsers: user?.isOwner ? room.pendingUsers : {},
    },
    userStatus: user?.isApproved
      ? 'approved'
      : pendingUser
        ? 'pending'
        : 'not_found',
    isOwner: room.ownerId === userId,
  });
}
