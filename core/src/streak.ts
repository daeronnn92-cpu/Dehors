// La série de jours dehors : les jours de suite avec une position validée (S.days), et le rappel du soir.
// Les hauts faits de série (7, 30, 100 et 365 jours) comptent la plus longue série (facts.streak) ;
// ici, c'est la série en cours, celle qu'on peut perdre ce soir.
import type { State } from "./types";
import { dayKey } from "./util";

/** Midi du jour de t, décalé de n jours (midi évite les pièges du changement d'heure). */
function noon(t: number, n = 0): number {
  const d = new Date(t);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return d.getTime();
}

export interface Streak {
  /** Jours de suite jusqu'à aujourd'hui, ou jusqu'à hier si tu n'as pas encore validé ta position aujourd'hui. */
  n: number;
  /** Aujourd'hui compte déjà. */
  today: boolean;
}

export function streakNow(S: State, now: number): Streak {
  const days = new Set(S.days || []);
  const today = days.has(dayKey(now));
  let n = 0;
  for (let i = today ? 0 : -1; days.has(dayKey(noon(now, i))); i--) n++;
  return { n, today };
}

/** Les hauts faits de série, du plus proche au plus lointain. */
export const STREAK_GOALS: [number, string][] = [[7, "serie7"], [30, "long:serie30"], [100, "long:serie100"], [365, "long:serie365"]];

/** Le prochain palier de série à atteindre (null au-delà de 365 jours). */
export function streakGoal(n: number): { n: number; id: string } | null {
  const g = STREAK_GOALS.find(([k]) => k > n);
  return g ? { n: g[0], id: g[1] } : null;
}

/** L'heure du rappel du soir. */
export const REMIND_HOUR = 19;

export interface Reminder { at: number; n: number; title: string; body: string }

/**
 * Le prochain rappel de série : à 19 h, le jour où elle risque de s'arrêter.
 * Demain soir si aujourd'hui compte déjà ; ce soir si tu n'es pas encore sorti et qu'il n'est pas encore 19 h.
 * null s'il n'y a pas de série à garder.
 */
export function streakReminder(S: State, now: number, hour = REMIND_HOUR): Reminder | null {
  const { n, today } = streakNow(S, now);
  if (!n) return null;
  const d = new Date(noon(now, today ? 1 : 0));
  d.setHours(hour, 0, 0, 0);
  const at = d.getTime();
  if (at <= now) return null;
  return n === 1
    ? { at, n, title: "Lance ta série 🔥", body: "Valide ta position aujourd'hui : deux jours de suite, et ta série commence." }
    : { at, n, title: "Ta série de " + n + " jours 🔥", body: "Une petite sortie ce soir, et ça fait " + (n + 1) + "." };
}
