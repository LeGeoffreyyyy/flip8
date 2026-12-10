import { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Clock,
  Copy,
  Hand,
  Layers,
  LogOut,
  ShieldCheck,
  Snowflake,
  Trophy,
  UserX,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import {
  computeHandScore,
  PlayerPublic,
  REACTION_OPTIONS,
  ReactionId,
  RoomStatePublic,
  TargetScoreOption,
} from '../shared/types';
import type { LiveReaction } from '../hooks/useFlip7Socket';
import { soundEngine } from '../lib/sound';
import { CardBack, FlipCard } from './FlipCard';
import { RoundSummaryOverlay } from './RoundSummaryOverlay';

interface GameTableViewProps {
  room: RoomStatePublic;
  playerId: string;
  reactions: LiveReaction[];
  clockOffsetMs: number;
  errorMessage: string | null;
  onHit: () => void;
  onStay: () => void;
  onSelectTarget: (targetPlayerId: string) => void;
  onToggleSkipVote: () => void;
  onSendReaction: (reactionId: ReactionId) => void;
  onNextRound: () => void;
  onPlayAgain: () => void;
  onUpdateTargetScore: (score: TargetScoreOption) => void;
  onLeaveTable: () => void;
  onOpenRules: () => void;
  onOpenStats: () => void;
}

function getActionPrompt(kind: 'freeze' | 'flip_three' | 'second_chance_pass') {
  if (kind === 'freeze') {
    return {
      title: 'Carte Gel (Freeze)',
      instruction:
        'Choisissez un joueur actif à geler immédiatement (il garde ses points actuels).',
    };
  }
  if (kind === 'flip_three') {
    return {
      title: 'Carte Pioche 3 (Flip Three)',
      instruction:
        'Choisissez le joueur actif qui devra révéler 3 cartes d’affilée.',
    };
  }
  return {
    title: 'Seconde Chance en double',
    instruction:
      'Vous avez déjà une Seconde Chance : offrez celle-ci à un autre joueur actif.',
  };
}

function PlayerStatusText({
  player,
  isTurn,
  previewPoints,
}: {
  player: PlayerPublic;
  isTurn: boolean;
  previewPoints: number;
}) {
  if (player.roundStatus === 'BUSTED') {
    return (
      <span className="text-xs font-semibold text-[#F07A72]">Bust · 0 pt</span>
    );
  }
  if (player.roundStatus === 'SKIPPED_OUT') {
    return (
      <span className="text-xs font-semibold text-[#F07A72]">
        Éliminé (vote) · 0 pt
      </span>
    );
  }
  if (player.roundStatus === 'FROZEN') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#84CAFA]">
        <Snowflake className="w-3.5 h-3.5" />
        <span>Gelé · +{previewPoints} pts</span>
      </span>
    );
  }
  if (player.roundStatus === 'STAYED') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#7BE0B4]">
        <Check className="w-3.5 h-3.5" />
        <span>Arrêté · +{previewPoints} pts</span>
      </span>
    );
  }
  if (isTurn) {
    return (
      <span className="text-xs font-semibold text-[#E8B84B]">
        À son tour · +{previewPoints} pts
      </span>
    );
  }
  return (
    <span className="text-xs text-[#C6DCD1]/80 font-mono-tabular">
      +{previewPoints} pts · {player.numberCards.length}/7
    </span>
  );
}

export function GameTableView({
  room,
  playerId,
  reactions,
  clockOffsetMs,
  errorMessage,
  onHit,
  onStay,
  onSelectTarget,
  onToggleSkipVote,
  onSendReaction,
  onNextRound,
  onPlayAgain,
  onUpdateTargetScore,
  onLeaveTable,
  onOpenRules,
  onOpenStats,
}: GameTableViewProps) {
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  // Tick every second for the inactivity vote unlock countdown
  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const me = room.players.find((p) => p.id === playerId) ?? null;
  const opponents = room.players.filter((p) => p.id !== playerId);

  const activeActorId =
    room.pendingAction?.actorId ?? room.currentPlayerId ?? null;
  const activeActor = room.players.find((p) => p.id === activeActorId) ?? null;

  const isMyTurn =
    room.phase === 'PLAYING' &&
    !room.pendingAction &&
    !room.flipThreeProgress &&
    room.currentPlayerId === playerId &&
    me?.roundStatus === 'ACTIVE';

  const isMyPendingAction =
    room.phase === 'PLAYING' && room.pendingAction?.actorId === playerId;

  const myPreview = me
    ? computeHandScore(
        me.numberCards,
        me.modifierCards,
        me.roundStatus,
        me.numberCards.length >= 7
      )
    : null;

  const canStay =
    isMyTurn &&
    me !== null &&
    (me.numberCards.length > 0 || me.modifierCards.length > 0);

  // Synced inactivity vote calculations
  const syncedNow = nowTick + clockOffsetMs;
  const voteInfo = room.inactivityVote;
  const canShowVoteBar =
    room.phase === 'PLAYING' &&
    voteInfo !== null &&
    voteInfo.targetPlayerId !== playerId &&
    !room.flipThreeProgress;

  const voteTargetPlayer = voteInfo
    ? room.players.find((p) => p.id === voteInfo.targetPlayerId) ?? null
    : null;
  const voteSecondsLeft = voteInfo
    ? Math.max(0, Math.ceil((voteInfo.unlockedAt - syncedNow) / 1000))
    : 0;
  const isVoteUnlocked =
    voteInfo !== null &&
    (voteInfo.isUnlocked ||
      voteSecondsLeft === 0 ||
      (voteTargetPlayer !== null && !voteTargetPlayer.connected));
  const iHaveVoted =
    voteInfo !== null && voteInfo.voterIds.includes(playerId);

  const lastEvent =
    room.recentEvents.length > 0
      ? room.recentEvents[room.recentEvents.length - 1]
      : null;

  const flipThreeTarget = room.flipThreeProgress
    ? room.players.find((p) => p.id === room.flipThreeProgress?.targetPlayerId)
    : null;

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const copyRoomCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      // ignore
    }
  };

  const getPlayerReactions = (pid: string) =>
    reactions.filter((r) => r.playerId === pid);

  const formattedCode = `${room.code.slice(0, 3)} ${room.code.slice(3)}`;

  return (
    <div className="min-h-full flex flex-col">
      {/* Compact single-row Header (respects mobile <=15% height cap) */}
      <header className="w-full max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-3 border-b border-[#F5ECD7]/10">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <span className="font-display text-lg sm:text-xl font-bold text-[#FAF4E6] whitespace-nowrap shrink-0">
            Flip 7
          </span>
          <span className="text-[#F5ECD7]/30" aria-hidden="true">
            ·
          </span>
          <button
            type="button"
            onClick={() => void copyRoomCode()}
            title="Copier le code de la table"
            className="inline-flex items-center gap-1.5 font-mono-tabular text-xs sm:text-sm text-[#E8B84B] hover:text-[#F4CA69] transition-colors whitespace-nowrap shrink-0"
          >
            <span>#{formattedCode}</span>
            {copiedCode ? (
              <Check className="w-3.5 h-3.5 text-[#7BE0B4]" />
            ) : (
              <Copy className="w-3.5 h-3.5 opacity-75" />
            )}
          </button>
          <span
            className="hidden md:inline text-[#F5ECD7]/30"
            aria-hidden="true"
          >
            ·
          </span>
          <span className="hidden md:inline text-xs text-[#C6DCD1]/80 font-mono-tabular whitespace-nowrap">
            Manche {room.roundNumber} · Objectif {room.settings.targetScore} pts
          </span>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleSound}
            className="p-2 rounded-lg text-[#C6DCD1] hover:text-white hover:bg-white/10 transition-colors"
            aria-label={muted ? 'Activer le son' : 'Couper le son'}
            title={muted ? 'Activer le son' : 'Couper le son'}
          >
            {muted ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={onOpenStats}
            className="p-2 sm:px-2.5 sm:py-1.5 rounded-lg text-[#C6DCD1] hover:text-white hover:bg-white/10 transition-colors inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap"
            aria-label="Statistiques"
          >
            <Trophy className="w-4 h-4 text-[#E8B84B]" />
            <span className="hidden sm:inline">Stats</span>
          </button>
          <button
            type="button"
            onClick={onOpenRules}
            className="p-2 sm:px-2.5 sm:py-1.5 rounded-lg text-[#C6DCD1] hover:text-white hover:bg-white/10 transition-colors inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap"
            aria-label="Règles"
          >
            <BookOpen className="w-4 h-4" />
            <span className="hidden sm:inline">Règles</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmLeaveOpen(true)}
            className="p-2 sm:px-2.5 sm:py-1.5 rounded-lg text-[#F5B5B0] hover:bg-[#C53B32]/20 transition-colors inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap"
            aria-label="Quitter la table"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Quitter</span>
          </button>
        </div>
      </header>

      {/* Main Tabletop Area */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-3 sm:py-4 flex flex-col gap-3 sm:gap-4 pb-6">
        {/* Mobile compact round metadata line */}
        <div className="flex md:hidden items-center justify-between text-xs text-[#C6DCD1]/80 font-mono-tabular px-0.5">
          <span>
            Manche {room.roundNumber}
            {room.isTiebreaker ? ' (Départage)' : ''}
          </span>
          <span>Objectif {room.settings.targetScore} pts</span>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="px-3.5 py-2.5 rounded-xl bg-[#541D19]/90 border border-[#E06C65]/40 text-xs sm:text-sm text-[#FFE5E3]"
          >
            {errorMessage}
          </div>
        )}

        {/* Opponents Grid */}
        <section aria-label="Adversaires" className="w-full">
          <div
            className={`grid gap-2.5 sm:gap-3 ${
              opponents.length === 1
                ? 'grid-cols-1 max-w-xl mx-auto'
                : opponents.length === 2
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
            }`}
          >
            {opponents.map((opp) => {
              const isOppTurn = activeActorId === opp.id && room.phase === 'PLAYING';
              const isDealer = room.dealerPlayerId === opp.id;
              const isTargetable =
                isMyPendingAction &&
                room.pendingAction?.eligibleTargetIds.includes(opp.id);
              const oppPreview = computeHandScore(
                opp.numberCards,
                opp.modifierCards,
                opp.roundStatus,
                opp.numberCards.length >= 7
              );
              const oppReactions = getPlayerReactions(opp.id);
              const isOut =
                opp.roundStatus === 'BUSTED' ||
                opp.roundStatus === 'SKIPPED_OUT';

              return (
                <div
                  key={opp.id}
                  onClick={() => {
                    if (isTargetable) onSelectTarget(opp.id);
                  }}
                  role={isTargetable ? 'button' : undefined}
                  tabIndex={isTargetable ? 0 : undefined}
                  onKeyDown={(e) => {
                    if (isTargetable && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      onSelectTarget(opp.id);
                    }
                  }}
                  className={`relative rounded-2xl p-3 sm:p-3.5 transition-all ${
                    isTargetable
                      ? 'cursor-pointer bg-[#124934]/95 border-2 border-[#E0A12C] shadow-lg shadow-[#E0A12C]/15 hover:bg-[#17573F]'
                      : isOppTurn
                        ? 'bg-[#0C3B2A]/95 border border-[#E0A12C]/80 shadow-md'
                        : 'bg-[#07261C]/82 border border-[#F5ECD7]/12'
                  } ${isOut ? 'opacity-75' : ''}`}
                >
                  {/* Floating reaction bubbles */}
                  {oppReactions.length > 0 && (
                    <div className="pointer-events-none absolute -top-3 right-3 z-20 flex gap-1">
                      {oppReactions.map((rx) => {
                        const opt = REACTION_OPTIONS.find(
                          (o) => o.id === rx.reactionId
                        );
                        return (
                          <span
                            key={rx.id}
                            className="animate-reaction-float text-2xl drop-shadow-md"
                            aria-hidden="true"
                          >
                            {opt?.emoji}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {/* Opponent top header */}
                  <div className="flex items-start justify-between gap-2 mb-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-sm sm:text-base text-[#FAF4E6] truncate">
                          {opp.name}
                        </span>
                        {isDealer && (
                          <span className="text-[11px] text-[#E8B84B]/85 shrink-0">
                            · Donneur
                          </span>
                        )}
                        {!opp.connected && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#F07A72] shrink-0">
                            <WifiOff className="w-3 h-3" />
                            <span>Hors-ligne</span>
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5">
                        <PlayerStatusText
                          player={opp}
                          isTurn={isOppTurn}
                          previewPoints={oppPreview.total}
                        />
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono-tabular text-base sm:text-lg font-bold text-[#FAF4E6] leading-tight">
                        {opp.totalScore}
                        <span className="text-xs font-normal text-[#B5CFC3]/65">
                          /{room.settings.targetScore}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Opponent cards row */}
                  <div className="flex items-center gap-1.5 overflow-x-auto cards-scroll pb-0.5 min-h-[4.35rem] sm:min-h-[5.1rem]">
                    {opp.numberCards.length === 0 &&
                    opp.modifierCards.length === 0 &&
                    !opp.hasSecondChance &&
                    !opp.bustedOnCard ? (
                      <span className="text-xs text-[#9DBCAE]/55 italic">
                        En attente de carte…
                      </span>
                    ) : (
                      <>
                        {opp.numberCards.map((c) => (
                          <FlipCard
                            key={c.id}
                            card={c}
                            size="sm"
                            dimmed={isOut}
                            highlight={room.lastDrawnCard?.card.id === c.id}
                          />
                        ))}
                        {opp.bustedOnCard && (
                          <FlipCard
                            card={opp.bustedOnCard}
                            size="sm"
                            busted
                          />
                        )}
                        {opp.modifierCards.map((c) => (
                          <FlipCard
                            key={c.id}
                            card={c}
                            size="sm"
                            dimmed={isOut}
                            highlight={room.lastDrawnCard?.card.id === c.id}
                          />
                        ))}
                        {opp.hasSecondChance && (
                          <FlipCard
                            card={{
                              id: `sc-${opp.id}`,
                              kind: 'action',
                              action: 'second_chance',
                            }}
                            size="sm"
                            dimmed={isOut}
                          />
                        )}
                      </>
                    )}
                  </div>

                  {isTargetable && (
                    <div className="mt-2 pt-2 border-t border-[#E0A12C]/30 flex justify-end">
                      <span className="text-xs font-semibold text-[#F4CA69]">
                        Cliquer pour cibler {opp.name} →
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Center Felt Strip: Draw Pile, Last Drawn Card, Live Feed & Inactivity Vote */}
        <section
          aria-label="Centre de table"
          className="rounded-2xl bg-[#062219]/78 border border-[#F5ECD7]/12 px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4"
        >
          {/* Left: Deck + Last Drawn Card + Event Narrative */}
          <div className="flex items-center gap-4 min-w-0">
            <div className="flex items-center gap-3 shrink-0">
              <div className="flex flex-col items-center gap-1">
                <CardBack size="sm" count={room.drawPileCount} />
                <span className="text-[11px] text-[#B5CFC3]/75">Pioche</span>
              </div>

              {room.lastDrawnCard && (
                <div className="flex flex-col items-center gap-1">
                  <FlipCard
                    key={room.lastDrawnCard.card.id}
                    card={room.lastDrawnCard.card}
                    size="sm"
                    animate
                  />
                  <span className="text-[11px] text-[#B5CFC3]/75">
                    Dernière
                  </span>
                </div>
              )}
            </div>

            <div className="min-w-0 space-y-1">
              {room.flipThreeProgress && flipThreeTarget ? (
                <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#F49A7E]">
                  <Layers className="w-4 h-4 shrink-0" />
                  <span>
                    Pioche 3 sur {flipThreeTarget.name} — Carte{' '}
                    {room.flipThreeProgress.drawnCount} /{' '}
                    {room.flipThreeProgress.total}
                  </span>
                </div>
              ) : room.pendingAction ? (
                <div className="text-sm font-semibold text-[#E8B84B]">
                  {isMyPendingAction
                    ? getActionPrompt(room.pendingAction.kind).title
                    : `${activeActor?.name ?? 'Un joueur'} choisit une cible…`}
                </div>
              ) : (
                <div className="text-sm font-semibold text-[#FAF4E6]">
                  {isMyTurn
                    ? 'À vous de jouer !'
                    : activeActor
                      ? `Tour de ${activeActor.name}`
                      : 'Table Flip 7'}
                </div>
              )}

              {lastEvent && (
                <p className="text-xs sm:text-sm text-[#C6DCD1]/85 leading-snug">
                  {lastEvent.message}
                </p>
              )}

              <p className="text-[11px] text-[#9DBCAE]/70 font-mono-tabular">
                Défausse : {room.discardPileCount}
              </p>
            </div>
          </div>

          {/* Right: Inactivity Vote Panel (when waiting on another player) */}
          {canShowVoteBar && voteTargetPlayer && (
            <div className="lg:border-l lg:border-[#F5ECD7]/12 lg:pl-5 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#F5ECD7]/10 flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-2 shrink-0">
              {!isVoteUnlocked ? (
                <div className="inline-flex items-center gap-1.5 text-xs text-[#B5CFC3]/75 font-mono-tabular">
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    Vote d’inactivité disponible dans {voteSecondsLeft} s
                  </span>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onToggleSkipVote}
                    className={`h-10 px-3.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                      iHaveVoted
                        ? 'bg-[#C53B32] text-white hover:bg-[#D4473E]'
                        : 'bg-[#3C1B19] border border-[#E06C65]/40 text-[#FFD8D5] hover:bg-[#522320]'
                    }`}
                  >
                    <UserX className="w-4 h-4 shrink-0" />
                    <span>
                      {iHaveVoted
                        ? `Vote enregistré (${voteInfo.voterIds.length}/${voteInfo.requiredVotes}) · Annuler`
                        : `Éliminer ${voteTargetPlayer.name} (${voteInfo.voterIds.length}/${voteInfo.requiredVotes})`}
                    </span>
                  </button>
                  <span className="text-[11px] text-[#C6DCD1]/70">
                    Inactif ? La majorité l’élimine de la manche (0 pt).
                  </span>
                </>
              )}
            </div>
          )}
        </section>

        {/* My Player Mat (Primary Focal Anchor, Bottom) */}
        {me && myPreview && (
          <section
            aria-label="Votre tapis de jeu"
            className={`relative mt-auto rounded-2xl p-4 sm:p-5 transition-all ${
              isMyTurn || isMyPendingAction
                ? 'bg-[#0C3F2D]/95 border-2 border-[#E0A12C] shadow-2xl shadow-black/35'
                : 'bg-[#07261C]/92 border border-[#F5ECD7]/15 shadow-xl'
            }`}
          >
            {/* Floating self reactions */}
            {getPlayerReactions(me.id).length > 0 && (
              <div className="pointer-events-none absolute -top-4 right-5 z-20 flex gap-1.5">
                {getPlayerReactions(me.id).map((rx) => {
                  const opt = REACTION_OPTIONS.find(
                    (o) => o.id === rx.reactionId
                  );
                  return (
                    <span
                      key={rx.id}
                      className="animate-reaction-float text-3xl drop-shadow-md"
                      aria-hidden="true"
                    >
                      {opt?.emoji}
                    </span>
                  );
                })}
              </div>
            )}

            {/* Header Row: Name, Flip 7 progress, Total Score */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-[#FAF4E6]">
                    {me.name}
                  </h2>
                  {room.dealerPlayerId === me.id && (
                    <span className="text-xs text-[#E8B84B]">· Donneur</span>
                  )}
                  {me.hasSecondChance && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#7BE0B4]">
                      · <ShieldCheck className="w-3.5 h-3.5" /> Seconde Chance
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs text-[#C6DCD1]/85 font-mono-tabular">
                  <PlayerStatusText
                    player={me}
                    isTurn={isMyTurn}
                    previewPoints={myPreview.total}
                  />
                  <span aria-hidden="true">·</span>
                  <span>
                    Flip 7 : {me.numberCards.length} / 7 nombres uniques
                  </span>
                </div>
              </div>

              <div className="flex items-baseline gap-4">
                <div className="text-right">
                  <div className="text-[11px] text-[#B5CFC3]/75">Manche</div>
                  <div className="font-mono-tabular text-xl sm:text-2xl font-bold text-[#E8B84B] leading-none">
                    +{myPreview.total}
                  </div>
                </div>
                <div className="h-8 w-px bg-[#F5ECD7]/14" aria-hidden="true" />
                <div className="text-right">
                  <div className="text-[11px] text-[#B5CFC3]/75">Total</div>
                  <div className="font-mono-tabular text-xl sm:text-2xl font-bold text-[#FAF4E6] leading-none">
                    {me.totalScore}
                    <span className="text-xs font-normal text-[#B5CFC3]/65">
                      /{room.settings.targetScore}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Flip 7 subtle 7-segment progress track */}
            <div
              className="grid grid-cols-7 gap-1.5 mb-4"
              aria-label={`Progression Flip 7 : ${me.numberCards.length} sur 7`}
            >
              {[0, 1, 2, 3, 4, 5, 6].map((slot) => (
                <div
                  key={slot}
                  className={`h-1.5 rounded-full transition-colors ${
                    slot < me.numberCards.length
                      ? me.roundStatus === 'BUSTED' ||
                        me.roundStatus === 'SKIPPED_OUT'
                        ? 'bg-[#C53B32]/70'
                        : 'bg-[#E0A12C]'
                      : 'bg-[#F5ECD7]/12'
                  }`}
                />
              ))}
            </div>

            {/* My Cards Row */}
            <div className="flex items-center gap-2 sm:gap-2.5 overflow-x-auto cards-scroll pb-2 min-h-[6.25rem] sm:min-h-[7.25rem]">
              {me.numberCards.length === 0 &&
              me.modifierCards.length === 0 &&
              !me.hasSecondChance &&
              !me.bustedOnCard ? (
                <p className="text-sm text-[#B5CFC3]/65 italic">
                  Aucune carte posée pour l’instant.
                </p>
              ) : (
                <>
                  {me.numberCards.map((c) => (
                    <FlipCard
                      key={c.id}
                      card={c}
                      size="md"
                      dimmed={
                        me.roundStatus === 'BUSTED' ||
                        me.roundStatus === 'SKIPPED_OUT'
                      }
                      highlight={room.lastDrawnCard?.card.id === c.id}
                      animate={room.lastDrawnCard?.card.id === c.id}
                    />
                  ))}
                  {me.bustedOnCard && (
                    <FlipCard card={me.bustedOnCard} size="md" busted />
                  )}
                  {me.modifierCards.map((c) => (
                    <FlipCard
                      key={c.id}
                      card={c}
                      size="md"
                      dimmed={
                        me.roundStatus === 'BUSTED' ||
                        me.roundStatus === 'SKIPPED_OUT'
                      }
                      highlight={room.lastDrawnCard?.card.id === c.id}
                      animate={room.lastDrawnCard?.card.id === c.id}
                    />
                  ))}
                  {me.hasSecondChance && (
                    <FlipCard
                      card={{
                        id: `my-sc-${me.id}`,
                        kind: 'action',
                        action: 'second_chance',
                      }}
                      size="md"
                      dimmed={
                        me.roundStatus === 'BUSTED' ||
                        me.roundStatus === 'SKIPPED_OUT'
                      }
                    />
                  )}
                </>
              )}
            </div>

            {/* Pending Target Selection Controls (when it's MY action to assign) */}
            {isMyPendingAction && room.pendingAction && (
              <div className="mt-3 pt-3.5 border-t border-[#E0A12C]/35 space-y-3">
                <p className="text-sm font-medium text-[#FAF4E6]">
                  {getActionPrompt(room.pendingAction.kind).instruction}
                </p>
                <div className="flex flex-wrap gap-2">
                  {room.pendingAction.eligibleTargetIds.map((tid) => {
                    const target = room.players.find((p) => p.id === tid);
                    if (!target) return null;
                    const isSelfTarget = tid === playerId;
                    return (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => onSelectTarget(tid)}
                        className="h-11 px-4 rounded-xl bg-[#E0A12C] hover:bg-[#EBAD3B] active:scale-[0.98] text-[#1A1305] font-semibold text-sm transition-all whitespace-nowrap shrink-0"
                      >
                        {isSelfTarget
                          ? `Moi-même (${target.name})`
                          : target.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Primary Turn Controls + Quick Reactions Bar */}
            <div className="mt-3 pt-3.5 border-t border-[#F5ECD7]/12 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              {/* Hit / Stay buttons */}
              {isMyTurn ? (
                <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
                  <button
                    type="button"
                    onClick={onHit}
                    className="h-13 sm:h-12 px-6 rounded-xl bg-[#E0A12C] hover:bg-[#EBAD3B] active:scale-[0.98] text-[#1A1305] font-bold text-base inline-flex items-center justify-center gap-2 transition-all shadow-lg shadow-black/25 whitespace-nowrap shrink-0"
                  >
                    <Layers className="w-5 h-5" />
                    <span>Piocher</span>
                  </button>
                  <button
                    type="button"
                    disabled={!canStay}
                    onClick={onStay}
                    className="h-13 sm:h-12 px-5 rounded-xl bg-[#FAF4E6] hover:bg-white active:scale-[0.98] disabled:opacity-45 text-[#13261E] font-bold text-base inline-flex items-center justify-center gap-2 transition-all shadow-md whitespace-nowrap shrink-0"
                  >
                    <Hand className="w-5 h-5" />
                    <span>S’arrêter (+{myPreview.total})</span>
                  </button>
                </div>
              ) : (
                <div className="text-sm text-[#C6DCD1]/85">
                  {isMyPendingAction
                    ? 'Sélectionnez une cible ci-dessus pour continuer.'
                    : me.roundStatus === 'STAYED'
                      ? `Vous êtes arrêté avec +${myPreview.total} pts pour cette manche.`
                      : me.roundStatus === 'FROZEN'
                        ? `Vous avez été gelé avec +${myPreview.total} pts.`
                        : me.roundStatus === 'BUSTED'
                          ? 'Bust sur cette manche (0 pt). Patientez jusqu’à la manche suivante.'
                          : me.roundStatus === 'SKIPPED_OUT'
                            ? 'Éliminé de cette manche suite au vote d’inactivité (0 pt).'
                            : activeActor
                              ? `En attente de ${activeActor.name}…`
                              : 'Manche en cours…'}
                </div>
              )}

              {/* One-click Quick Reactions */}
              <div
                className="flex items-center justify-between sm:justify-end gap-1"
                aria-label="Réactions rapides"
              >
                {REACTION_OPTIONS.map((rx) => (
                  <button
                    key={rx.id}
                    type="button"
                    onClick={() => onSendReaction(rx.id)}
                    title={rx.label}
                    aria-label={`Réaction ${rx.label}`}
                    className="w-10 h-10 rounded-xl bg-[#051B14]/80 hover:bg-[#114A36] active:scale-95 border border-[#F5ECD7]/12 flex items-center justify-center text-lg transition-transform shrink-0"
                  >
                    {rx.emoji}
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Round Summary / Game Over Overlay */}
      {(room.phase === 'ROUND_SUMMARY' || room.phase === 'GAME_OVER') && (
        <RoundSummaryOverlay
          room={room}
          playerId={playerId}
          onNextRound={onNextRound}
          onPlayAgain={onPlayAgain}
          onUpdateTargetScore={onUpdateTargetScore}
          onLeaveTable={onLeaveTable}
        />
      )}

      {/* Leave Confirmation Dialog */}
      {confirmLeaveOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmLeaveOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#092C21] border border-[#F5ECD7]/16 p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-xl font-bold text-[#FAF4E6]">
              Quitter la table ?
            </h3>
            <p className="text-sm text-[#CBE0D6]/85 leading-relaxed">
              Vous quitterez définitivement la partie en cours. Les autres
              joueurs pourront continuer sans blocage.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmLeaveOpen(false)}
                className="h-10 px-4 rounded-xl bg-[#051B14] border border-[#F5ECD7]/16 text-sm font-medium text-[#E6EFEA] hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
              >
                Rester
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmLeaveOpen(false);
                  onLeaveTable();
                }}
                className="h-10 px-4 rounded-xl bg-[#C53B32] hover:bg-[#D6483F] text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                Quitter la table
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
