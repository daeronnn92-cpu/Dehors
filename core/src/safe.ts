// Ce que l'app ne propose pas : des mineurs joueront, et un jeu qui fait sortir ne met personne en danger (décision de
// l'utilisateur, 28/12/2026). Les données viennent de la PWA, qui n'a pas changé : ici, les défis retirés de l'app. Ceux
// qu'on peut rendre sûrs sont réécrits dans words.ts (surveillé, encadré, à plusieurs, sans alcool, sans inconnu).
// Un haut fait déjà gagné le reste, avec ses points.
import type { ListPack } from "./data";
import type { Achievement, State } from "./types";
import { wordKey } from "./words";

/** Les défis retirés. Une saison s'écrit sans son année, comme dans words.ts. */
export const GONE = new Set([
  "honneur:defis:autostop", // monter dans la voiture de quelqu'un qu'on ne connaît pas
  "honneur:defis:nuit", // une nuit entière dehors
  "honneur:sport:froid", // une eau à moins de 15 °C
  "saison:bain", // se baigner dehors en hiver
  "honneur:social:rencontre", // rencontrer quelqu'un connu par une app
  // Dépenser n'est pas un exploit : un ado ne peut pas, et la fierté ne s'achète pas (validé le 29/12/2026)
  "honneur:argent:dep1k", "honneur:argent:dep5k", "honneur:argent:dep10k", "honneur:argent:dep40k", "honneur:argent:dep100k", "honneur:argent:dep1m",
  "honneur:luxe:montre",
  "honneur:luxe:jet", // le jet privé : très polluant
]);

/** Le catalogue sans les défis retirés, sauf ceux que le joueur a déjà gagnés. */
export const keepSafe = (L: Achievement[], S: State): Achievement[] => L.filter((a) => !GONE.has(wordKey(a.id)) || !!S.unlocked[a.id]);

/** Dans « 100 choses à faire dans sa vie », ce qui prend la place des défis retirés : toujours cent idées. */
export const INSTEAD: Record<string, string> = { "honneur:defis:autostop": "honneur:defis:roadtrip", "honneur:defis:nuit": "honneur:nature:lagon" };
export const packIds = (p: ListPack): string[] => p.ids.map((id) => INSTEAD[id] || id);
