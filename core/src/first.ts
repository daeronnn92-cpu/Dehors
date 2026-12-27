// Le tout premier haut fait. Avant lui, l'accueil ne montre qu'une chose à faire ; quand il arrive, on le fête en grand.
// Règle propre à l'app.
import type { Achievement, GameEvent, State } from "./types";

/** Gagné sans rien vivre : l'e-mail relié au compte, les lignes notées dans la liste. Ce n'est pas un premier haut fait. */
const lived = (id: string) => id !== "coffre" && !id.startsWith("liste:");

/** Un nouveau joueur : aucune position validée, aucun haut fait vécu. */
export const isNew = (S: State): boolean => !S.checkins.length && !Object.keys(S.unlocked).some(lived);

/** Les tout premiers hauts faits, gagnés à l'instant : à fêter ensemble, au lieu d'une annonce chacun. Vide si ce n'est pas
 *  la première fois. */
export function firstWins(S: State, events: GameEvent[]): Achievement[] {
  const won = events.filter((e) => e.type === "unlock").map((e) => e.a), ids = new Set(won.map((a) => a.id));
  return won.some((a) => lived(a.id)) && !Object.keys(S.unlocked).some((id) => lived(id) && !ids.has(id)) ? won : [];
}
