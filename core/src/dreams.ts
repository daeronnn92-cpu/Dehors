// Le premier lancement : « Qu'est-ce que tu rêves de faire ? ». Chaque rêve proposé est un haut fait qui existe
// déjà (mêmes identifiants, mêmes points) : choisi, il va dans Ma liste de rêves, à cocher le jour où c'est fait.
// Des envies variées (sport, voyage, nature, culture, courage, projets), pour que chacun s'y retrouve.
// Plus bas : ce que dit le moment « Rêve réalisé », quand on coche un rêve écrit avec ses mots. Règles propres à l'app.
import type { Achievement, Unlock } from "./types";
import { dayKey } from "./util";

/** Un rêve proposé : le haut fait, et ce qu'en dit la pastille (court, pour en mettre deux ou trois par ligne). */
export interface Dream { id: string; label: string; emoji: string }

export const DREAMS: Dream[] = [
  { id: "honneur:nature:aurore", label: "Aurore boréale", emoji: "🌌" },
  { id: "honneur:social:solo", label: "Voyager seul", emoji: "🎒" },
  { id: "honneur:sport:marathon", label: "Un marathon", emoji: "🏃" },
  { id: "honneur:culture:langue", label: "Une autre langue", emoji: "🗣️" },
  { id: "ville:New York", label: "New York", emoji: "🗽" },
  { id: "honneur:sport:saut", label: "Parachute", emoji: "🪂" },
  { id: "honneur:culture:instrument", label: "Un instrument", emoji: "🎸" },
  { id: "honneur:defis:roadtrip", label: "Road trip", emoji: "🚗" },
  { id: "site:gizeh", label: "Les pyramides", emoji: "🏜️" },
  { id: "honneur:carriere:entreprise", label: "Mon entreprise", emoji: "🚀" },
  { id: "honneur:nature:baleine", label: "Une baleine", emoji: "🐋" },
  { id: "honneur:carriere:conference", label: "Parler en public", emoji: "🎤" },
  { id: "site:machupicchu", label: "Machu Picchu", emoji: "⛰️" },
  { id: "honneur:nature:safari", label: "Un safari", emoji: "🦁" },
  { id: "honneur:mental:peur", label: "Vaincre une peur", emoji: "💪" },
];

/** « 1er », « 2e », « 10e » : « C'est ton 3e rêve réalisé. » */
export const ordinal = (n: number) => (n === 1 ? "1er" : n + "e");

/**
 * Depuis quand le rêve attendait dans la liste : « Tu l'avais noté il y a 12 jours. Aujourd'hui, c'est fait. »
 * Compté en jours du calendrier (heure du téléphone). null si on ne sait pas quand il a été noté.
 */
export function dreamSince(at: number, doneAt: number): string | null {
  if (!Number.isFinite(at) || !Number.isFinite(doneAt) || at <= 0 || at > doneAt) return null;
  const [a, b] = [dayKey(at), dayKey(doneAt)].map((k) => k.split("-").map(Number));
  const days = Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 864e5);
  if (days <= 0) return "Noté et réalisé le même jour.";
  let ago: string;
  if (days === 1) ago = "hier";
  else if (days < 14) ago = "il y a " + days + " jours";
  else if (days < 60) ago = "il y a " + Math.floor(days / 7) + " semaines";
  else {
    const months = Math.max(1, (b[0] - a[0]) * 12 + (b[1] - a[1]) - (b[2] < a[2] ? 1 : 0));
    ago = months < 12 ? "il y a " + months + " mois" : months < 24 ? "il y a 1 an" : "il y a " + Math.floor(months / 12) + " ans";
  }
  return "Tu l'avais noté " + ago + ". Aujourd'hui, c'est fait.";
}

/** Les hauts faits qui comptent les choses réalisées de la liste (« Coché ! », « Cent choses », dans catalog.ts). */
const DREAM_GOALS: [number, string][] = [[10, "liste:d10"], [100, "liste:d100"]];

/** Le prochain de ces hauts faits pas encore gagné, et combien de rêves il manque. null : rien à viser. */
export function dreamGoal(done: number, byId: Record<string, Achievement>, unlocked: Record<string, Unlock>): { id: string; title: string; left: number } | null {
  for (const [n, id] of DREAM_GOALS) {
    if (!byId[id] || unlocked[id]) continue;
    if (done < n) return { id, title: byId[id].title, left: n - done };
  }
  return null;
}
