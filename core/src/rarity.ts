// Ce que raconte un haut fait gagné : quand tu l'as eu, comment il a été validé, et combien de joueurs l'ont
// (« 12 % des joueurs l'ont », d'après la fonction ach_rarity du serveur). Règle propre à l'app.
import { proven } from "./board";
import type { Achievement, State } from "./types";
import { dayKey } from "./util";

/** Il faut au moins ce nombre de joueurs pour qu'une étiquette (« Rare »…) veuille dire quelque chose. */
export const RARITY_MIN_PLAYERS = 20;

export interface Rarity {
  /** Joueurs qui l'ont (toi compris si tu l'as, même si le serveur ne le sait pas encore). */
  n: number;
  /** Joueurs qui ont au moins un haut fait. */
  total: number;
  /** Leur part, de 0 à 100. */
  pct: number;
  /** « Rarissime », « Très rare » ou « Rare » ; rien pour un haut fait courant, ou quand il y a trop peu de joueurs. */
  tag: string | null;
  /** La phrase à afficher : « 12 % des joueurs l'ont. » */
  line: string;
  /** « 3 joueurs sur 25 », tant qu'il y a moins de 100 joueurs (un pourcentage dit peu sur si peu de monde). */
  detail: string;
}

/** « 12 % », « moins de 1 % » (avec une espace insécable avant le signe). */
export const pctText = (p: number) => (p > 0 && p < 1 ? "moins de 1 %" : Math.round(p) + " %");

/** La rareté d'un haut fait : n joueurs l'ont sur total ; have : tu l'as. */
export function rarity(n0: number, total0: number, have: boolean): Rarity {
  const n = Math.max(have ? 1 : 0, Math.floor(n0) || 0);
  const total = Math.max(n, Math.floor(total0) || 0);
  const pct = total ? (n / total) * 100 : 0;
  const tag = n && total >= RARITY_MIN_PLAYERS ? (pct <= 2 ? "Rarissime" : pct <= 10 ? "Très rare" : pct <= 25 ? "Rare" : null) : null;
  let line: string, detail = "";
  if (!n) line = "Personne ne l'a encore : à toi d'ouvrir la voie !";
  else if (have && n === 1) line = "Personne d'autre ne l'a encore.";
  else if (n === total) line = "Tous les joueurs l'ont.";
  else {
    // Jamais « 100 % » tant que quelqu'un ne l'a pas
    const p = pctText(Math.min(pct, 99));
    line = p.charAt(0).toUpperCase() + p.slice(1) + " des joueurs l'ont.";
    if (total < 100) detail = n + (n > 1 ? " joueurs" : " joueur") + " sur " + total;
  }
  return { n, total, pct, tag, line, detail };
}

/** Comment un haut fait gagné a été validé : une icône et une phrase courte. */
export function howWon(a: Achievement, S: State, byId: Record<string, Achievement>, ytSubs = 0): { icon: string; text: string } {
  const p = a.id.includes(":") ? a.id.slice(0, a.id.indexOf(":")) : "";
  if (S.daily && Object.values(S.daily).some((d) => d && d.id === a.id)) return { icon: "camera", text: "Défi du jour, relevé en photo" };
  if (p === "ville" || p === "pays" || p === "site" || p === "spot") return { icon: "pin", text: "Validé sur place, par GPS" };
  if (p === "lieu") return { icon: "pin", text: "Validé sur place, avec le code du lieu" };
  if (p === "tel") return { icon: "phone", text: "Détecté par ton téléphone" };
  if (a.honor) return proven(a, byId, ytSubs) ? { icon: "play", text: "Vérifié sur ta chaîne YouTube" } : { icon: "hand", text: "Validé sur l'honneur" };
  if (p === "liste") return { icon: "star", text: "Grâce à ta liste de rêves" };
  if (a.crit) return { icon: "flag", text: "Toutes les étapes sont faites" };
  if (a.season) return { icon: "calendar", text: "Défi de saison" };
  if (a.hidden) return { icon: "spark", text: "Secret découvert" };
  if (p === "long") return { icon: "flame", text: "Gagné grâce à ta régularité" };
  return { icon: "map", text: "Gagné grâce à tes sorties" };
}

const DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** « Aujourd'hui à 14 h 32 », « Hier à 9 h 05 », « Le samedi 5 décembre à 14 h 32 » (l'année si ce n'est pas celle-ci). */
export function wonWhen(at: number, now: number): string {
  const d = new Date(at), n = new Date(now);
  const hm = d.getHours() + " h " + String(d.getMinutes()).padStart(2, "0");
  if (dayKey(at) === dayKey(now)) return "Aujourd'hui à " + hm;
  if (dayKey(at) === dayKey(new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1, 12).getTime())) return "Hier à " + hm;
  return "Le " + DAYS[d.getDay()] + " " + (d.getDate() === 1 ? "1er" : d.getDate()) + " " + MONTHS[d.getMonth()]
    + (d.getFullYear() !== n.getFullYear() ? " " + d.getFullYear() : "") + " à " + hm;
}
