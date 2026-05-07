import { DurableObject } from 'cloudflare:workers';
import openNextWorker from '../.open-next/worker.js';

function getKVBinding(env) {
  return env.VOID_KV ?? env.void ?? null;
}

function createJsonResponse(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
    },
  });
}

function normalizeIdentifier(value) {
  if (typeof value !== 'string') {
    return '';
  }

  const trimmed = value.trim();
  // Accept accidental quoted identifiers, e.g. "%22abc%22" -> "abc"
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }

  return trimmed;
}

async function resolveRoom(kv, roomIdentifier) {
  const normalized = normalizeIdentifier(roomIdentifier);
  if (!normalized) {
    return { normalized, room: null };
  }

  const roomByIdRaw = await kv.get(`room:${normalized}`);
  if (roomByIdRaw) {
    return {
      normalized,
      room: JSON.parse(roomByIdRaw),
    };
  }

  const roomId = await kv.get(`slug:${normalized}`);
  if (!roomId) {
    return { normalized, room: null };
  }

  const roomBySlugRaw = await kv.get(`room:${roomId}`);
  if (!roomBySlugRaw) {
    return { normalized, room: null };
  }

  return {
    normalized,
    room: JSON.parse(roomBySlugRaw),
  };
}

export class ChatRoomBroker extends DurableObject {
  constructor(state, env) {
    super(state, env);
    this.state = state;
    this.env = env;
  }

  async fetch(request) {
    const upgrade = request.headers.get('Upgrade');
    if (upgrade?.toLowerCase() !== 'websocket') {
      return createJsonResponse({ error: 'Expected WebSocket upgrade' }, 426);
    }

    const url = new URL(request.url);
    const roomIdentifier = url.searchParams.get('roomId');
    const userId = normalizeIdentifier(url.searchParams.get('userId'));

    if (!roomIdentifier || !userId) {
      return createJsonResponse(
        { error: 'roomId and userId are required' },
        400,
      );
    }

    const kv = getKVBinding(this.env);
    if (!kv) {
      return createJsonResponse({ error: 'KV binding unavailable' }, 500);
    }

    const { normalized, room } = await resolveRoom(kv, roomIdentifier);
    if (!room) {
      return createJsonResponse({ error: 'Room not found' }, 404);
    }

    const user = room?.users?.[userId];
    if (!user?.isApproved) {
      return createJsonResponse(
        { error: 'Not authorized for room socket' },
        403,
      );
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    this.state.acceptWebSocket(server);
    server.serializeAttachment({
      roomId: room.id,
      roomInput: normalized,
      userId,
      displayName: user.displayName,
    });

    server.send(
      JSON.stringify({
        type: 'ready',
        roomId: room.id,
      }),
    );

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    let payload;
    try {
      payload = JSON.parse(message);
    } catch {
      ws.send(JSON.stringify({ type: 'error', error: 'Invalid JSON payload' }));
      return;
    }

    if (payload?.type !== 'message') {
      return;
    }

    const session = ws.deserializeAttachment();
    if (!session?.roomId || !session?.userId) {
      ws.send(
        JSON.stringify({ type: 'error', error: 'Socket session unavailable' }),
      );
      return;
    }

    const kv = getKVBinding(this.env);
    if (!kv) {
      ws.send(
        JSON.stringify({ type: 'error', error: 'KV binding unavailable' }),
      );
      return;
    }

    const roomRaw = await kv.get(`room:${session.roomId}`);
    if (!roomRaw) {
      ws.send(JSON.stringify({ type: 'error', error: 'Room not found' }));
      return;
    }

    const room = JSON.parse(roomRaw);
    const user = room?.users?.[session.userId];
    if (!user?.isApproved) {
      ws.send(JSON.stringify({ type: 'error', error: 'Not authorized' }));
      return;
    }

    const content =
      typeof payload.content === 'string' ? payload.content.trim() : '';
    const clientMessageId =
      typeof payload.clientMessageId === 'string'
        ? payload.clientMessageId
        : null;
    const attachment =
      payload.attachment && typeof payload.attachment === 'object'
        ? payload.attachment
        : undefined;

    if (!clientMessageId) {
      ws.send(
        JSON.stringify({ type: 'error', error: 'clientMessageId is required' }),
      );
      return;
    }

    if (!content && !attachment) {
      ws.send(JSON.stringify({ type: 'error', error: 'Empty message' }));
      return;
    }

    const messageId = crypto.randomUUID();
    const timestamp = Date.now();

    ws.send(
      JSON.stringify({
        type: 'ack',
        clientMessageId,
        messageId,
        timestamp,
      }),
    );

    const broadcastPayload = JSON.stringify({
      type: 'message',
      clientMessageId,
      message: {
        id: messageId,
        userId: session.userId,
        displayName: user.displayName,
        content,
        timestamp,
        attachment,
      },
    });

    for (const peer of this.state.getWebSockets()) {
      try {
        peer.send(broadcastPayload);
      } catch {
        // Ignore stale sockets; runtime will close them
      }
    }
  }

  webSocketClose(ws) {
    try {
      ws.close();
    } catch {
      // Ignore close errors
    }
  }

  webSocketError(ws) {
    try {
      ws.close();
    } catch {
      // Ignore close errors
    }
  }
}

export default {
  async fetch(request, env, ctx) {
    // Keep Next API routes and websocket broker on the same KV namespace
    globalThis.VOID_KV = env.VOID_KV;

    const url = new URL(request.url);
    if (url.pathname === '/ws') {
      const roomId = url.searchParams.get('roomId');
      if (!roomId) {
        return createJsonResponse({ error: 'roomId is required' }, 400);
      }

      if (typeof env.CHAT_ROOMS === 'undefined') {
        return createJsonResponse(
          { error: 'CHAT_ROOMS binding missing in this deployment' },
          500,
        );
      }

      try {
        const id = env.CHAT_ROOMS.idFromName(roomId);
        const stub = env.CHAT_ROOMS.get(id);
        return stub.fetch(request);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unknown error';
        return createJsonResponse(
          {
            error: 'Failed to initialize Durable Object for websocket route',
            detail: message,
          },
          500,
        );
      }
    }

    return openNextWorker.fetch(request, env, ctx);
  },
};
