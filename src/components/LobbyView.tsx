import { useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Crown,
  Link2,
  LogOut,
  Play,
  Trophy,
  WifiOff,
} from 'lucide-react';
import {
  RoomStatePublic,
  TARGET_SCORE_OPTIONS,
  TargetScoreOption,
} from '../shared/types';

interface LobbyViewProps {
  room: RoomStatePublic;
  playerId: string;
  errorMessage: string | null;
  onUpdateTargetScore: (score: TargetScoreOption) => void;
  onStartGame: () => void;
  onLeaveTable: () => void;
  onOpenRules: () => void;
}

export function LobbyView({
  room,
  playerId,
  errorMessage,
  onUpdateTargetScore,
  onStartGame,
  onLeaveTable,
  onOpenRules,
}: LobbyViewProps) {
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const isHost = room.hostPlayerId === playerId;
  const canStart = room.players.length >= 2;
  const formattedCode = `${room.code.slice(0, 3)} ${room.code.slice(3)}`;

  const copyText = async (text: string, kind: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // Fallback copy if clipboard blocked
      const input = document.createElement('input');
      input.value = text;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopiedType(kind);
      setTimeout(() => setCopiedType(null), 1800);
    }
  };

  const shareUrl = `${window.location.origin}${window.location.pathname}?code=${room.code}`;
  const hasPlayedGames = room.stats.some((s) => s.gamesPlayed > 0);

  return (
    <div className="min-h-full flex flex-col">
      {/* Top Bar */}
      <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4 border-b border-[#F5ECD7]/10">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-display text-xl sm:text-2xl font-bold text-[#FAF4E6] whitespace-nowrap shrink-0">
            Flip 7
          </span>
          <span className="text-[#F5ECD7]/30" aria-hidden="true">
            ·
          </span>
          <span className="text-sm text-[#C6DCD1] truncate">
            Salon d’attente
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenRules}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-[#E6EFEA] hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-4 h-4 text-[#E8B84B]" />
            <span className="hidden sm:inline">Règles</span>
          </button>
          <button
            type="button"
            onClick={onLeaveTable}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-[#F5B5B0] hover:bg-[#C53B32]/20 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" />
            <span>Quitter</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {errorMessage && (
          <div
            role="alert"
            className="px-4 py-3 rounded-xl bg-[#541D19]/90 border border-[#E06C65]/40 text-sm text-[#FFE5E3]"
          >
            {errorMessage}
          </div>
        )}

        {/* Code invitation banner */}
        <section className="rounded-2xl bg-[#07261C]/90 border border-[#F5ECD7]/15 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div>
            <p className="text-xs font-medium text-[#E8B84B] mb-1">
              Code de la table privée
            </p>
            <div className="font-mono-tabular text-4xl sm:text-5xl font-bold tracking-[0.18em] text-[#FAF4E6]">
              {formattedCode}
            </div>
            <p className="text-xs text-[#C6DCD1]/75 mt-1.5">
              Partagez ce code à 6 chiffres ou le lien d’invitation avec vos amis.
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-col gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void copyText(room.code, 'code')}
              className="flex-1 sm:flex-none h-11 px-4 rounded-xl bg-[#0F4935] hover:bg-[#145B42] border border-[#F5ECD7]/16 text-sm font-semibold text-[#FAF4E6] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              {copiedType === 'code' ? (
                <>
                  <Check className="w-4 h-4 text-[#7BE0B4]" />
                  <span>Code copié</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-[#E8B84B]" />
                  <span>Copier le code</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void copyText(shareUrl, 'link')}
              className="flex-1 sm:flex-none h-11 px-4 rounded-xl bg-[#051B14] hover:bg-[#0B3325] border border-[#F5ECD7]/16 text-sm font-medium text-[#D3E4DC] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              {copiedType === 'link' ? (
                <>
                  <Check className="w-4 h-4 text-[#7BE0B4]" />
                  <span>Lien copié</span>
                </>
              ) : (
                <>
                  <Link2 className="w-4 h-4 text-[#C6DCD1]" />
                  <span>Copier le lien</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* Two-column body: Players & Settings + Session Stats */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Players list */}
          <section className="lg:col-span-7 rounded-2xl bg-[#07261C]/90 border border-[#F5ECD7]/15 p-5 sm:p-6 space-y-5">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-display text-xl font-bold text-[#FAF4E6]">
                Joueurs autour de la table
              </h2>
              <span className="font-mono-tabular text-sm text-[#C6DCD1]/80">
                {room.players.length} / 12
              </span>
            </div>

            <ul className="divide-y divide-[#F5ECD7]/10">
              {room.players.map((p) => {
                const isSelf = p.id === playerId;
                const playerIsHost = p.id === room.hostPlayerId;
                const stat = room.stats.find((s) => s.playerId === p.id);

                return (
                  <li
                    key={p.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-[#124D39] border border-[#F5ECD7]/20 flex items-center justify-center font-display font-bold text-[#FAF4E6] shrink-0">
                        {p.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#FAF4E6] truncate">
                            {p.name}
                          </span>
                          {isSelf && (
                            <span className="text-xs text-[#E8B84B] shrink-0">
                              (vous)
                            </span>
                          )}
                          {playerIsHost && (
                            <Crown
                              className="w-4 h-4 text-[#E8B84B] shrink-0"
                              aria-label="Hôte"
                            />
                          )}
                        </div>
                        <div className="text-xs text-[#B5CFC3]/75 flex items-center gap-2">
                          <span>{playerIsHost ? 'Hôte' : 'Joueur'}</span>
                          {stat && stat.wins > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">
                                {stat.wins}{' '}
                                {stat.wins > 1 ? 'victoires' : 'victoire'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {!p.connected && (
                      <div className="inline-flex items-center gap-1.5 text-xs text-[#F5B5B0] shrink-0">
                        <WifiOff className="w-3.5 h-3.5" />
                        <span>Hors-ligne</span>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            {/* Settings & Launch */}
            <div className="pt-4 border-t border-[#F5ECD7]/12 space-y-4">
              <div>
                <div className="flex items-baseline justify-between mb-2">
                  <span className="text-sm font-medium text-[#E6EFEA]">
                    Score cible
                  </span>
                  {!isHost && (
                    <span className="text-xs text-[#B5CFC3]/75">
                      Réglé par l’hôte
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {TARGET_SCORE_OPTIONS.map((score) => {
                    const selected = room.settings.targetScore === score;
                    return (
                      <button
                        key={score}
                        type="button"
                        disabled={!isHost}
                        onClick={() => onUpdateTargetScore(score)}
                        className={`h-11 rounded-lg font-mono-tabular text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          selected
                            ? 'bg-[#E0A12C] text-[#1A1305]'
                            : 'bg-[#051B14] border border-[#F5ECD7]/14 text-[#D3E4DC] disabled:opacity-50 hover:enabled:border-[#F5ECD7]/35'
                        }`}
                      >
                        {score}
                      </button>
                    );
                  })}
                </div>
              </div>

              {isHost ? (
                <button
                  type="button"
                  disabled={!canStart}
                  onClick={onStartGame}
                  className="w-full h-12 px-5 rounded-xl bg-[#E0A12C] hover:bg-[#EBAD3B] disabled:opacity-45 text-[#1A1305] font-semibold text-base inline-flex items-center justify-center gap-2 transition-colors shadow-lg shadow-black/25 whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    {canStart
                      ? room.gameNumber > 0
                        ? `Lancer la partie #${room.gameNumber + 1}`
                        : 'Lancer la partie'
                      : 'En attente d’au moins 2 joueurs…'}
                  </span>
                </button>
              ) : (
                <p className="text-center text-sm text-[#C6DCD1]/85 py-2.5">
                  En attente que l’hôte lance la partie…
                </p>
              )}
            </div>
          </section>

          {/* Session Stats Board */}
          <section className="lg:col-span-5 rounded-2xl bg-[#07261C]/90 border border-[#F5ECD7]/15 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#E8B84B]" />
                <h2 className="font-display text-xl font-bold text-[#FAF4E6]">
                  Statistiques de la table
                </h2>
              </div>
              {room.gameNumber > 0 && (
                <span className="font-mono-tabular text-xs text-[#C6DCD1]/75">
                  {room.gameNumber}{' '}
                  {room.gameNumber > 1 ? 'parties' : 'partie'}
                </span>
              )}
            </div>

            {!hasPlayedGames ? (
              <p className="text-sm text-[#B5CFC3]/80 leading-relaxed py-3">
                Le classement des victoires, des Flip 7 réussis et des meilleurs
                scores de manche s’affichera ici au fil des parties enchaînées.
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
                        Flip 7
                      </th>
                      <th className="py-2 pl-2 font-medium text-right">
                        Record
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F5ECD7]/10">
                    {room.stats.map((st, idx) => (
                      <tr key={st.playerId}>
                        <td className="py-2.5 pr-2 font-medium text-[#FAF4E6] max-w-[130px] truncate">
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
                          {st.flip7Count}
                        </td>
                        <td className="py-2.5 pl-2 text-right font-mono-tabular text-[#D3E4DC]">
                          {st.bestRoundScore}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
