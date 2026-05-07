import { type NextRequest, NextResponse } from 'next/server';
import {
  getRoomById,
  getRoomMessages,
  getVoteStatus,
  isRoomDisassembled,
} from '@/lib/kv-store';

export const runtime = 'nodejs';

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ roomId: string }> },
) {
  const { roomId } = await params;
  return NextResponse.json(
    {
      error: 'HTTP message send is disabled. Use WebSocket transport.',
      roomId,
    },
    { status: 410 },
  );
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ roomId: string }> },
) {
  const { roomId } = await params;
  const { searchParams } = new URL(request.url);
  const userId = searchParams.get('userId');
  const since = searchParams.get('since');

  const room = await getRoomById(roomId);

  if (!room) {
    const disassembled = await isRoomDisassembled(roomId);
    return NextResponse.json(
      {
        error: disassembled ? 'Room disassembled' : 'Room not found',
        disassembled,
      },
      { status: disassembled ? 410 : 404 },
    );
  }

  const user = room.users[userId || ''];

  if (!user?.isApproved) {
    return NextResponse.json({ error: 'Not authorized' }, { status: 403 });
  }

  const parsedSince = since ? Number.parseInt(since, 10) : undefined;
  const messages = await getRoomMessages(
    roomId,
    Number.isNaN(parsedSince) ? undefined : parsedSince,
  );

  const voteStatus = await getVoteStatus(roomId);

  return NextResponse.json({
    messages,
    users: room.users,
    pendingUsers: room.ownerId === userId ? room.pendingUsers : {},
    ownerId: room.ownerId,
    voteStatus,
  });
}
