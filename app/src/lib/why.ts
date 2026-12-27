// L'explication montrée juste avant une fenêtre d'autorisation de l'iPhone (components/why.tsx la dessine).
import { store } from "./store";

/** here : la position, pour « Je suis là » et la carte. always : la position « Toujours », pour la validation automatique. */
export type WhyKind = "here" | "always";
const open = store<{ kind: WhyKind; next: () => void } | null>(null);

/** Montre l'explication et attend « Continuer ». La fenêtre de l'iPhone doit suivre aussitôt : c'est la règle d'Apple. */
export const explain = (kind: WhyKind): Promise<void> =>
  new Promise((r) => { open.get()?.next(); open.set({ kind, next: () => { open.set(null); r(); } }); });

export const useWhy = () => open.useValue();
