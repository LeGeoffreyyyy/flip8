import crypto from 'crypto';
import {
  ActionCard,
  Card,
  computeHandScore,
  FlipThreeProgress,
  GameEvent,
  InactivityVotePublic,
  ModifierCard,
  ModifierKind,
  NumberCard,
  PendingActionPublic,
  PlayerPublic,
  PlayerRoundStatus,
  PlayerStats,
  RoomPhase,
  RoomSettings,
  RoomStatePublic,
  RoundBreakdown,
  TargetScoreOption,
} from '../src/shared/types.ts';
import { getRoomPersistedStats, saveRoomStats } from './store.ts';

export interface InternalPlayer {
  id: string;
  sessionToken: string;
  name: string;
  connected: boolean;
  disconnectedAt: number | null;
  seatIndex: number;
  totalScore: number;
  roundStatus: PlayerRoundStatus;
  numberCards: NumberCard[];
  modifierCards: ModifierCard[];
  secondChanceCard: ActionCard | null;
  bustedOnCard: NumberCard | null;
  lastRoundBreakdown: RoundBreakdown | null;
}

interface PendingActionInternal {
  kind: 'freeze' | 'flip_three' | 'second_chance_pass';
  actorId: string;
  card: ActionCard;
  eligibleTargetIds: string[];
  resumeAfter: 'deal' | 'advance_turn' | 'deferred_queue';
  originPlayerId: string;
}

interface DeferredActionItem {
  actorId: string;
  card: ActionCard;
}

export interface RoomInternal {
  code: string;
  createdAt: number;
  lastActivityAt: number;
  phase: RoomPhase;
  hostPlayerId: string;
  settings: RoomSettings;
  players: InternalPlayer[];
  stats: Map<string, PlayerStats>;
  gameNumber: number;
  roundNumber: number;
  isTiebreaker: boolean;
  dealerIndex: number;
  currentPlayerId: string | null;
  drawPile: Card[];
  discardPile: Card[];
  lastDrawnCard: {
    card: Card;
    playerId: string;
    drawnAt: number;
  } | null;
  dealQueue: string[];
  pendingAction: PendingActionInternal | null;
  deferredActions: DeferredActionItem[];
  deferredResumeAfter: 'deal' | 'advance_turn' | null;
  deferredOriginPlayerId: string | null;
  flipThreeState: {
    targetPlayerId: string;
    remaining: number;
    drawnCount: number;
    total: number;
    resumeAfter: 'deal' | 'advance_turn';
    originPlayerId: string;
    timer: ReturnType<typeof setTimeout> | null;
  } | null;
  turnStartedAt: number | null;
  inactivityVote: {
    targetPlayerId: string;
    voterIds: Set<string>;
  } | null;
  winnerIds: string[];
  flip7WinnerId: string | null;
  recentEvents: GameEvent[];
}

const DEFAULT_VOTE_UNLOCK_SECONDS = 15;
const FLIP_THREE_STEP_MS = 650;
const MAX_PLAYERS = 12;

export function createOfficialDeck(): Card[] {
  const cards: Card[] = [];
  let seq = 0;
  const uid = () => `c_${++seq}_${crypto.randomBytes(3).toString('hex')}`;

  // Number cards: one 0, one 1, two 2s ... twelve 12s (79 total)
  cards.push({ id: uid(), kind: 'number', value: 0 });
  for (let v = 1; v <= 12; v++) {
    for (let copy = 0; copy < v; copy++) {
      cards.push({ id: uid(), kind: 'number', value: v });
    }
  }

  // Modifier cards: +2, +4, +6, +8, +10, x2 (6 total)
  const modifiers: ModifierKind[] = ['+2', '+4', '+6', '+8', '+10', 'x2'];
  for (const mod of modifiers) {
    cards.push({ id: uid(), kind: 'modifier', modifier: mod });
  }

  // Action cards: 3x Freeze, 3x Flip Three, 3x Second Chance (9 total)
  for (let i = 0; i < 3; i++) {
    cards.push({ id: uid(), kind: 'action', action: 'freeze' });
    cards.push({ id: uid(), kind: 'action', action: 'flip_three' });
    cards.push({ id: uid(), kind: 'action', action: 'second_chance' });
  }

  return shuffleCards(cards);
}

export function shuffleCards<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function generateRoomCode(existingCodes: Set<string>): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    const code = String(crypto.randomInt(100000, 1000000));
    if (!existingCodes.has(code)) return code;
  }
  return String(Date.now()).slice(-6);
}

export function sanitizePlayerName(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  return trimmed.slice(0, 20);
}

export function createRoom(
  code: string,
  hostName: string,
  targetScore: TargetScoreOption = 200
): { room: RoomInternal; host: InternalPlayer } {
  const now = Date.now();
  const hostId = `p_${crypto.randomBytes(6).toString('hex')}`;
  const sessionToken = crypto.randomBytes(18).toString('hex');

  const host: InternalPlayer = {
    id: hostId,
    sessionToken,
    name: hostName,
    connected: true,
    disconnectedAt: null,
    seatIndex: 0,
    totalScore: 0,
    roundStatus: 'ACTIVE',
    numberCards: [],
    modifierCards: [],
    secondChanceCard: null,
    bustedOnCard: null,
    lastRoundBreakdown: null,
  };

  const statsMap = new Map<string, PlayerStats>();
  const persisted = getRoomPersistedStats(code);
  if (persisted) {
    for (const s of persisted.stats) {
      statsMap.set(s.playerId, { ...s });
    }
  }
  ensurePlayerStats(statsMap, host.id, host.name);

  const room: RoomInternal = {
    code,
    createdAt: now,
    lastActivityAt: now,
    phase: 'LOBBY',
    hostPlayerId: host.id,
    settings: {
      targetScore,
      voteUnlockSeconds: DEFAULT_VOTE_UNLOCK_SECONDS,
    },
    players: [host],
    stats: statsMap,
    gameNumber: persisted ? persisted.gameNumber : 0,
    roundNumber: 0,
    isTiebreaker: false,
    dealerIndex: 0,
    currentPlayerId: null,
    drawPile: [],
    discardPile: [],
    lastDrawnCard: null,
    dealQueue: [],
    pendingAction: null,
    deferredActions: [],
    deferredResumeAfter: null,
    deferredOriginPlayerId: null,
    flipThreeState: null,
    turnStartedAt: null,
    inactivityVote: null,
    winnerIds: [],
    flip7WinnerId: null,
    recentEvents: [],
  };

  pushEvent(room, {
    type: 'player_joined',
    actorId: host.id,
    message: `${host.name} a ouvert la table #${code}.`,
  });

  return { room, host };
}

function ensurePlayerStats(
  stats: Map<string, PlayerStats>,
  playerId: string,
  name: string
): PlayerStats {
  const existing = stats.get(playerId);
  if (existing) {
    existing.name = name;
    return existing;
  }
  const created: PlayerStats = {
    playerId,
    name,
    wins: 0,
    gamesPlayed: 0,
    flip7Count: 0,
    bestRoundScore: 0,
    totalPoints: 0,
  };
  stats.set(playerId, created);
  return created;
}

export function pushEvent(
  room: RoomInternal,
  partial: Omit<GameEvent, 'id' | 'timestamp'>
): GameEvent {
  const evt: GameEvent = {
    ...partial,
    id: `ev_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: Date.now(),
  };
  room.recentEvents.push(evt);
  if (room.recentEvents.length > 24) {
    room.recentEvents.splice(0, room.recentEvents.length - 24);
  }
  room.lastActivityAt = Date.now();
  return evt;
}

export function addPlayerToRoom(
  room: RoomInternal,
  rawName: string,
  sessionToken?: string
): { player: InternalPlayer; reconnected: boolean } | { error: string } {
  // Check reconnection by token first
  if (sessionToken) {
    const existing = room.players.find((p) => p.sessionToken === sessionToken);
    if (existing) {
      existing.connected = true;
      existing.disconnectedAt = null;
      room.lastActivityAt = Date.now();
      return { player: existing, reconnected: true };
    }
  }

  const name = sanitizePlayerName(rawName);
  if (name.length < 2) {
    return { error: 'Choisissez un pseudo de 2 à 20 caractères.' };
  }

  if (room.players.length >= MAX_PLAYERS) {
    return { error: `La table est complète (${MAX_PLAYERS} joueurs maximum).` };
  }

  if (room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER') {
    return {
      error:
        'Une partie est déjà en cours sur cette table. Attendez la fin de la partie pour rejoindre.',
    };
  }

  // Ensure unique visible name in lobby
  let finalName = name;
  const lowerNames = new Set(room.players.map((p) => p.name.toLowerCase()));
  if (lowerNames.has(finalName.toLowerCase())) {
    let suffix = 2;
    while (lowerNames.has(`${name} ${suffix}`.toLowerCase())) {
      suffix++;
    }
    finalName = `${name.slice(0, 17)} ${suffix}`;
  }

  const player: InternalPlayer = {
    id: `p_${crypto.randomBytes(6).toString('hex')}`,
    sessionToken: crypto.randomBytes(18).toString('hex'),
    name: finalName,
    connected: true,
    disconnectedAt: null,
    seatIndex: room.players.length,
    totalScore: 0,
    roundStatus: 'ACTIVE',
    numberCards: [],
    modifierCards: [],
    secondChanceCard: null,
    bustedOnCard: null,
    lastRoundBreakdown: null,
  };

  room.players.push(player);
  reindexSeats(room);
  ensurePlayerStats(room.stats, player.id, player.name);

  pushEvent(room, {
    type: 'player_joined',
    actorId: player.id,
    message: `${player.name} a rejoint la table.`,
  });

  return { player, reconnected: false };
}

function reindexSeats(room: RoomInternal): void {
  room.players.forEach((p, idx) => {
    p.seatIndex = idx;
  });
}

export function getActiveActorId(room: RoomInternal): string | null {
  if (room.phase !== 'PLAYING') return null;
  if (room.flipThreeState) return null; // Automated sequence in progress
  if (room.pendingAction) return room.pendingAction.actorId;
  return room.currentPlayerId;
}

export function getRequiredSkipVotes(room: RoomInternal, targetPlayerId: string): number {
  const otherConnected = room.players.filter(
    (p) => p.id !== targetPlayerId && p.connected
  ).length;
  if (otherConnected <= 0) return 1;
  return Math.floor(otherConnected / 2) + 1;
}

function resetTurnTimerAndVote(room: RoomInternal): void {
  room.turnStartedAt = Date.now();
  room.inactivityVote = null;
}

function clearFlipThreeTimer(room: RoomInternal): void {
  if (room.flipThreeState?.timer) {
    clearTimeout(room.flipThreeState.timer);
  }
  room.flipThreeState = null;
}

function getPlayer(room: RoomInternal, playerId: string | null): InternalPlayer | null {
  if (!playerId) return null;
  return room.players.find((p) => p.id === playerId) ?? null;
}

export function startNewGame(
  room: RoomInternal,
  onStateChange: (room: RoomInternal, event?: GameEvent) => void
): { error?: string } {
  if (room.players.length < 2) {
    return { error: 'Il faut au moins 2 joueurs pour lancer une partie.' };
  }

  clearFlipThreeTimer(room);
  room.gameNumber += 1;
  room.roundNumber = 0;
  room.isTiebreaker = false;
  room.dealerIndex = room.gameNumber > 1 ? (room.dealerIndex + 1) % room.players.length : 0;
  room.winnerIds = [];
  room.flip7WinnerId = null;
  room.drawPile = createOfficialDeck();
  room.discardPile = [];
  room.lastDrawnCard = null;
  room.pendingAction = null;
  room.deferredActions = [];
  room.deferredResumeAfter = null;
  room.deferredOriginPlayerId = null;

  for (const p of room.players) {
    p.totalScore = 0;
    p.lastRoundBreakdown = null;
    ensurePlayerStats(room.stats, p.id, p.name);
  }

  startNextRound(room, onStateChange);
  return {};
}

export function startNextRound(
  room: RoomInternal,
  onStateChange: (room: RoomInternal, event?: GameEvent) => void
): { error?: string } {
  if (room.players.length < 2) {
    room.phase = 'LOBBY';
    onStateChange(room);
    return { error: 'Pas assez de joueurs.' };
  }

  clearFlipThreeTimer(room);

  // Move any cards left on table from previous round into discard pile
  collectTableCardsToDiscard(room);

  if (room.roundNumber > 0) {
    room.dealerIndex = (room.dealerIndex + 1) % room.players.length;
  }
  room.roundNumber += 1;
  room.phase = 'PLAYING';
  room.flip7WinnerId = null;
  room.lastDrawnCard = null;
  room.pendingAction = null;
  room.deferredActions = [];
  room.deferredResumeAfter = null;
  room.deferredOriginPlayerId = null;
  room.inactivityVote = null;

  for (const p of room.players) {
    p.roundStatus = 'ACTIVE';
    p.numberCards = [];
    p.modifierCards = [];
    p.secondChanceCard = null;
    p.bustedOnCard = null;
    p.lastRoundBreakdown = null;
  }

  // Deal order: starting left of dealer, wrapping around to dealer
  const count = room.players.length;
  const dealOrder: string[] = [];
  for (let offset = 1; offset <= count; offset++) {
    const idx = (room.dealerIndex + offset) % count;
    dealOrder.push(room.players[idx].id);
  }
  room.dealQueue = dealOrder;
  room.currentPlayerId = null;

  const dealer = room.players[room.dealerIndex];
  const evt = pushEvent(room, {
    type: 'deal',
    actorId: dealer?.id,
    message: room.isTiebreaker
      ? `Manche de départage ! ${dealer?.name ?? 'Le donneur'} distribue.`
      : `Manche ${room.roundNumber} — ${dealer?.name ?? 'Le donneur'} distribue.`,
  });

  processDealQueue(room, onStateChange);
  onStateChange(room, evt);
  return {};
}

function collectTableCardsToDiscard(room: RoomInternal): void {
  for (const p of room.players) {
    for (const c of p.numberCards) room.discardPile.push(c);
    for (const c of p.modifierCards) room.discardPile.push(c);
    if (p.secondChanceCard) room.discardPile.push(p.secondChanceCard);
    if (p.bustedOnCard) room.discardPile.push(p.bustedOnCard);
    p.numberCards = [];
    p.modifierCards = [];
    p.secondChanceCard = null;
    p.bustedOnCard = null;
  }
}

function drawCardFromDeck(room: RoomInternal): Card | null {
  if (room.drawPile.length === 0) {
    // First recycle discardPile
    if (room.discardPile.length > 0) {
      room.drawPile = shuffleCards(room.discardPile);
      room.discardPile = [];
      pushEvent(room, {
        type: 'reshuffle',
        message: 'La pioche est vide — la défausse est mélangée.',
      });
    } else {
      // Also recycle cards sitting face-down in front of busted/skipped players
      const recycled: Card[] = [];
      for (const p of room.players) {
        if (p.roundStatus === 'BUSTED' || p.roundStatus === 'SKIPPED_OUT') {
          recycled.push(...p.numberCards, ...p.modifierCards);
          if (p.secondChanceCard) recycled.push(p.secondChanceCard);
          if (p.bustedOnCard) recycled.push(p.bustedOnCard);
          p.numberCards = [];
          p.modifierCards = [];
          p.secondChanceCard = null;
          p.bustedOnCard = null;
        }
      }
      if (recycled.length > 0) {
        room.drawPile = shuffleCards(recycled);
        pushEvent(room, {
          type: 'reshuffle',
          message: 'Pioche reconstituée à partir des cartes défaussées.',
        });
      }
    }
  }

  return room.drawPile.pop() ?? null;
}

function processDealQueue(
  room: RoomInternal,
  onStateChange: (room: RoomInternal, event?: GameEvent) => void
): void {
  while (room.dealQueue.length > 0 && room.phase === 'PLAYING') {
    if (room.pendingAction || room.flipThreeState) {
      return; // Paused until action finishes
    }

    const nextId = room.dealQueue.shift()!;
    const player = getPlayer(room, nextId);
    if (!player || player.roundStatus !== 'ACTIVE') {
      continue;
    }

    const card = drawCardFromDeck(room);
    if (!card) {
      finishRound(room, null, onStateChange);
      return;
    }

    room.lastDrawnCard = { card, playerId: player.id, drawnAt: Date.now() };
    const paused = applyDrawnCard(room, player, card, 'deal', player.id, onStateChange);
    if (paused || room.phase !== 'PLAYING') {
      return;
    }
  }

  if (room.phase !== 'PLAYING') return;
  if (room.pendingAction || room.flipThreeState) return;

  // Dealing finished! Set first active player starting left of dealer
  const firstActive = findNextActivePlayer(room, room.dealerIndex, true);
  if (!firstActive) {
    finishRound(room, null, onStateChange);
    return;
  }
  room.currentPlayerId = firstActive.id;
  resetTurnTimerAndVote(room);
}

/**
 * Applies a drawn card to a player.
 * Returns true if flow is paused (waiting for player target choice, flip-three sequence, or round ended).
 */
function applyDrawnCard(
  room: RoomInternal,
  player: InternalPlayer,
  card: Card,
  context: 'deal' | 'turn' | 'flip_three',
  originPlayerId: string,
  onStateChange: (room: RoomInternal, event?: GameEvent) => void
): boolean {
  if (card.kind === 'number') {
    const isDuplicate = player.numberCards.some((c) => c.value === card.value);
    if (isDuplicate) {
      if (player.secondChanceCard) {
        // Saved by Second Chance!
        room.discardPile.push(player.secondChanceCard);
        room.discardPile.push(card);
        player.secondChanceCard = null;
        pushEvent(room, {
          type: 'second_chance_saved',
          actorId: player.id,
          card,
          message: `${player.name} évite le doublon ${card.value} grâce à sa Seconde Chance !`,
        });
        return false;
      }

      // Bust!
      player.roundStatus = 'BUSTED';
      player.bustedOnCard = card;
      pushEvent(room, {
        type: 'bust',
        actorId: player.id,
        card,
        message: `Bust ! ${player.name} tire un deuxième ${card.value} (0 pt).`,
      });
      return false;
    }

    // Unique number added
    player.numberCards.push(card);
    player.numberCards.sort((a, b) => a.value - b.value);

    if (player.numberCards.length >= 7) {
      // FLIP 7! Immediate round end with +15 bonus
      const evt = pushEvent(room, {
        type: 'flip_7',
        actorId: player.id,
        card,
        message: `FLIP 7 ! ${player.name} réunit 7 nombres uniques (+15 pts) !`,
      });
      finishRound(room, player.id, onStateChange, evt);
      return true;
    }

    if (context !== 'deal') {
      pushEvent(room, {
        type: context === 'flip_three' ? 'flip_three_step' : 'draw',
        actorId: player.id,
        card,
        message: `${player.name} révèle un ${card.value}.`,
      });
    }
    return false;
  }

  if (card.kind === 'modifier') {
    player.modifierCards.push(card);
    if (context !== 'deal') {
      pushEvent(room, {
        type: context === 'flip_three' ? 'flip_three_step' : 'draw',
        actorId: player.id,
        card,
        message: `${player.name} obtient le modificateur ${card.modifier === 'x2' ? '×2' : card.modifier} !`,
      });
    }
    return false;
  }

  // Action card
  if (card.action === 'second_chance') {
    if (!player.secondChanceCard) {
      player.secondChanceCard = card;
      pushEvent(room, {
        type: 'draw',
        actorId: player.id,
        card,
        message: `${player.name} obtient une Seconde Chance.`,
      });
      return false;
    }

    // Player already has a Second Chance -> must pass to another active player without one
    const eligible = room.players.filter(
      (p) => p.id !== player.id && p.roundStatus === 'ACTIVE' && !p.secondChanceCard
    );

    if (eligible.length === 0) {
      room.discardPile.push(card);
      pushEvent(room, {
        type: 'draw',
        actorId: player.id,
        card,
        message: `${player.name} tire une 2e Seconde Chance (personne ne peut la recevoir, défaussée).`,
      });
      return false;
    }

    if (eligible.length === 1) {
      const recipient = eligible[0];
      recipient.secondChanceCard = card;
      pushEvent(room, {
        type: 'second_chance_passed',
        actorId: player.id,
        targetId: recipient.id,
        card,
        message: `${player.name} cède sa Seconde Chance en trop à ${recipient.name}.`,
      });
      return false;
    }

    if (context === 'flip_three') {
      // Queue pass right after Flip Three completes
      room.deferredActions.push({ actorId: player.id, card });
      pushEvent(room, {
        type: 'flip_three_step',
        actorId: player.id,
        card,
        message: `${player.name} tire une 2e Seconde Chance (à donner après Pioche 3).`,
      });
      return false;
    }

    room.pendingAction = {
      kind: 'second_chance_pass',
      actorId: player.id,
      card,
      eligibleTargetIds: eligible.map((p) => p.id),
      resumeAfter: context === 'deal' ? 'deal' : 'advance_turn',
      originPlayerId,
    };
    resetTurnTimerAndVote(room);
    pushEvent(room, {
      type: 'draw',
      actorId: player.id,
      card,
      message: `${player.name} doit offrir sa 2e Seconde Chance à un joueur.`,
    });
    return true;
  }

  // Freeze or Flip Three
  if (context === 'flip_three') {
    // Official rule: Freeze / Flip Three drawn during Flip Three are set aside and resolved after
    room.deferredActions.push({ actorId: player.id, card });
    const label = card.action === 'freeze' ? 'Gel (Freeze)' : 'Pioche 3 (Flip Three)';
    pushEvent(room, {
      type: 'flip_three_step',
      actorId: player.id,
      card,
      message: `${player.name} révèle ${label} (résolu après la série).`,
    });
    return false;
  }

  return queueTargetAction(
    room,
    player,
    card,
    context === 'deal' ? 'deal' : 'advance_turn',
    originPlayerId,
    onStateChange
  );
}

function queueTargetAction(
  room: RoomInternal,
  actor: InternalPlayer,
  card: ActionCard,
  resumeAfter: 'deal' | 'advance_turn' | 'deferred_queue',
  originPlayerId: string,
  onStateChange: (room: RoomInternal, event?: GameEvent) => void
): boolean {
  const activePlayers = room.players.filter((p) => p.roundStatus === 'ACTIVE');

  if (card.action === 'second_chance') {
    const eligible = activePlayers.filter(
      (p) => p.id !== actor.id && !p.secondChanceCard
    );
    if (eligible.length === 0) {
      room.discardPile.push(card);
      return false;
    }
    if (eligible.length === 1) {
      eligible[0].secondChanceCard = card;
      pushEvent(room, {
        type: 'second_chance_passed',
        actorId: actor.id,
        targetId: eligible[0].id,
        card,
        message: `${actor.name} cède sa Seconde Chance à ${eligible[0].name}.`,
      });
      return false;
    }
    room.pendingAction = {
      kind: 'second_chance_pass',
      actorId: actor.id,
      card,
      eligibleTargetIds: eligible.map((p) => p.id),
      resumeAfter,
      originPlayerId,
    };
    resetTurnTimerAndVote(room);
    return true;
  }

  if (activePlayers.length === 0) {
    room.discardPile.push(card);
    return false;
  }

  if (activePlayers.length === 1) {
    // Only one active player left — must target them automatically
    const soleTarget = activePlayers[0];
    return resolveActionOnTarget(
      room,
      actor,
      soleTarget,
      card,
      resumeAfter,
      originPlayerId,
      onStateChange
    );
  }

  room.pendingAction = {
    kind: card.action,
    actorId: actor.id,
    card,
    eligibleTargetIds: activePlayers.map((p) => p.id),
    resumeAfter,
    originPlayerId,
  };
  resetTurnTimerAndVote(room);

  const label = card.action === 'freeze' ? 'Gel (Freeze)' : 'Pioche 3 (Flip Three)';
  pushEvent(room, {
    type: 'draw',
    actorId: actor.id,
    card,
    message: `${actor.name} tire ${label} et choisit une cible.`,
  });
  return true;
}

function resolveActionOnTarget(
  room: RoomInternal,
  actor: InternalPlayer,
  target: InternalPlayer,
  card: ActionCard,
  resumeAfter: 'deal' | 'advance_turn' | 'deferred_queue',
  originPlayerId: string,
  onStateChange: (room: RoomInternal, event?: GameEvent) => void
): boolean {
  if (card.action === 'second_chance') {
    target.secondChanceCard = card;
    pushEvent(room, {
      type: 'second_chance_passed',
      actorId: actor.id,
      targetId: target.id,
      card,
      message: `${actor.name} offre sa Seconde Chance à ${target.name} !`,
    });
    resumeFlowAfterAction(room, resumeAfter, originPlayerId, onStateChange);
    return false;
  }

  if (card.action === 'freeze') {
    room.discardPile.push(card);
    target.roundStatus = 'FROZEN';
    const preview = computeHandScore(
      target.numberCards,
      target.modifierCards,
      'FROZEN',
      false
    );
    pushEvent(room, {
      type: 'freeze',
      actorId: actor.id,
      targetId: target.id,
      card,
      points: preview.total,
      message:
        actor.id === target.id
          ? `${actor.name} se gèle et sécurise ${preview.total} pts.`
          : `${actor.name} gèle ${target.name} (${preview.total} pts sécurisés) !`,
    });
    resumeFlowAfterAction(room, resumeAfter, originPlayerId, onStateChange);
    return false;
  }

  // Flip Three!
  room.discardPile.push(card);
  pushEvent(room, {
    type: 'flip_three_start',
    actorId: actor.id,
    targetId: target.id,
    card,
    message:
      actor.id === target.id
        ? `${actor.name} s'inflige Pioche 3 !`
        : `${actor.name} lance Pioche 3 sur ${target.name} !`,
  });

  const effectiveResume: 'deal' | 'advance_turn' =
    resumeAfter === 'deferred_queue'
      ? room.deferredResumeAfter ?? 'advance_turn'
      : resumeAfter;
  const effectiveOrigin =
    resumeAfter === 'deferred_queue'
      ? room.deferredOriginPlayerId ?? originPlayerId
      : originPlayerId;

  room.flipThreeState = {
    targetPlayerId: target.id,
    remaining: 3,
    drawnCount: 0,
    total: 3,
    resumeAfter: effectiveResume,
    originPlayerId: effectiveOrigin,
    timer: null,
  };
  room.inactivityVote = null;

  scheduleNextFlipThreeCard(room, onStateChange);
  return true;
}

function scheduleNextFlipThreeCard(
  room: RoomInternal,
  onStateChange: (room: RoomInternal, event?: GameEvent) => void
): void {
  if (!room.flipThreeState || room.phase !== 'PLAYING') return;

  room.flipThreeState.timer = setTimeout(() => {
    executeFlipThreeStep(room, onStateChange);
  }, FLIP_THREE_STEP_MS);
}

function executeFlipThreeStep(
  room: RoomInternal,
  onStateChange: (room: RoomInternal, event?: GameEvent) => void
): void {
  const ft = room.flipThreeState;
  if (!ft || room.phase !== 'PLAYING') return;

  const target = getPlayer(room, ft.targetPlayerId);
  if (!target || target.roundStatus !== 'ACTIVE') {
    // Target left or no longer active
    const { resumeAfter, originPlayerId } = ft;
    room.flipThreeState = null;
    discardDeferredActions(room);
    resumeFlowAfterAction(room, resumeAfter, originPlayerId, onStateChange);
    onStateChange(room);
    return;
  }

  const card = drawCardFromDeck(room);
  if (!card) {
    room.flipThreeState = null;
    finishRound(room, null, onStateChange);
    onStateChange(room);
    return;
  }

  ft.drawnCount += 1;
  ft.remaining -= 1;
  room.lastDrawnCard = { card, playerId: target.id, drawnAt: Date.now() };

  const ended = applyDrawnCard(
    room,
    target,
    card,
    'flip_three',
    ft.originPlayerId,
    onStateChange
  );

  if (ended || room.phase !== 'PLAYING') {
    room.flipThreeState = null;
    discardDeferredActions(room);
    onStateChange(room);
    return;
  }

  if (target.roundStatus !== 'ACTIVE') {
    // Busted during Flip Three — discard any deferred actions drawn during this Flip Three
    const { resumeAfter, originPlayerId } = ft;
    room.flipThreeState = null;
    discardDeferredActions(room);
    resumeFlowAfterAction(room, resumeAfter, originPlayerId, onStateChange);
    onStateChange(room);
    return;
  }

  if (ft.remaining > 0) {
    onStateChange(room);
    scheduleNextFlipThreeCard(room, onStateChange);
    return;
  }

  // Flip Three completed safely!
  const { resumeAfter, originPlayerId } = ft;
  room.flipThreeState = null;

  if (room.deferredActions.length > 0) {
    room.deferredResumeAfter = resumeAfter;
    room.deferredOriginPlayerId = originPlayerId;
    processDeferredActions(room, onStateChange);
    onStateChange(room);
    return;
  }

  resumeFlowAfterAction(room, resumeAfter, originPlayerId, onStateChange);
  onStateChange(room);
}

function discardDeferredActions(room: RoomInternal): void {
  while (room.deferredActions.length > 0) {
    const item = room.deferredActions.shift()!;
    room.discardPile.push(item.card);
  }
  room.deferredResumeAfter = null;
  room.deferredOriginPlayerId = null;
}

function processDeferredActions(
  room: RoomInternal,
  onStateChange: (room: RoomInternal, event?: GameEvent) => void
): void {
  while (room.deferredActions.length > 0 && room.phase === 'PLAYING') {
    if (room.pendingAction || room.flipThreeState) return;
    const item = room.deferredActions.shift()!;
    const actor = getPlayer(room, item.actorId);
    if (!actor || actor.roundStatus !== 'ACTIVE') {
      room.discardPile.push(item.card);
      continue;
    }
    const paused = queueTargetAction(
      room,
      actor,
      item.card,
      'deferred_queue',
      room.deferredOriginPlayerId ?? actor.id,
      onStateChange
    );
    if (paused) return;
  }

  if (room.phase !== 'PLAYING' || room.pendingAction || room.flipThreeState) return;

  const resume = room.deferredResumeAfter ?? 'advance_turn';
  const origin = room.deferredOriginPlayerId ?? room.currentPlayerId ?? '';
  room.deferredResumeAfter = null;
  room.deferredOriginPlayerId = null;
  resumeFlowAfterAction(room, resume, origin, onStateChange);
}

function resumeFlowAfterAction(
  room: RoomInternal,
  resumeAfter: 'deal' | 'advance_turn' | 'deferred_queue',
  originPlayerId: string,
  onStateChange: (room: RoomInternal, event?: GameEvent) => void
): void {
  if (room.phase !== 'PLAYING') return;

  if (resumeAfter === 'deferred_queue') {
    processDeferredActions(room, onStateChange);
    return;
  }

  if (resumeAfter === 'deal') {
    processDealQueue(room, onStateChange);
    return;
  }

  advanceTurnAfter(room, originPlayerId, onStateChange);
}

function findNextActivePlayer(
  room: RoomInternal,
  fromIndex: number,
  excludeStart: boolean
): InternalPlayer | null {
  const n = room.players.length;
  if (n === 0) return null;
  const startOffset = excludeStart ? 1 : 0;
  for (let i = startOffset; i < n + startOffset; i++) {
    const idx = (fromIndex + i) % n;
    const candidate = room.players[idx];
    if (candidate && candidate.roundStatus === 'ACTIVE') {
      return candidate;
    }
  }
  return null;
}

function advanceTurnAfter(
  room: RoomInternal,
  originPlayerId: string,
  onStateChange: (room: RoomInternal, event?: GameEvent) => void
): void {
  if (room.phase !== 'PLAYING') return;
  const anyActive = room.players.some((p) => p.roundStatus === 'ACTIVE');
  if (!anyActive) {
    finishRound(room, null, onStateChange);
    return;
  }

  const originIdx = room.players.findIndex((p) => p.id === originPlayerId);
  const baseIdx = originIdx >= 0 ? originIdx : room.dealerIndex;
  const next = findNextActivePlayer(room, baseIdx, true);

  if (!next) {
    finishRound(room, null, onStateChange);
    return;
  }

  room.currentPlayerId = next.id;
  resetTurnTimerAndVote(room);
}

export function handleHit(
  room: RoomInternal,
  playerId: string,
  onStateChange: (room: RoomInternal, event?: GameEvent) => void
): { error?: string } {
  if (room.phase !== 'PLAYING') return { error: 'Aucune manche en cours.' };
  if (room.pendingAction || room.flipThreeState) {
    return { error: 'Une action est déjà en cours de résolution.' };
  }
  if (room.currentPlayerId !== playerId) {
    return { error: "Ce n'est pas votre tour." };
  }

  const player = getPlayer(room, playerId);
  if (!player || player.roundStatus !== 'ACTIVE') {
    return { error: 'Vous ne pouvez plus jouer sur cette manche.' };
  }

  room.inactivityVote = null;
  const card = drawCardFromDeck(room);
  if (!card) {
    finishRound(room, null, onStateChange);
    onStateChange(room);
    return {};
  }

  room.lastDrawnCard = { card, playerId: player.id, drawnAt: Date.now() };
  const paused = applyDrawnCard(room, player, card, 'turn', player.id, onStateChange);
  if (!paused && room.phase === 'PLAYING') {
    advanceTurnAfter(room, player.id, onStateChange);
  }
  onStateChange(room);
  return {};
}

export function handleStay(
  room: RoomInternal,
  playerId: string,
  onStateChange: (room: RoomInternal, event?: GameEvent) => void
): { error?: string } {
  if (room.phase !== 'PLAYING') return { error: 'Aucune manche en cours.' };
  if (room.pendingAction || room.flipThreeState) {
    return { error: 'Résolvez d’abord l’action en cours.' };
  }
  if (room.currentPlayerId !== playerId) {
    return { error: "Ce n'est pas votre tour." };
  }

  const player = getPlayer(room, playerId);
  if (!player || player.roundStatus !== 'ACTIVE') {
    return { error: 'Action impossible.' };
  }

  if (player.numberCards.length === 0 && player.modifierCards.length === 0) {
    return { error: 'Vous devez piocher au moins une carte avant de vous arrêter.' };
  }

  room.inactivityVote = null;
  player.roundStatus = 'STAYED';
  const preview = computeHandScore(
    player.numberCards,
    player.modifierCards,
    'STAYED',
    false
  );

  const evt = pushEvent(room, {
    type: 'stay',
    actorId: player.id,
    points: preview.total,
    message: `${player.name} s'arrête et sécurise ${preview.total} pts.`,
  });

  advanceTurnAfter(room, player.id, onStateChange);
  onStateChange(room, evt);
  return {};
}

export function handleSelectTarget(
  room: RoomInternal,
  actorId: string,
  targetPlayerId: string,
  onStateChange: (room: RoomInternal, event?: GameEvent) => void
): { error?: string } {
  if (room.phase !== 'PLAYING' || !room.pendingAction) {
    return { error: 'Aucun choix de cible en attente.' };
  }
  if (room.pendingAction.actorId !== actorId) {
    return { error: "Ce n'est pas à vous de choisir la cible." };
  }
  if (!room.pendingAction.eligibleTargetIds.includes(targetPlayerId)) {
    return { error: 'Cette cible est invalide.' };
  }

  const actor = getPlayer(room, actorId);
  const target = getPlayer(room, targetPlayerId);
  if (!actor || !target || target.roundStatus !== 'ACTIVE') {
    return { error: 'Cible indisponible.' };
  }

  const action = room.pendingAction;
  room.pendingAction = null;
  room.inactivityVote = null;

  resolveActionOnTarget(
    room,
    actor,
    target,
    action.card,
    action.resumeAfter,
    action.originPlayerId,
    onStateChange
  );
  onStateChange(room);
  return {};
}

export function handleToggleSkipVote(
  room: RoomInternal,
  voterId: string,
  onStateChange: (room: RoomInternal, event?: GameEvent) => void
): { error?: string } {
  if (room.phase !== 'PLAYING') return { error: 'Aucune manche en cours.' };
  const targetId = getActiveActorId(room);
  if (!targetId) return { error: 'Aucun tour actif à passer.' };
  if (targetId === voterId) {
    return { error: 'Vous ne pouvez pas voter contre vous-même.' };
  }

  const target = getPlayer(room, targetId);
  const voter = getPlayer(room, voterId);
  if (!target || !voter) return { error: 'Joueur introuvable.' };

  const unlockAt =
    (room.turnStartedAt ?? Date.now()) + room.settings.voteUnlockSeconds * 1000;
  const isUnlocked = !target.connected || Date.now() >= unlockAt;
  if (!isUnlocked) {
    const remaining = Math.ceil((unlockAt - Date.now()) / 1000);
    return {
      error: `Le vote sera disponible dans ${remaining} s.`,
    };
  }

  if (!room.inactivityVote || room.inactivityVote.targetPlayerId !== targetId) {
    room.inactivityVote = {
      targetPlayerId: targetId,
      voterIds: new Set<string>(),
    };
  }

  if (room.inactivityVote.voterIds.has(voterId)) {
    room.inactivityVote.voterIds.delete(voterId);
    if (room.inactivityVote.voterIds.size === 0) {
      room.inactivityVote = null;
    }
    onStateChange(room);
    return {};
  }

  room.inactivityVote.voterIds.add(voterId);
  const required = getRequiredSkipVotes(room, targetId);

  if (room.inactivityVote.voterIds.size >= required) {
    // Confirmed user decision: voted inactive player is eliminated from current round (0 points)
    eliminatePlayerByVote(room, target, onStateChange);
  } else {
    onStateChange(room);
  }
  return {};
}

function eliminatePlayerByVote(
  room: RoomInternal,
  target: InternalPlayer,
  onStateChange: (room: RoomInternal, event?: GameEvent) => void
): void {
  room.inactivityVote = null;
  target.roundStatus = 'SKIPPED_OUT';

  const evt = pushEvent(room, {
    type: 'vote_skip_eliminated',
    targetId: target.id,
    message: `Vote majoritaire : ${target.name} est éliminé de la manche (0 pt).`,
  });

  if (room.pendingAction && room.pendingAction.actorId === target.id) {
    const action = room.pendingAction;
    room.pendingAction = null;
    room.discardPile.push(action.card);
    resumeFlowAfterAction(
      room,
      action.resumeAfter,
      action.originPlayerId,
      onStateChange
    );
    onStateChange(room, evt);
    return;
  }

  advanceTurnAfter(room, target.id, onStateChange);
  onStateChange(room, evt);
}

export function removePlayerFromRoom(
  room: RoomInternal,
  playerId: string,
  onStateChange: (room: RoomInternal, event?: GameEvent) => void
): { roomEmpty: boolean } {
  const idx = room.players.findIndex((p) => p.id === playerId);
  if (idx === -1) return { roomEmpty: room.players.length === 0 };

  const [removed] = room.players.splice(idx, 1);
  // Put any cards they held into discard pile
  room.discardPile.push(...removed.numberCards, ...removed.modifierCards);
  if (removed.secondChanceCard) room.discardPile.push(removed.secondChanceCard);
  if (removed.bustedOnCard) room.discardPile.push(removed.bustedOnCard);

  reindexSeats(room);
  if (room.dealerIndex >= room.players.length) {
    room.dealerIndex = 0;
  }

  // Remove from deal queue and vote
  room.dealQueue = room.dealQueue.filter((id) => id !== playerId);
  if (room.inactivityVote) {
    room.inactivityVote.voterIds.delete(playerId);
    if (room.inactivityVote.targetPlayerId === playerId) {
      room.inactivityVote = null;
    }
  }

  // Reassign host if needed
  if (room.hostPlayerId === playerId && room.players.length > 0) {
    const nextHost = room.players.find((p) => p.connected) ?? room.players[0];
    room.hostPlayerId = nextHost.id;
  }

  const evt = pushEvent(room, {
    type: 'player_left',
    actorId: playerId,
    message: `${removed.name} a quitté la table.`,
  });

  if (room.players.length === 0) {
    clearFlipThreeTimer(room);
    return { roomEmpty: true };
  }

  if (room.phase === 'PLAYING' && room.players.length < 2) {
    clearFlipThreeTimer(room);
    collectTableCardsToDiscard(room);
    room.phase = 'LOBBY';
    room.currentPlayerId = null;
    room.pendingAction = null;
    room.inactivityVote = null;
    pushEvent(room, {
      type: 'info',
      message: 'Partie interrompue : il faut au moins 2 joueurs à la table.',
    });
    onStateChange(room, evt);
    return { roomEmpty: false };
  }

  if (room.phase === 'PLAYING') {
    // Handle if Flip Three was targeting the leaving player
    if (room.flipThreeState && room.flipThreeState.targetPlayerId === playerId) {
      const { resumeAfter, originPlayerId } = room.flipThreeState;
      clearFlipThreeTimer(room);
      discardDeferredActions(room);
      resumeFlowAfterAction(room, resumeAfter, originPlayerId, onStateChange);
    } else if (room.pendingAction) {
      if (room.pendingAction.actorId === playerId) {
        const action = room.pendingAction;
        room.pendingAction = null;
        room.discardPile.push(action.card);
        resumeFlowAfterAction(
          room,
          action.resumeAfter,
          action.originPlayerId,
          onStateChange
        );
      } else {
        room.pendingAction.eligibleTargetIds =
          room.pendingAction.eligibleTargetIds.filter((id) => id !== playerId);
        if (room.pendingAction.eligibleTargetIds.length === 0) {
          const action = room.pendingAction;
          room.pendingAction = null;
          room.discardPile.push(action.card);
          resumeFlowAfterAction(
            room,
            action.resumeAfter,
            action.originPlayerId,
            onStateChange
          );
        } else if (room.pendingAction.eligibleTargetIds.length === 1) {
          const action = room.pendingAction;
          const actor = getPlayer(room, action.actorId);
          const soleTarget = getPlayer(room, action.eligibleTargetIds[0]);
          if (actor && soleTarget) {
            room.pendingAction = null;
            resolveActionOnTarget(
              room,
              actor,
              soleTarget,
              action.card,
              action.resumeAfter,
              action.originPlayerId,
              onStateChange
            );
          }
        }
      }
    } else if (room.currentPlayerId === playerId) {
      const next = findNextActivePlayer(
        room,
        Math.min(idx, room.players.length - 1),
        false
      );
      if (!next) {
        finishRound(room, null, onStateChange);
      } else {
        room.currentPlayerId = next.id;
        resetTurnTimerAndVote(room);
      }
    } else {
      // Check if remaining inactivity votes now reach majority
      recheckVoteThreshold(room, onStateChange);
    }
  }

  onStateChange(room, evt);
  return { roomEmpty: false };
}

export function recheckVoteThreshold(
  room: RoomInternal,
  onStateChange: (room: RoomInternal, event?: GameEvent) => void
): void {
  if (room.phase !== 'PLAYING' || !room.inactivityVote) return;
  const target = getPlayer(room, room.inactivityVote.targetPlayerId);
  if (!target) {
    room.inactivityVote = null;
    return;
  }
  const connectedVoterCount = Array.from(room.inactivityVote.voterIds).filter((id) => {
    const p = getPlayer(room, id);
    return p && p.connected && p.id !== target.id;
  }).length;
  const required = getRequiredSkipVotes(room, target.id);
  if (connectedVoterCount >= required && connectedVoterCount > 0) {
    eliminatePlayerByVote(room, target, onStateChange);
  }
}

function finishRound(
  room: RoomInternal,
  flip7WinnerId: string | null,
  onStateChange: (room: RoomInternal, event?: GameEvent) => void,
  priorEvent?: GameEvent
): void {
  clearFlipThreeTimer(room);
  room.pendingAction = null;
  room.dealQueue = [];
  room.deferredActions = [];
  room.inactivityVote = null;
  room.currentPlayerId = null;
  room.flip7WinnerId = flip7WinnerId;

  for (const p of room.players) {
    const isFlip7 = flip7WinnerId === p.id;
    const breakdown = computeHandScore(
      p.numberCards,
      p.modifierCards,
      p.roundStatus,
      isFlip7
    );
    p.lastRoundBreakdown = breakdown;
    p.totalScore += breakdown.total;

    const st = ensurePlayerStats(room.stats, p.id, p.name);
    if (isFlip7) st.flip7Count += 1;
    if (breakdown.total > st.bestRoundScore) {
      st.bestRoundScore = breakdown.total;
    }
    st.totalPoints += breakdown.total;
  }

  // Check if target score reached
  const maxScore = Math.max(...room.players.map((p) => p.totalScore), 0);
  const leaders = room.players.filter((p) => p.totalScore === maxScore);

  if (maxScore >= room.settings.targetScore) {
    if (leaders.length === 1) {
      // Clear winner!
      room.phase = 'GAME_OVER';
      room.winnerIds = [leaders[0].id];
      for (const p of room.players) {
        const st = ensurePlayerStats(room.stats, p.id, p.name);
        st.gamesPlayed += 1;
        if (p.id === leaders[0].id) {
          st.wins += 1;
        }
      }
      saveRoomStats(room.code, room.gameNumber, serializeStats(room));
      const winEvt = pushEvent(room, {
        type: 'game_over',
        actorId: leaders[0].id,
        points: leaders[0].totalScore,
        message: `${leaders[0].name} remporte la partie avec ${leaders[0].totalScore} pts !`,
      });
      onStateChange(room, priorEvent ?? winEvt);
      return;
    }

    // Tie at the top above targetScore -> tiebreaker round!
    room.isTiebreaker = true;
    room.phase = 'ROUND_SUMMARY';
    saveRoomStats(room.code, room.gameNumber, serializeStats(room));
    const tieEvt = pushEvent(room, {
      type: 'round_end',
      message: `Égalité en tête à ${maxScore} pts ! Une manche de départage va décider du vainqueur.`,
    });
    onStateChange(room, priorEvent ?? tieEvt);
    return;
  }

  room.phase = 'ROUND_SUMMARY';
  saveRoomStats(room.code, room.gameNumber, serializeStats(room));
  const endEvt = pushEvent(room, {
    type: 'round_end',
    message: `Fin de la manche ${room.roundNumber}.`,
  });
  onStateChange(room, priorEvent ?? endEvt);
}

function serializeStats(room: RoomInternal): PlayerStats[] {
  return Array.from(room.stats.values()).sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.flip7Count !== a.flip7Count) return b.flip7Count - a.flip7Count;
    return b.bestRoundScore - a.bestRoundScore;
  });
}

export function serializeRoomState(room: RoomInternal): RoomStatePublic {
  const now = Date.now();
  const activeActorId = getActiveActorId(room);
  const targetPlayer = activeActorId ? getPlayer(room, activeActorId) : null;

  let inactivityVotePublic: InactivityVotePublic | null = null;
  if (room.phase === 'PLAYING' && activeActorId && targetPlayer) {
    const unlockedAt =
      (room.turnStartedAt ?? now) + room.settings.voteUnlockSeconds * 1000;
    const isUnlocked = !targetPlayer.connected || now >= unlockedAt;
    const requiredVotes = getRequiredSkipVotes(room, activeActorId);
    const voterIds =
      room.inactivityVote && room.inactivityVote.targetPlayerId === activeActorId
        ? Array.from(room.inactivityVote.voterIds)
        : [];
    inactivityVotePublic = {
      targetPlayerId: activeActorId,
      voterIds,
      requiredVotes,
      unlockedAt,
      isUnlocked,
    };
  }

  const pendingActionPublic: PendingActionPublic | null = room.pendingAction
    ? {
        kind: room.pendingAction.kind,
        actorId: room.pendingAction.actorId,
        card: room.pendingAction.card,
        eligibleTargetIds: room.pendingAction.eligibleTargetIds,
      }
    : null;

  const flipThreeProgress: FlipThreeProgress | null = room.flipThreeState
    ? {
        targetPlayerId: room.flipThreeState.targetPlayerId,
        drawnCount: room.flipThreeState.drawnCount,
        total: room.flipThreeState.total,
      }
    : null;

  const playersPublic: PlayerPublic[] = room.players.map((p) => ({
    id: p.id,
    name: p.name,
    connected: p.connected,
    seatIndex: p.seatIndex,
    totalScore: p.totalScore,
    roundStatus: p.roundStatus,
    numberCards: p.numberCards,
    modifierCards: p.modifierCards,
    hasSecondChance: p.secondChanceCard !== null,
    bustedOnCard: p.bustedOnCard,
    lastRoundBreakdown: p.lastRoundBreakdown,
  }));

  return {
    code: room.code,
    phase: room.phase,
    hostPlayerId: room.hostPlayerId,
    settings: { ...room.settings },
    players: playersPublic,
    stats: serializeStats(room),
    gameNumber: room.gameNumber,
    roundNumber: room.roundNumber,
    isTiebreaker: room.isTiebreaker,
    dealerPlayerId: room.players[room.dealerIndex]?.id ?? null,
    currentPlayerId: room.currentPlayerId,
    drawPileCount: room.drawPile.length,
    discardPileCount: room.discardPile.length,
    lastDrawnCard: room.lastDrawnCard,
    pendingAction: pendingActionPublic,
    flipThreeProgress,
    turnStartedAt: room.turnStartedAt,
    inactivityVote: inactivityVotePublic,
    winnerIds: room.winnerIds,
    flip7WinnerId: room.flip7WinnerId,
    recentEvents: room.recentEvents,
    serverNow: now,
  };
}
