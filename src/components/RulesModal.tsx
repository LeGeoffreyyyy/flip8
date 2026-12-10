import { X } from 'lucide-react';

interface RulesModalProps {
  open: boolean;
  targetScore?: number;
  onClose: () => void;
}

export function RulesModal({
  open,
  targetScore = 200,
  onClose,
}: RulesModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[86vh] overflow-y-auto rounded-2xl bg-[#092C21] border border-[#F5ECD7]/15 text-[#F6F0E4] shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#F5ECD7]/12">
          <div>
            <h2
              id="rules-modal-title"
              className="font-display text-2xl font-bold text-[#FAF4E6]"
            >
              Règles officielles de Flip 7
            </h2>
            <p className="text-sm text-[#CBE0D6]/80 mt-1">
              Premier joueur à atteindre {targetScore} points en fin de manche.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#CBE0D6] hover:text-white hover:bg-white/10 transition-colors shrink-0"
            aria-label="Fermer les règles"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-5 pt-5 text-sm leading-relaxed text-[#E6EFEA]">
          <section>
            <h3 className="font-display text-base font-semibold text-[#E8B84B] mb-1.5">
              1. Le paquet de 94 cartes
            </h3>
            <p className="text-[#D4E5DD]">
              Plus un nombre est élevé, plus il est présent dans la pioche :
              douze <strong className="text-white">12</strong>, onze{' '}
              <strong className="text-white">11</strong>, dix{' '}
              <strong className="text-white">10</strong>… jusqu’à un seul{' '}
              <strong className="text-white">1</strong> et un seul{' '}
              <strong className="text-white">0</strong> (79 cartes Nombres), plus
              6 Modificateurs (+2, +4, +6, +8, +10, ×2) et 9 Cartes d’Action.
            </p>
          </section>

          <section>
            <h3 className="font-display text-base font-semibold text-[#E8B84B] mb-1.5">
              2. Piocher ou S’arrêter
            </h3>
            <p className="text-[#D4E5DD]">
              Après la donne initiale (1 carte visible chacun), choisissez à
              votre tour de <strong className="text-white">Piocher</strong> une
              nouvelle carte ou de <strong className="text-white">S’arrêter</strong>{' '}
              pour sécuriser vos points de la manche. Si vous tirez un nombre
              que vous possédez déjà, c’est le{' '}
              <strong className="text-[#F07A72]">Bust</strong> : vous êtes
              éliminé de la manche avec 0 point.
            </p>
          </section>

          <section>
            <h3 className="font-display text-base font-semibold text-[#E8B84B] mb-1.5">
              3. Le bonus Flip 7 (+15 points)
            </h3>
            <p className="text-[#D4E5DD]">
              Réunissez <strong className="text-white">7 cartes Nombres distinctes</strong>{' '}
              (le 0 compte) pour déclencher immédiatement la fin de la manche et
              empocher <strong className="text-[#E8B84B]">+15 points bonus</strong>.
              Les autres joueurs non éliminés comptent leurs cartes en cours.
            </p>
          </section>

          <section>
            <h3 className="font-display text-base font-semibold text-[#E8B84B] mb-1.5">
              4. Cartes d’Action & Modificateurs
            </h3>
            <ul className="space-y-1.5 text-[#D4E5DD]">
              <li>
                <strong className="text-[#7CC4F2]">Gel (Freeze)</strong> — Force
                un joueur actif (vous ou un adversaire) à s’arrêter immédiatement
                avec ses points actuels.
              </li>
              <li>
                <strong className="text-[#F49A7E]">Pioche 3 (Flip Three)</strong>{' '}
                — Oblige la cible choisie à révéler 3 cartes d’affilée (s’arrête
                en cas de Bust ou de Flip 7).
              </li>
              <li>
                <strong className="text-[#7BE0B4]">Seconde Chance</strong> —
                Annule votre prochain doublon. Limite d’une par joueur : une
                seconde doit être offerte à un autre joueur actif.
              </li>
              <li>
                <strong className="text-[#E8B84B]">Modificateurs</strong> — Le{' '}
                <strong className="text-white">×2</strong> double uniquement la
                somme de vos cartes Nombres ; les bonus (+2 à +10) et le +15 du
                Flip 7 s’ajoutent ensuite.
              </li>
            </ul>
          </section>

          <section>
            <h3 className="font-display text-base font-semibold text-[#E8B84B] mb-1.5">
              5. Vote d’inactivité & reconnexion
            </h3>
            <p className="text-[#D4E5DD]">
              Si un joueur ne répond plus pendant son tour (après 15 secondes ou
              s’il est déconnecté), la majorité des autres joueurs connectés peut
              voter pour l’éliminer de la manche en cours (0 point) afin de
              poursuivre sans attendre. En cas de coupure réseau, il retrouvera
              sa place automatiquement dès son retour.
            </p>
          </section>
        </div>

        <div className="pt-5 mt-5 border-t border-[#F5ECD7]/12 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-[#E0A12C] hover:bg-[#EBAD3B] text-[#1A1305] font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
          >
            Compris
          </button>
        </div>
      </div>
    </div>
  );
}
