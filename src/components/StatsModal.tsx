import { Trophy, X } from 'lucide-react';
import type { PlayerStats } from '../shared/types';

interface StatsModalProps {
  open: boolean;
  gameNumber: number;
  stats: PlayerStats[];
  onClose: () => void;
}

export function StatsModal({
  open,
  gameNumber,
  stats,
  onClose,
}: StatsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stats-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[82vh] overflow-y-auto rounded-2xl bg-[#092C21] border border-[#F5ECD7]/15 text-[#F6F0E4] shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#F5ECD7]/12">
          <div>
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-[#E8B84B]" />
              <h2
                id="stats-modal-title"
                className="font-display text-2xl font-bold text-[#FAF4E6]"
              >
                Statistiques de la table
              </h2>
            </div>
            <p className="text-xs text-[#CBE0D6]/80 mt-1">
              {gameNumber === 0
                ? 'Aucune partie terminée pour le moment'
                : `${gameNumber} ${gameNumber > 1 ? 'parties lancées' : 'partie lancée'} sur cette table`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#CBE0D6] hover:text-white hover:bg-white/10 transition-colors shrink-0"
            aria-label="Fermer les statistiques"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="pt-4">
          {stats.length === 0 ? (
            <p className="text-sm text-[#B5CFC3]/80 py-4">
              Aucune statistique enregistrée.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-[#F5ECD7]/12 text-xs text-[#B5CFC3]/75">
                    <th className="py-2 pr-2 font-medium">Joueur</th>
                    <th className="py-2 px-2 font-medium text-right">
                      Victoires
                    </th>
                    <th className="py-2 px-2 font-medium text-right">
                      Taux
                    </th>
                    <th className="py-2 px-2 font-medium text-right">Flip 7</th>
                    <th className="py-2 pl-2 font-medium text-right">
                      Meilleure manche
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F5ECD7]/10">
                  {stats.map((st, idx) => {
                    const rate =
                      st.gamesPlayed > 0
                        ? Math.round((st.wins / st.gamesPlayed) * 100)
                        : 0;
                    return (
                      <tr key={st.playerId}>
                        <td className="py-2.5 pr-2 font-medium text-[#FAF4E6] max-w-[140px] truncate">
                          <span className="font-mono-tabular text-xs text-[#B5CFC3]/70 mr-2">
                            {idx + 1}.
                          </span>
                          {st.name}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono-tabular font-semibold text-[#E8B84B]">
                          {st.wins}
                          <span className="text-xs font-normal text-[#B5CFC3]/65">
                            /{st.gamesPlayed}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono-tabular text-[#D3E4DC]">
                          {rate}%
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono-tabular text-[#D3E4DC]">
                          {st.flip7Count}
                        </td>
                        <td className="py-2.5 pl-2 text-right font-mono-tabular text-[#D3E4DC]">
                          {st.bestRoundScore}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="pt-5 mt-4 border-t border-[#F5ECD7]/12 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#0F4935] hover:bg-[#145B42] text-[#FAF4E6] font-medium text-sm transition-colors whitespace-nowrap shrink-0"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
