import { type NextRequest, NextResponse } from 'next/server';
import {
  approveUser,
  getRoomById,
  getUserStatus,
  getVoteStatus,
  isRoomDisassembled,
  leaveRoom,
  rejectUser,
  transferOwnership,
  updateDisplayName,
  voteForOwner,
} from '@/lib/kv-store';

export const runtime = 'nodejs';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ roomId: string }> },
) {
  try {
    const { roomId } = await params;
    const body = await request.json();
    const { action, userId, targetUserId, displayName, ownerId } = body;

    if (action === 'approve') {
      const result = await approveUser(roomId, targetUserId, ownerId);
      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }
      return NextResponse.json({ success: true });
    }

    if (action === 'reject') {
      const result = await rejectUser(roomId, targetUserId, ownerId);
      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }
      return NextResponse.json({ success: true });
    }

    if (action === 'updateName') {
      const result = await updateDisplayName(roomId, userId, displayName);
      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }
      return NextResponse.json({ success: true });
    }

    if (action === 'leave') {
      const result = await leaveRoom(roomId, userId);
      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }
      return NextResponse.json({ success: true });
    }

    if (action === 'transfer_ownership') {
      const result = await transferOwnership(roomId, ownerId, targetUserId);
      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }
      return NextResponse.json({ success: true });
    }

    if (action === 'vote') {
      const result = await voteForOwner(roomId, userId, targetUserId);
      if (!result.success) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }
      return NextResponse.json({
        success: true,
        newOwnerId: result.newOwnerId,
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

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ roomId: string }> },
) {
  const { roomId } = await params;
  const { searchParams } = new URL(request.url);
  const userId = searchParams.get('userId');

  if (!userId) {
    return NextResponse.json({ error: 'userId required' }, { status: 400 });
  }

  const room = await getRoomById(roomId);
  if (!room) {
    const disassembled = await isRoomDisassembled(roomId);
    return NextResponse.json(
      {
        status: 'not_found',
        isOwner: false,
        voteStatus: null,
        disassembled,
      },
      { status: disassembled ? 410 : 404 },
    );
  }

  const status = await getUserStatus(roomId, userId);
  const voteStatus = await getVoteStatus(roomId);

  return NextResponse.json({
    status,
    isOwner: room?.ownerId === userId,
    voteStatus,
  });
}
