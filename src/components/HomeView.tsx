import { FormEvent, useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Plus, Users } from 'lucide-react';
import {
  TARGET_SCORE_OPTIONS,
  TargetScoreOption,
} from '../shared/types';
import { loadSavedPlayerName } from '../hooks/useFlip7Socket';
import { FlipCard } from './FlipCard';

interface HomeViewProps {
  initialJoinCode: string;
  errorMessage: string | null;
  infoNotice: string | null;
  isConnecting: boolean;
  onCreateTable: (name: string, targetScore: TargetScoreOption) => void;
  onJoinTable: (code: string, name: string) => void;
  onOpenRules: () => void;
  onDismissError: () => void;
  onDismissNotice: () => void;
}

const PREVIEW_CARDS = [
  { id: 'prev-1', kind: 'number' as const, value: 7 },
  { id: 'prev-2', kind: 'number' as const, value: 12 },
  { id: 'prev-3', kind: 'modifier' as const, modifier: 'x2' as const },
  { id: 'prev-4', kind: 'action' as const, action: 'freeze' as const },
  { id: 'prev-5', kind: 'action' as const, action: 'second_chance' as const },
];

export function HomeView({
  initialJoinCode,
  errorMessage,
  infoNotice,
  isConnecting,
  onCreateTable,
  onJoinTable,
  onOpenRules,
  onDismissError,
  onDismissNotice,
}: HomeViewProps) {
  const [playerName, setPlayerName] = useState<string>(() =>
    loadSavedPlayerName()
  );
  const [mode, setMode] = useState<'join' | 'create'>(
    initialJoinCode ? 'join' : 'create'
  );
  const [joinCode, setJoinCode] = useState<string>(initialJoinCode);
  const [targetScore, setTargetScore] = useState<TargetScoreOption>(200);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (initialJoinCode) {
      setJoinCode(initialJoinCode);
      setMode('join');
    }
  }, [initialJoinCode]);

  const activeError = localError || errorMessage;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onDismissError();

    const trimmed = playerName.trim();
    if (trimmed.length < 2) {
      setLocalError('Indiquez un pseudo d’au moins 2 caractères.');
      return;
    }

    if (mode === 'create') {
      onCreateTable(trimmed, targetScore);
    } else {
      const digits = joinCode.replace(/\D/g, '');
      if (digits.length !== 6) {
        setLocalError('Saisissez un code de table à 6 chiffres.');
        return;
      }
      onJoinTable(digits, trimmed);
    }
  };

  return (
    <div className="min-h-full flex flex-col">
      {/* Clean 3-zone top bar */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-6">
        <span className="font-display text-2xl font-bold tracking-tight text-[#FAF4E6] whitespace-nowrap shrink-0">
          Flip 7
        </span>

        <div className="hidden sm:flex items-center gap-2 text-xs text-[#C6DCD1]/75">
          <span>2 à 12 joueurs</span>
          <span aria-hidden="true">·</span>
          <span>94 cartes officielles</span>
          <span aria-hidden="true">·</span>
          <span>PC & Mobile</span>
        </div>

        <button
          type="button"
          onClick={onOpenRules}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium text-[#FAF4E6] hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
        >
          <BookOpen className="w-4 h-4 text-[#E8B84B]" />
          <span>Règles</span>
        </button>
      </header>

      {/* Main split content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left column: Hero & tactile card fan */}
          <div className="lg:col-span-6 space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-medium text-[#E8B84B] tracking-wide">
                Table privée entre amis · Gratuit et sans inscription
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-bold text-[#FAF4E6] leading-[1.08] [text-wrap:balance]">
                Tentez votre chance. Évitez le doublon.
              </h1>
              <p className="text-base text-[#D3E4DC]/85 max-w-lg leading-relaxed">
                Ouvrez une table avec un code à 6 chiffres, invitez vos amis sur
                téléphone ou ordinateur et enchaînez les parties en gardant le
                palmarès de la soirée.
              </p>
            </div>

            {/* Tactile fanned cards showcase */}
            <div className="pt-2 pb-1 flex items-end justify-start">
              <div className="flex items-end -space-x-3 sm:-space-x-2">
                {PREVIEW_CARDS.map((card, i) => {
                  const rotations = [
                    '-rotate-6 translate-y-2',
                    '-rotate-3 translate-y-0.5',
                    'rotate-0 -translate-y-1 z-10',
                    'rotate-3 translate-y-0.5',
                    'rotate-6 translate-y-2',
                  ];
                  return (
                    <div
                      key={card.id}
                      className={`transform transition-transform duration-200 hover:-translate-y-2 ${rotations[i]}`}
                    >
                      <FlipCard card={card} size="md" />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#C6DCD1]/75">
              <span>Reconnexion automatique 4G / Wi-Fi</span>
              <span aria-hidden="true">·</span>
              <span>Vote d’inactivité intégré</span>
              <span aria-hidden="true">·</span>
              <span>Suivi des victoires</span>
            </div>
          </div>

          {/* Right column: Create / Join card */}
          <div className="lg:col-span-6">
            <div className="w-full max-w-md lg:ml-auto rounded-2xl bg-[#07261C]/90 border border-[#F5ECD7]/15 shadow-2xl p-6 sm:p-7">
              {/* Segmented mode switch */}
              <div
                className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#051B14] border border-[#F5ECD7]/10 mb-6"
                role="tablist"
                aria-label="Choisir une action"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'create'}
                  onClick={() => {
                    setMode('create');
                    setLocalError(null);
                  }}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    mode === 'create'
                      ? 'bg-[#0F4935] text-[#FAF4E6] shadow-xs'
                      : 'text-[#B5CFC3] hover:text-[#FAF4E6]'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  <span>Créer une table</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'join'}
                  onClick={() => {
                    setMode('join');
                    setLocalError(null);
                  }}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    mode === 'join'
                      ? 'bg-[#0F4935] text-[#FAF4E6] shadow-xs'
                      : 'text-[#B5CFC3] hover:text-[#FAF4E6]'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Rejoindre</span>
                </button>
              </div>

              {infoNotice && (
                <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-[#104734] border border-[#6CC59F]/30 text-sm text-[#DDF5EA] flex items-center justify-between gap-2">
                  <span>{infoNotice}</span>
                  <button
                    type="button"
                    onClick={onDismissNotice}
                    className="text-xs underline shrink-0"
                  >
                    OK
                  </button>
                </div>
              )}

              {activeError && (
                <div
                  role="alert"
                  className="mb-4 px-3.5 py-2.5 rounded-xl bg-[#541D19]/90 border border-[#E06C65]/40 text-sm text-[#FFE5E3]"
                >
                  {activeError}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label
                    htmlFor="player-name-input"
                    className="block text-sm font-medium text-[#E6EFEA] mb-1.5"
                  >
                    Votre pseudo
                  </label>
                  <input
                    id="player-name-input"
                    type="text"
                    value={playerName}
                    onChange={(e) => {
                      setPlayerName(e.target.value);
                      setLocalError(null);
                    }}
                    placeholder="Ex. Camille, Alex…"
                    maxLength={20}
                    autoComplete="nickname"
                    className="w-full h-12 px-4 rounded-xl bg-[#051B14] border border-[#F5ECD7]/18 text-[#FAF4E6] placeholder:text-[#8FB0A2]/60 text-base focus:outline-none focus:border-[#E0A12C] focus:ring-2 focus:ring-[#E0A12C]/25 transition-colors"
                  />
                </div>

                {mode === 'join' ? (
                  <div>
                    <label
                      htmlFor="room-code-input"
                      className="block text-sm font-medium text-[#E6EFEA] mb-1.5"
                    >
                      Code de la table (6 chiffres)
                    </label>
                    <input
                      id="room-code-input"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={joinCode}
                      onChange={(e) => {
                        const digits = e.target.value
                          .replace(/\D/g, '')
                          .slice(0, 6);
                        setJoinCode(digits);
                        setLocalError(null);
                      }}
                      placeholder="000000"
                      maxLength={6}
                      className="w-full h-14 px-4 rounded-xl bg-[#051B14] border border-[#F5ECD7]/18 text-[#FAF4E6] placeholder:text-[#8FB0A2]/40 font-mono-tabular text-2xl tracking-[0.35em] text-center focus:outline-none focus:border-[#E0A12C] focus:ring-2 focus:ring-[#E0A12C]/25 transition-colors"
                    />
                  </div>
                ) : (
                  <div>
                    <div className="flex items-baseline justify-between mb-2">
                      <span className="text-sm font-medium text-[#E6EFEA]">
                        Score cible pour gagner
                      </span>
                      <span className="text-xs text-[#C6DCD1]/70">
                        Modifiable dans le lobby
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {TARGET_SCORE_OPTIONS.map((score) => (
                        <button
                          key={score}
                          type="button"
                          onClick={() => setTargetScore(score)}
                          className={`h-11 rounded-lg font-mono-tabular text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            targetScore === score
                              ? 'bg-[#E0A12C] text-[#1A1305]'
                              : 'bg-[#051B14] border border-[#F5ECD7]/14 text-[#D3E4DC] hover:border-[#F5ECD7]/35'
                          }`}
                        >
                          {score}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isConnecting}
                  className="w-full h-12 px-5 rounded-xl bg-[#E0A12C] hover:bg-[#EBAD3B] active:scale-[0.99] disabled:opacity-60 text-[#1A1305] font-semibold text-base flex items-center justify-center gap-2 transition-all shadow-lg shadow-black/25 whitespace-nowrap"
                >
                  <span>
                    {isConnecting
                      ? 'Connexion au serveur…'
                      : mode === 'create'
                        ? 'Ouvrir une table privée'
                        : 'Rejoindre la table'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
