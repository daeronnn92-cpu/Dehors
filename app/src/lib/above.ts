// Ce qui s'ouvre par-dessus l'app : les feuilles (Ton compte, signaler un lieu…) et les cartes qui montent du bas. L'iPhone
// range tout ça dans l'ordre d'arrivée : une annonce déjà affichée se retrouverait derrière. On la repose donc devant.
import { store } from "./store";

const open = { sheet: 0, card: 0 };

/** Change dès que quelque chose vient de s'ouvrir : l'annonce du moment repasse devant (components/toasts.tsx). */
export const lifted = store(0);

/** À appeler quand une feuille ou une carte s'ouvre. Rend de quoi dire qu'elle se ferme. */
export function cover(kind: "sheet" | "card"): () => void {
  open[kind]++;
  const t = setTimeout(() => lifted.set(lifted.get() + 1), 120); // le temps que l'iPhone l'ait posée
  return () => { clearTimeout(t); open[kind]--; };
}

/** Combien il y en a d'ouvertes, en ce moment. */
export const covered = () => ({ sheets: open.sheet, cards: open.card });
