export type ModifierKind = '+2' | '+4' | '+6' | '+8' | '+10' | 'x2';
export type ActionKind = 'freeze' | 'flip_three' | 'second_chance';

export interface NumberCard {
  id: string;
  kind: 'number';
  value: number; // 0..12
}

export interface ModifierCard {
  id: string;
  kind: 'modifier';
  modifier: ModifierKind;
}

export interface ActionCard {
  id: string;
  kind: 'action';
  action: ActionKind;
}

export type Card = NumberCard | ModifierCard | ActionCard;

export type PlayerRoundStatus =
  | 'ACTIVE'
  | 'STAYED'
  | 'BUSTED'
  | 'FROZEN'
  | 'SKIPPED_OUT';

export type RoomPhase = 'LOBBY' | 'PLAYING' | 'ROUND_SUMMARY' | 'GAME_OVER';

export type TargetScoreOption = 100 | 150 | 200 | 250 | 300;

export type ReactionId = 'clap' | 'fire' | 'freeze' | 'skull' | 'clover' | 'devil';

export interface ReactionOption {
  id: ReactionId;
  emoji: string;
  label: string;
}

export const REACTION_OPTIONS: ReactionOption[] = [
  { id: 'clap', emoji: '👏', label: 'Bravo' },
  { id: 'fire', emoji: '🔥', label: 'Chaud !' },
  { id: 'freeze', emoji: '🥶', label: 'Gelé' },
  { id: 'skull', emoji: '💀', label: 'Aïe' },
  { id: 'clover', emoji: '🍀', label: 'Chance' },
  { id: 'devil', emoji: '😈', label: 'Oups' },
];

export const TARGET_SCORE_OPTIONS: TargetScoreOption[] = [100, 150, 200, 250, 300];

export interface RoundBreakdown {
  numberSum: number;
  hasMultiplier: boolean;
  multipliedSum: number;
  modifierBonus: number;
  flip7Bonus: number;
  total: number;
  status: PlayerRoundStatus;
}

export interface PlayerPublic {
  id: string;
  name: string;
  connected: boolean;
  seatIndex: number;
  totalScore: number;
  roundStatus: PlayerRoundStatus;
  numberCards: NumberCard[];
  modifierCards: ModifierCard[];
  hasSecondChance: boolean;
  bustedOnCard: NumberCard | null;
  lastRoundBreakdown: RoundBreakdown | null;
}

export interface PlayerStats {
  playerId: string;
  name: string;
  wins: number;
  gamesPlayed: number;
  flip7Count: number;
  bestRoundScore: number;
  totalPoints: number;
}

export interface PendingActionPublic {
  kind: 'freeze' | 'flip_three' | 'second_chance_pass';
  actorId: string;
  card: ActionCard;
  eligibleTargetIds: string[];
}

export interface FlipThreeProgress {
  targetPlayerId: string;
  drawnCount: number;
  total: number;
}

export interface InactivityVotePublic {
  targetPlayerId: string;
  voterIds: string[];
  requiredVotes: number;
  unlockedAt: number;
  isUnlocked: boolean;
}

export interface GameEvent {
  id: string;
  timestamp: number;
  type:
    | 'deal'
    | 'draw'
    | 'stay'
    | 'bust'
    | 'second_chance_saved'
    | 'second_chance_passed'
    | 'freeze'
    | 'flip_three_start'
    | 'flip_three_step'
    | 'flip_7'
    | 'vote_skip_eliminated'
    | 'round_end'
    | 'game_over'
    | 'player_left'
    | 'player_joined'
    | 'reshuffle'
    | 'info';
  actorId?: string;
  targetId?: string;
  card?: Card;
  message: string;
  points?: number;
}

export interface RoomSettings {
  targetScore: TargetScoreOption;
  voteUnlockSeconds: number;
}

export interface RoomStatePublic {
  code: string;
  phase: RoomPhase;
  hostPlayerId: string;
  settings: RoomSettings;
  players: PlayerPublic[];
  stats: PlayerStats[];
  gameNumber: number;
  roundNumber: number;
  isTiebreaker: boolean;
  dealerPlayerId: string | null;
  currentPlayerId: string | null;
  drawPileCount: number;
  discardPileCount: number;
  lastDrawnCard: {
    card: Card;
    playerId: string;
    drawnAt: number;
  } | null;
  pendingAction: PendingActionPublic | null;
  flipThreeProgress: FlipThreeProgress | null;
  turnStartedAt: number | null;
  inactivityVote: InactivityVotePublic | null;
  winnerIds: string[];
  flip7WinnerId: string | null;
  recentEvents: GameEvent[];
  serverNow: number;
}

export type ClientMessage =
  | { type: 'room:create'; name: string; targetScore?: TargetScoreOption }
  | { type: 'room:join'; code: string; name: string; sessionToken?: string }
  | { type: 'room:reconnect'; code: string; sessionToken: string }
  | { type: 'room:leave' }
  | { type: 'room:update_settings'; targetScore: TargetScoreOption }
  | { type: 'game:start' }
  | { type: 'game:next_round' }
  | { type: 'game:play_again' }
  | { type: 'game:hit' }
  | { type: 'game:stay' }
  | { type: 'game:select_target'; targetPlayerId: string }
  | { type: 'vote:toggle_skip' }
  | { type: 'room:reaction'; reactionId: ReactionId }
  | { type: 'ping'; ts: number };

export type ServerMessage =
  | {
      type: 'session:assigned';
      code: string;
      playerId: string;
      sessionToken: string;
      name: string;
    }
  | { type: 'room:state'; state: RoomStatePublic; event?: GameEvent }
  | {
      type: 'room:reaction';
      id: string;
      playerId: string;
      playerName: string;
      reactionId: ReactionId;
    }
  | { type: 'room:left'; reason?: string }
  | { type: 'error'; code: string; message: string }
  | { type: 'pong'; ts: number; serverNow: number };

export function computeHandScore(
  numberCards: NumberCard[],
  modifierCards: ModifierCard[],
  status: PlayerRoundStatus,
  hasFlip7Bonus: boolean
): RoundBreakdown {
  if (status === 'BUSTED' || status === 'SKIPPED_OUT') {
    return {
      numberSum: 0,
      hasMultiplier: false,
      multipliedSum: 0,
      modifierBonus: 0,
      flip7Bonus: 0,
      total: 0,
      status,
    };
  }

  const numberSum = numberCards.reduce((acc, c) => acc + c.value, 0);
  const hasMultiplier = modifierCards.some((c) => c.modifier === 'x2');
  const multipliedSum = hasMultiplier ? numberSum * 2 : numberSum;
  const modifierBonus = modifierCards.reduce((acc, c) => {
    if (c.modifier === 'x2') return acc;
    return acc + parseInt(c.modifier.slice(1), 10);
  }, 0);
  const flip7Bonus = hasFlip7Bonus ? 15 : 0;
  const total = multipliedSum + modifierBonus + flip7Bonus;

  return {
    numberSum,
    hasMultiplier,
    multipliedSum,
    modifierBonus,
    flip7Bonus,
    total,
    status,
  };
}
