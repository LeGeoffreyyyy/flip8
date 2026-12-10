import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useFlip7Socket } from './hooks/useFlip7Socket';
import { HomeView } from './components/HomeView';
import { LobbyView } from './components/LobbyView';
import { GameTableView } from './components/GameTableView';
import { RulesModal } from './components/RulesModal';
import { StatsModal } from './components/StatsModal';

const FELT_BG_IMAGE =
  '/src/assets/images/felt_table_texture_1796911548208.jpg';

export default function App() {
  const [rulesOpen, setRulesOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [bgError, setBgError] = useState(false);

  const initialJoinCode = useMemo(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const raw = params.get('code') ?? '';
      return raw.replace(/\D/g, '').slice(0, 6);
    } catch {
      return '';
    }
  }, []);

  const {
    connectionStatus,
    roomState,
    playerId,
    errorMessage,
    infoNotice,
    reactions,
    clockOffsetMs,
    clearError,
    clearNotice,
    createTable,
    joinTable,
    leaveTable,
    updateSettings,
    startGame,
    nextRound,
    playAgain,
    hit,
    stay,
    selectTarget,
    toggleSkipVote,
    sendReaction,
  } = useFlip7Socket();

  return (
    <div className="relative min-h-full w-full overflow-x-hidden bg-[#082E22] text-[#F6F0E4]">
      {/* Warm emerald felt tabletop background with clean CSS fallback */}
      <div
        className="pointer-events-none fixed inset-0 z-0"
        aria-hidden="true"
      >
        {!bgError && (
          <img
            src={FELT_BG_IMAGE}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setBgError(true)}
            className="w-full h-full object-cover opacity-55"
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 25%, rgba(16, 78, 56, 0.35) 0%, rgba(7, 36, 26, 0.82) 70%, rgba(4, 21, 15, 0.94) 100%)',
          }}
        />
      </div>

      {/* Real network reconnection banner (shown strictly when reconnecting) */}
      {connectionStatus === 'reconnecting' && (
        <div
          role="status"
          aria-live="polite"
          className="relative z-40 w-full bg-[#7A4B0C] border-b border-[#E8B84B]/40 text-[#FFF5DD] px-4 py-2 text-xs sm:text-sm font-medium flex items-center justify-center gap-2"
        >
          <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
          <span>
            Réseau interrompu — reconnexion automatique à votre table en cours…
          </span>
        </div>
      )}

      {/* Active View */}
      <div className="relative z-10 min-h-screen flex flex-col">
        {!roomState || !playerId ? (
          <HomeView
            initialJoinCode={initialJoinCode}
            errorMessage={errorMessage}
            infoNotice={infoNotice}
            isConnecting={connectionStatus === 'connecting'}
            onCreateTable={createTable}
            onJoinTable={joinTable}
            onOpenRules={() => setRulesOpen(true)}
            onDismissError={clearError}
            onDismissNotice={clearNotice}
          />
        ) : roomState.phase === 'LOBBY' ? (
          <LobbyView
            room={roomState}
            playerId={playerId}
            errorMessage={errorMessage}
            onUpdateTargetScore={updateSettings}
            onStartGame={startGame}
            onLeaveTable={leaveTable}
            onOpenRules={() => setRulesOpen(true)}
          />
        ) : (
          <GameTableView
            room={roomState}
            playerId={playerId}
            reactions={reactions}
            clockOffsetMs={clockOffsetMs}
            errorMessage={errorMessage}
            onHit={hit}
            onStay={stay}
            onSelectTarget={selectTarget}
            onToggleSkipVote={toggleSkipVote}
            onSendReaction={sendReaction}
            onNextRound={nextRound}
            onPlayAgain={playAgain}
            onUpdateTargetScore={updateSettings}
            onLeaveTable={leaveTable}
            onOpenRules={() => setRulesOpen(true)}
            onOpenStats={() => setStatsOpen(true)}
          />
        )}
      </div>

      {/* Modals */}
      <RulesModal
        open={rulesOpen}
        targetScore={roomState?.settings.targetScore ?? 200}
        onClose={() => setRulesOpen(false)}
      />
      <StatsModal
        open={statsOpen}
        gameNumber={roomState?.gameNumber ?? 0}
        stats={roomState?.stats ?? []}
        onClose={() => setStatsOpen(false)}
      />
    </div>
  );
}
