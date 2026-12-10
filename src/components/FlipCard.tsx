import { useState } from 'react';
import { Layers, ShieldCheck, Snowflake, Sparkles } from 'lucide-react';
import type { Card } from '../shared/types';

export const CARD_BACK_IMAGE_URL =
  '/src/assets/images/card_back_art_1796911549078.jpg';

const NUMBER_ACCENT_COLORS: Record<number, string> = {
  0: 'text-[#5D6B63]',
  1: 'text-[#3E7C67]',
  2: 'text-[#2D6E8C]',
  3: 'text-[#39608A]',
  4: 'text-[#4E5A8A]',
  5: 'text-[#6A4C86]',
  6: 'text-[#8B4770]',
  7: 'text-[#A84056]',
  8: 'text-[#B54738]',
  9: 'text-[#B85F24]',
  10: 'text-[#9F731D]',
  11: 'text-[#737B23]',
  12: 'text-[#18241E]',
};

type CardSize = 'xs' | 'sm' | 'md' | 'lg';

const SIZE_CLASSES: Record<CardSize, string> = {
  xs: 'w-10 h-14 rounded-md',
  sm: 'w-12 h-[4.25rem] sm:w-14 sm:h-20 rounded-lg',
  md: 'w-16 h-[5.75rem] sm:w-[4.75rem] sm:h-[6.75rem] rounded-xl',
  lg: 'w-20 h-28 sm:w-24 sm:h-34 rounded-xl',
};

interface FlipCardProps {
  card: Card;
  size?: CardSize;
  dimmed?: boolean;
  highlight?: boolean;
  busted?: boolean;
  animate?: boolean;
}

export function FlipCard({
  card,
  size = 'md',
  dimmed = false,
  highlight = false,
  busted = false,
  animate = false,
}: FlipCardProps) {
  const baseClass = `relative select-none shrink-0 flex flex-col justify-between overflow-hidden border transition-transform duration-150 ${SIZE_CLASSES[size]} ${
    animate ? 'animate-card-enter' : ''
  } ${dimmed ? 'opacity-50 grayscale-[35%]' : ''} ${
    highlight
      ? 'ring-2 ring-[#E0A12C] ring-offset-2 ring-offset-[#0B3B2B] -translate-y-1'
      : ''
  } ${busted ? 'ring-2 ring-[#C53B32] animate-bust-shake' : ''}`;

  if (card.kind === 'number') {
    const numColor = NUMBER_ACCENT_COLORS[card.value] ?? 'text-[#18241E]';
    const centerTextSize =
      size === 'xs'
        ? 'text-lg'
        : size === 'sm'
          ? 'text-2xl sm:text-[1.65rem]'
          : size === 'md'
            ? 'text-3xl sm:text-4xl'
            : 'text-4xl sm:text-5xl';
    const cornerSize =
      size === 'xs'
        ? 'text-[9px]'
        : size === 'sm'
          ? 'text-[10px]'
          : 'text-xs';

    return (
      <div
        className={`${baseClass} flip-card-paper border-[#D7CCB5]`}
        aria-label={`Carte nombre ${card.value}`}
      >
        <div
          className={`px-1.5 pt-1 flex items-center justify-between leading-none font-mono-tabular font-bold ${cornerSize} ${numColor}`}
        >
          <span>{card.value}</span>
        </div>

        <div className="flex-1 flex items-center justify-center px-1">
          <span
            className={`font-display font-bold leading-none tracking-tight ${centerTextSize} ${numColor}`}
          >
            {card.value}
          </span>
        </div>

        <div
          className={`px-1.5 pb-1 flex items-center justify-end leading-none font-mono-tabular font-bold ${cornerSize} ${numColor} opacity-80`}
        >
          <span>{card.value}</span>
        </div>

        {busted && (
          <div className="absolute inset-0 bg-[#C53B32]/15 pointer-events-none" />
        )}
      </div>
    );
  }

  if (card.kind === 'modifier') {
    const isMult = card.modifier === 'x2';
    const displayLabel = isMult ? '×2' : card.modifier;
    const centerTextSize =
      size === 'xs'
        ? 'text-sm'
        : size === 'sm'
          ? 'text-lg sm:text-xl'
          : size === 'md'
            ? 'text-2xl sm:text-3xl'
            : 'text-3xl sm:text-4xl';

    return (
      <div
        className={`${baseClass} ${
          isMult
            ? 'bg-gradient-to-br from-[#F7D788] via-[#E5B043] to-[#C9881E] border-[#FBE5AA] text-[#241804]'
            : 'bg-gradient-to-br from-[#FBF2DC] to-[#EDD8A8] border-[#D6B46C] text-[#5C3D07]'
        } shadow-md`}
        aria-label={`Carte modificateur ${displayLabel}`}
      >
        <div className="px-1.5 pt-1 flex items-center justify-between">
          <Sparkles
            className={size === 'xs' ? 'w-2.5 h-2.5' : 'w-3 h-3'}
            aria-hidden="true"
          />
          {size !== 'xs' && (
            <span className="text-[9px] font-semibold tracking-tight opacity-80">
              Bonus
            </span>
          )}
        </div>
        <div className="flex-1 flex items-center justify-center">
          <span
            className={`font-display font-bold leading-none ${centerTextSize}`}
          >
            {displayLabel}
          </span>
        </div>
        <div className="px-1.5 pb-1 text-right text-[9px] font-mono-tabular font-semibold opacity-75">
          {isMult ? 'Nombres' : 'Pts'}
        </div>
      </div>
    );
  }

  // Action card
  const actionMeta =
    card.action === 'freeze'
      ? {
          bg: 'bg-gradient-to-br from-[#2B73A8] to-[#194B72]',
          border: 'border-[#7EC1EA]/60',
          label: 'Gel',
          sub: 'Freeze',
          Icon: Snowflake,
        }
      : card.action === 'flip_three'
        ? {
            bg: 'bg-gradient-to-br from-[#D65A38] to-[#9E351A]',
            border: 'border-[#F5A38A]/60',
            label: 'Pioche 3',
            sub: 'Flip 3',
            Icon: Layers,
          }
        : {
            bg: 'bg-gradient-to-br from-[#248F64] to-[#145D40]',
            border: 'border-[#84E0B8]/60',
            label: '2e Chance',
            sub: 'Bouclier',
            Icon: ShieldCheck,
          };

  const IconComp = actionMeta.Icon;

  return (
    <div
      className={`${baseClass} ${actionMeta.bg} ${actionMeta.border} text-[#FDF8EE] shadow-md`}
      aria-label={`Carte action ${actionMeta.label}`}
    >
      <div className="px-1.5 pt-1 flex items-center justify-between opacity-85">
        <IconComp
          className={size === 'xs' ? 'w-2.5 h-2.5' : 'w-3.5 h-3.5'}
          aria-hidden="true"
        />
      </div>
      <div className="flex-1 flex flex-col items-center justify-center px-1 text-center gap-0.5">
        <IconComp
          className={
            size === 'xs'
              ? 'w-4 h-4'
              : size === 'sm'
                ? 'w-5 h-5'
                : 'w-6 h-6 sm:w-7 sm:h-7'
          }
          aria-hidden="true"
        />
        {size !== 'xs' && (
          <span
            className={`font-display font-bold leading-tight ${
              size === 'sm' ? 'text-[10px]' : 'text-xs sm:text-sm'
            }`}
          >
            {actionMeta.label}
          </span>
        )}
      </div>
      {size !== 'xs' && size !== 'sm' && (
        <div className="px-1.5 pb-1 text-center text-[10px] opacity-80">
          {actionMeta.sub}
        </div>
      )}
    </div>
  );
}

interface CardBackProps {
  size?: CardSize;
  count?: number;
}

export function CardBack({ size = 'md', count }: CardBackProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div
      className={`relative select-none shrink-0 overflow-hidden border-2 border-[#FAF4E6] bg-[#0D4A35] shadow-lg ${SIZE_CLASSES[size]}`}
      aria-label={count !== undefined ? `Pioche : ${count} cartes` : 'Dos de carte'}
    >
      {!imgError ? (
        <img
          src={CARD_BACK_IMAGE_URL}
          alt="Dos de carte Flip 7"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover scale-[1.34]"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-[#0D4A35] p-1.5">
          <div className="w-full h-full border border-[#E0A12C]/70 rounded flex items-center justify-center">
            <span className="font-display font-bold text-[#E0A12C] text-lg">
              7
            </span>
          </div>
        </div>
      )}
      {count !== undefined && (
        <div className="absolute inset-x-0 bottom-0 bg-[#061D15]/85 py-0.5 text-center font-mono-tabular text-[11px] font-semibold text-[#FAF4E6]">
          {count}
        </div>
      )}
    </div>
  );
}
