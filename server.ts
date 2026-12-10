import crypto from 'crypto';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  addPlayerToRoom,
  createRoom,
  generateRoomCode,
  handleHit,
  handleSelectTarget,
  handleStay,
  handleToggleSkipVote,
  recheckVoteThreshold,
  removePlayerFromRoom,
  RoomInternal,
  sanitizePlayerName,
  serializeRoomState,
  startNewGame,
  startNextRound,
} from './server/flip7Engine.ts';
import { loadPersistedStats } from './server/store.ts';
import {
  ClientMessage,
  GameEvent,
  REACTION_OPTIONS,
  ServerMessage,
  TARGET_SCORE_OPTIONS,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ClientSocketMeta {
  ws: WebSocket;
  roomCode: string | null;
  playerId: string | null;
  isAlive: boolean;
  lastReactionAt: number;
}

const rooms = new Map<string, RoomInternal>();
const clients = new Map<WebSocket, ClientSocketMeta>();
const VALID_REACTION_IDS = new Set(REACTION_OPTIONS.map((r) => r.id));

function send(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(room: RoomInternal, event?: GameEvent): void {
  const payload = JSON.stringify({
    type: 'room:state',
    state: serializeRoomState(room),
    event,
  } satisfies ServerMessage);

  for (const meta of clients.values()) {
    if (meta.roomCode === room.code && meta.ws.readyState === WebSocket.OPEN) {
      meta.ws.send(payload);
    }
  }
}

function broadcastReaction(
  roomCode: string,
  playerId: string,
  playerName: string,
  reactionId: (typeof REACTION_OPTIONS)[number]['id']
): void {
  const payload = JSON.stringify({
    type: 'room:reaction',
    id: `rx_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    playerId,
    playerName,
    reactionId,
  } satisfies ServerMessage);

  for (const meta of clients.values()) {
    if (meta.roomCode === roomCode && meta.ws.readyState === WebSocket.OPEN) {
      meta.ws.send(payload);
    }
  }
}

function detachSocketFromPreviousSeat(
  roomCode: string,
  playerId: string,
  exceptWs: WebSocket
): void {
  for (const [otherWs, meta] of clients.entries()) {
    if (
      otherWs !== exceptWs &&
      meta.roomCode === roomCode &&
      meta.playerId === playerId
    ) {
      meta.roomCode = null;
      meta.playerId = null;
    }
  }
}

function handleSocketDisconnect(ws: WebSocket): void {
  const meta = clients.get(ws);
  clients.delete(ws);
  if (!meta || !meta.roomCode || !meta.playerId) return;

  const room = rooms.get(meta.roomCode);
  if (!room) return;

  // Check if another active socket already took over this player's seat
  for (const other of clients.values()) {
    if (other.roomCode === meta.roomCode && other.playerId === meta.playerId) {
      return;
    }
  }

  const player = room.players.find((p) => p.id === meta.playerId);
  if (!player) return;

  player.connected = false;
  player.disconnectedAt = Date.now();
  recheckVoteThreshold(room, broadcastRoom);
  broadcastRoom(room);
}

function handleMessage(ws: WebSocket, raw: string): void {
  const meta = clients.get(ws);
  if (!meta) return;

  let msg: ClientMessage;
  try {
    msg = JSON.parse(raw) as ClientMessage;
  } catch {
    send(ws, { type: 'error', code: 'BAD_JSON', message: 'Message invalide.' });
    return;
  }

  if (msg.type === 'ping') {
    meta.isAlive = true;
    send(ws, { type: 'pong', ts: msg.ts, serverNow: Date.now() });
    return;
  }

  if (msg.type === 'room:create') {
    const name = sanitizePlayerName(msg.name ?? '');
    if (name.length < 2) {
      send(ws, {
        type: 'error',
        code: 'INVALID_NAME',
        message: 'Choisissez un pseudo de 2 à 20 caractères.',
      });
      return;
    }

    const targetScore =
      msg.targetScore && TARGET_SCORE_OPTIONS.includes(msg.targetScore)
        ? msg.targetScore
        : 200;

    // Leave previous room if any
    if (meta.roomCode && meta.playerId) {
      const prevRoom = rooms.get(meta.roomCode);
      if (prevRoom) {
        const res = removePlayerFromRoom(prevRoom, meta.playerId, broadcastRoom);
        if (res.roomEmpty) rooms.delete(prevRoom.code);
      }
    }

    const code = generateRoomCode(new Set(rooms.keys()));
    const { room, host } = createRoom(code, name, targetScore);
    rooms.set(code, room);

    meta.roomCode = code;
    meta.playerId = host.id;

    send(ws, {
      type: 'session:assigned',
      code,
      playerId: host.id,
      sessionToken: host.sessionToken,
      name: host.name,
    });
    broadcastRoom(room);
    return;
  }

  if (msg.type === 'room:join') {
    const cleanCode = String(msg.code ?? '').replace(/\D/g, '').slice(0, 6);
    if (cleanCode.length !== 6) {
      send(ws, {
        type: 'error',
        code: 'INVALID_CODE',
        message: 'Le code de la table doit contenir 6 chiffres.',
      });
      return;
    }

    const room = rooms.get(cleanCode);
    if (!room) {
      send(ws, {
        type: 'error',
        code: 'ROOM_NOT_FOUND',
        message: `Aucune table trouvée avec le code ${cleanCode}.`,
      });
      return;
    }

    const result = addPlayerToRoom(room, msg.name ?? '', msg.sessionToken);
    if ('error' in result) {
      send(ws, { type: 'error', code: 'JOIN_REJECTED', message: result.error });
      return;
    }

    detachSocketFromPreviousSeat(room.code, result.player.id, ws);
    meta.roomCode = room.code;
    meta.playerId = result.player.id;

    send(ws, {
      type: 'session:assigned',
      code: room.code,
      playerId: result.player.id,
      sessionToken: result.player.sessionToken,
      name: result.player.name,
    });
    broadcastRoom(room);
    return;
  }

  if (msg.type === 'room:reconnect') {
    const cleanCode = String(msg.code ?? '').replace(/\D/g, '').slice(0, 6);
    const room = rooms.get(cleanCode);
    if (!room) {
      send(ws, {
        type: 'room:left',
        reason: 'Cette table n’existe plus.',
      });
      return;
    }

    const player = room.players.find((p) => p.sessionToken === msg.sessionToken);
    if (!player) {
      send(ws, {
        type: 'room:left',
        reason: 'Session expirée ou vous avez quitté cette table.',
      });
      return;
    }

    detachSocketFromPreviousSeat(room.code, player.id, ws);
    player.connected = true;
    player.disconnectedAt = null;
    meta.roomCode = room.code;
    meta.playerId = player.id;

    send(ws, {
      type: 'session:assigned',
      code: room.code,
      playerId: player.id,
      sessionToken: player.sessionToken,
      name: player.name,
    });
    broadcastRoom(room);
    return;
  }

  // All subsequent messages require being in a room
  if (!meta.roomCode || !meta.playerId) {
    send(ws, {
      type: 'error',
      code: 'NOT_IN_ROOM',
      message: 'Vous n’êtes connecté à aucune table.',
    });
    return;
  }

  const room = rooms.get(meta.roomCode);
  if (!room) {
    meta.roomCode = null;
    meta.playerId = null;
    send(ws, { type: 'room:left', reason: 'La table a été fermée.' });
    return;
  }

  if (msg.type === 'room:leave') {
    const playerId = meta.playerId;
    meta.roomCode = null;
    meta.playerId = null;
    const res = removePlayerFromRoom(room, playerId, broadcastRoom);
    if (res.roomEmpty) {
      rooms.delete(room.code);
    }
    send(ws, { type: 'room:left' });
    return;
  }

  if (msg.type === 'room:update_settings') {
    if (room.hostPlayerId !== meta.playerId) {
      send(ws, {
        type: 'error',
        code: 'HOST_ONLY',
        message: "Seul l'hôte peut modifier les réglages.",
      });
      return;
    }
    if (room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER') {
      send(ws, {
        type: 'error',
        code: 'GAME_IN_PROGRESS',
        message: 'Réglages modifiables uniquement entre deux parties.',
      });
      return;
    }
    if (!TARGET_SCORE_OPTIONS.includes(msg.targetScore)) {
      return;
    }
    room.settings.targetScore = msg.targetScore;
    room.lastActivityAt = Date.now();
    broadcastRoom(room);
    return;
  }

  if (msg.type === 'game:start' || msg.type === 'game:play_again') {
    if (room.hostPlayerId !== meta.playerId) {
      send(ws, {
        type: 'error',
        code: 'HOST_ONLY',
        message: "Seul l'hôte peut lancer la partie.",
      });
      return;
    }
    if (room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER') {
      return;
    }
    const res = startNewGame(room, broadcastRoom);
    if (res.error) {
      send(ws, { type: 'error', code: 'START_FAILED', message: res.error });
    }
    return;
  }

  if (msg.type === 'game:next_round') {
    if (room.phase !== 'ROUND_SUMMARY') return;
    const hostPlayer = room.players.find((p) => p.id === room.hostPlayerId);
    const hostConnected = hostPlayer?.connected ?? false;
    if (room.hostPlayerId !== meta.playerId && hostConnected) {
      send(ws, {
        type: 'error',
        code: 'HOST_ONLY',
        message: "Seul l'hôte peut lancer la manche suivante.",
      });
      return;
    }
    startNextRound(room, broadcastRoom);
    return;
  }

  if (msg.type === 'game:hit') {
    const res = handleHit(room, meta.playerId, broadcastRoom);
    if (res.error) {
      send(ws, { type: 'error', code: 'HIT_REJECTED', message: res.error });
    }
    return;
  }

  if (msg.type === 'game:stay') {
    const res = handleStay(room, meta.playerId, broadcastRoom);
    if (res.error) {
      send(ws, { type: 'error', code: 'STAY_REJECTED', message: res.error });
    }
    return;
  }

  if (msg.type === 'game:select_target') {
    const res = handleSelectTarget(
      room,
      meta.playerId,
      msg.targetPlayerId,
      broadcastRoom
    );
    if (res.error) {
      send(ws, { type: 'error', code: 'TARGET_REJECTED', message: res.error });
    }
    return;
  }

  if (msg.type === 'vote:toggle_skip') {
    const res = handleToggleSkipVote(room, meta.playerId, broadcastRoom);
    if (res.error) {
      send(ws, { type: 'error', code: 'VOTE_REJECTED', message: res.error });
    }
    return;
  }

  if (msg.type === 'room:reaction') {
    if (!VALID_REACTION_IDS.has(msg.reactionId)) return;
    const now = Date.now();
    if (now - meta.lastReactionAt < 700) return; // gentle anti-spam
    meta.lastReactionAt = now;
    const player = room.players.find((p) => p.id === meta.playerId);
    if (!player) return;
    broadcastReaction(room.code, player.id, player.name, msg.reactionId);
    return;
  }
}

async function startServer() {
  loadPersistedStats();

  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const meta: ClientSocketMeta = {
      ws,
      roomCode: null,
      playerId: null,
      isAlive: true,
      lastReactionAt: 0,
    };
    clients.set(ws, meta);

    ws.on('pong', () => {
      meta.isAlive = true;
    });

    ws.on('message', (data) => {
      meta.isAlive = true;
      handleMessage(ws, data.toString());
    });

    ws.on('close', () => {
      handleSocketDisconnect(ws);
    });

    ws.on('error', () => {
      handleSocketDisconnect(ws);
    });
  });

  // Heartbeat to detect silently dropped mobile sockets (4G/Wi-Fi switches)
  const heartbeatInterval = setInterval(() => {
    for (const [ws, meta] of clients.entries()) {
      if (!meta.isAlive) {
        ws.terminate();
        handleSocketDisconnect(ws);
        continue;
      }
      meta.isAlive = false;
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    }
  }, 15000);

  // Room idle cleanup (6h idle)
  const cleanupInterval = setInterval(() => {
    const cutoff = Date.now() - 1000 * 60 * 60 * 6;
    for (const [code, room] of rooms.entries()) {
      const anyConnected = room.players.some((p) => p.connected);
      if (!anyConnected && room.lastActivityAt < cutoff) {
        rooms.delete(code);
      }
    }
  }, 1000 * 60 * 10);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
    clearInterval(cleanupInterval);
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Flip 7 server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
