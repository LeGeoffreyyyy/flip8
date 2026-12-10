import {
  ArrowRight,
  LogOut,
  RotateCcw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  RoomStatePublic,
  TARGET_SCORE_OPTIONS,
  TargetScoreOption,
} from '../shared/types';

interface RoundSummaryOverlayProps {
  room: RoomStatePublic;
  playerId: string;
  onNextRound: () => void;
  onPlayAgain: () => void;
  onUpdateTargetScore: (score: TargetScoreOption) => void;
  onLeaveTable: () => void;
}

function statusLabel(status: string): string {
  switch (status) {
    case 'STAYED':
      return 'Arrêté';
    case 'FROZEN':
      return 'Gelé';
    case 'BUSTED':
      return 'Bust';
    case 'SKIPPED_OUT':
      return 'Éliminé (vote)';
    default:
      return 'En jeu';
  }
}

export function RoundSummaryOverlay({
  room,
  playerId,
  onNextRound,
  onPlayAgain,
  onUpdateTargetScore,
  onLeaveTable,
}: RoundSummaryOverlayProps) {
  const isHost = room.hostPlayerId === playerId;
  const hostPlayer = room.players.find((p) => p.id === room.hostPlayerId);
  const canAdvanceRound = isHost || !(hostPlayer?.connected ?? true);
  const isGameOver = room.phase === 'GAME_OVER';
  const sortedPlayers = [...room.players].sort(
    (a, b) => b.totalScore - a.totalScore
  );
  const flip7Winner = room.flip7WinnerId
    ? room.players.find((p) => p.id === room.flip7WinnerId)
    : null;
  const winner =
    isGameOver && room.winnerIds.length > 0
      ? room.players.find((p) => p.id === room.winnerIds[0])
      : null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#082A1F] border border-[#F5ECD7]/18 shadow-2xl p-5 sm:p-7 space-y-5">
        {/* Header */}
        <div className="space-y-1.5 border-b border-[#F5ECD7]/12 pb-4">
          {isGameOver ? (
            <>
              <div className="flex items-center gap-2 text-[#E8B84B] text-xs font-semibold">
                <Trophy className="w-4 h-4" />
                <span>Partie #{room.gameNumber} terminée</span>
              </div>
              <h2 className="font-display text-3xl font-bold text-[#FAF4E6]">
                {winner
                  ? `${winner.name} remporte la partie !`
                  : 'Fin de partie'}
              </h2>
              {winner && (
                <p className="text-sm text-[#CBE0D6]">
                  Victoire avec{' '}
                  <strong className="font-mono-tabular text-[#E8B84B]">
                    {winner.totalScore} points
                  </strong>{' '}
                  en {room.roundNumber}{' '}
                  {room.roundNumber > 1 ? 'manches' : 'manche'}.
                </p>
              )}
            </>
          ) : (
            <>
              <p className="text-xs font-medium text-[#E8B84B]">
                Fin de la manche {room.roundNumber} · Objectif{' '}
                {room.settings.targetScore} pts
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#FAF4E6]">
                {room.isTiebreaker
                  ? 'Égalité en tête — Départage !'
                  : 'Décompte de la manche'}
              </h2>
            </>
          )}

          {flip7Winner && (
            <div className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-[#F4D078]">
              <Sparkles className="w-4 h-4" />
              <span>
                Flip 7 réalisé par {flip7Winner.name} (+15 points bonus) !
              </span>
            </div>
          )}
        </div>

        {/* Round Breakdown Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-[#F5ECD7]/12 text-xs text-[#B5CFC3]/75">
                <th className="py-2 pr-2 font-medium">Joueur</th>
                <th className="py-2 px-2 font-medium">Statut</th>
                <th className="py-2 px-2 font-medium text-right">Détail</th>
                <th className="py-2 px-2 font-medium text-right">Manche</th>
                <th className="py-2 pl-2 font-medium text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5ECD7]/10">
              {sortedPlayers.map((p, idx) => {
                const b = p.lastRoundBreakdown;
                const isWinnerRow = isGameOver && room.winnerIds.includes(p.id);
                const detailParts: string[] = [];
                if (b && b.total > 0) {
                  if (b.numberSum > 0) {
                    detailParts.push(
                      b.hasMultiplier ? `${b.numberSum}×2` : `${b.numberSum}`
                    );
                  }
                  if (b.modifierBonus > 0) {
                    detailParts.push(`+${b.modifierBonus}`);
                  }
                  if (b.flip7Bonus > 0) {
                    detailParts.push('+15 (F7)');
                  }
                }

                return (
                  <tr
                    key={p.id}
                    className={isWinnerRow ? 'bg-[#E0A12C]/10' : ''}
                  >
                    <td className="py-2.5 pr-2 font-semibold text-[#FAF4E6] max-w-[130px] truncate">
                      <span className="font-mono-tabular text-xs text-[#B5CFC3]/70 mr-2">
                        {idx + 1}.
                      </span>
                      {p.name}
                    </td>
                    <td className="py-2.5 px-2 text-xs text-[#C6DCD1] whitespace-nowrap">
                      {b ? statusLabel(b.status) : '—'}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-tabular text-xs text-[#B5CFC3]/80 whitespace-nowrap">
                      {detailParts.length > 0 ? detailParts.join(' ') : '0'}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right font-mono-tabular font-semibold whitespace-nowrap ${
                        (b?.total ?? 0) > 0
                          ? 'text-[#7BE0B4]'
                          : 'text-[#F07A72]'
                      }`}
                    >
                      +{b?.total ?? 0}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono-tabular font-bold text-[#FAF4E6] whitespace-nowrap">
                      {p.totalScore}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Cumulative Session Stats on Game Over */}
        {isGameOver && room.stats.length > 0 && (
          <div className="pt-4 border-t border-[#F5ECD7]/12 space-y-3">
            <h3 className="font-display text-base font-bold text-[#E8B84B]">
              Palmarès cumulé de la soirée ({room.gameNumber}{' '}
              {room.gameNumber > 1 ? 'parties' : 'partie'})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm text-left">
                <thead>
                  <tr className="border-b border-[#F5ECD7]/10 text-xs text-[#B5CFC3]/75">
                    <th className="py-1.5 pr-2 font-medium">Joueur</th>
                    <th className="py-1.5 px-2 font-medium text-right">
                      Victoires
                    </th>
                    <th className="py-1.5 px-2 font-medium text-right">
                      Flip 7
                    </th>
                    <th className="py-1.5 pl-2 font-medium text-right">
                      Meilleure manche
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F5ECD7]/8">
                  {room.stats.map((st) => (
                    <tr key={st.playerId}>
                      <td className="py-2 pr-2 text-[#FAF4E6] font-medium truncate max-w-[140px]">
                        {st.name}
                      </td>
                      <td className="py-2 px-2 text-right font-mono-tabular font-semibold text-[#E8B84B]">
                        {st.wins}/{st.gamesPlayed}
                      </td>
                      <td className="py-2 px-2 text-right font-mono-tabular text-[#D3E4DC]">
                        {st.flip7Count}
                      </td>
                      <td className="py-2 pl-2 text-right font-mono-tabular text-[#D3E4DC]">
                        {st.bestRoundScore}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {isHost && (
              <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-[#C6DCD1]">
                  Score cible pour la prochaine partie :
                </span>
                <div className="flex items-center gap-1">
                  {TARGET_SCORE_OPTIONS.map((score) => (
                    <button
                      key={score}
                      type="button"
                      onClick={() => onUpdateTargetScore(score)}
                      className={`px-2.5 py-1.5 rounded-md font-mono-tabular text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        room.settings.targetScore === score
                          ? 'bg-[#E0A12C] text-[#1A1305]'
                          : 'bg-[#051B14] text-[#D3E4DC] border border-[#F5ECD7]/14 hover:border-[#F5ECD7]/35'
                      }`}
                    >
                      {score}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer Actions */}
        <div className="pt-4 border-t border-[#F5ECD7]/12 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {isGameOver ? (
            <button
              type="button"
              onClick={onLeaveTable}
              className="h-11 px-4 rounded-xl border border-[#F5ECD7]/18 text-[#F5B5B0] hover:bg-[#C53B32]/20 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              <span>Quitter la table</span>
            </button>
          ) : (
            <span className="text-xs text-[#B5CFC3]/75 text-center sm:text-left">
              {isHost
                ? 'Le rôle de donneur tourne automatiquement.'
                : 'En attente de l’hôte pour la manche suivante…'}
            </span>
          )}

          {isGameOver ? (
            isHost ? (
              <button
                type="button"
                onClick={onPlayAgain}
                disabled={room.players.length < 2}
                className="h-12 px-6 rounded-xl bg-[#E0A12C] hover:bg-[#EBAD3B] disabled:opacity-50 text-[#1A1305] font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-colors shadow-lg whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Rejouer une partie</span>
              </button>
            ) : (
              <span className="text-sm text-[#C6DCD1] text-center py-2">
                En attente de l’hôte pour relancer…
              </span>
            )
          ) : canAdvanceRound ? (
            <button
              type="button"
              onClick={onNextRound}
              className="h-12 px-6 rounded-xl bg-[#E0A12C] hover:bg-[#EBAD3B] text-[#1A1305] font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-colors shadow-lg whitespace-nowrap shrink-0"
            >
              <span>
                {room.isTiebreaker
                  ? 'Lancer la manche de départage'
                  : 'Manche suivante'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
