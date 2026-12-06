// D'où viennent les points d'un joueur : ce qui est prouvé (et compte au classement), ce qui se valide
// sur l'honneur (dont les défis du jour), et les bonus (Ma liste, secrets…). Le rang, lui, compte tout.
import { proven } from "./board";
import type { Achievement, State } from "./types";

export interface PointsBreakdown {
  /** Tous les points : c'est ce qui fait le rang. */
  total: number;
  /** Les points prouvés : ce sont ceux du classement (les mêmes que boardPoints). */
  proven: number;
  /** Dont les lieux : villes, pays, lieux mythiques, incontournables et lieux partenaires, validés sur place. */
  places: number;
  /** Dont les défis du téléphone (lever du soleil, altitude, vitesse…). */
  phone: number;
  /** Dont le reste des prouvés : jalons, grands accomplissements, saisons, secrets, paliers YouTube. */
  more: number;
  /** Les hauts faits validés sur l'honneur (sauf les paliers YouTube que la chaîne prouve). */
  honor: number;
  /** Dont les défis du jour relevés en photo. */
  daily: { n: number; pts: number };
  /** Ni prouvé ni sur l'honneur : Ma liste, les secrets qui comptent tout, la couronne de saison… */
  other: number;
}

const PLACE = /^(ville|pays|site|spot|lieu):/;

export function pointsBreakdown(L: Achievement[], S: State, ytSubs = 0): PointsBreakdown {
  const byId: Record<string, Achievement> = {};
  L.forEach((a) => (byId[a.id] = a));
  const b: PointsBreakdown = { total: 0, proven: 0, places: 0, phone: 0, more: 0, honor: 0, daily: { n: 0, pts: 0 }, other: 0 };
  L.forEach((a) => {
    if (!S.unlocked[a.id]) return;
    b.total += a.pts;
    if (proven(a, byId, ytSubs)) {
      b.proven += a.pts;
      if (PLACE.test(a.id)) b.places += a.pts;
      else if (a.id.startsWith("tel:")) b.phone += a.pts;
      else b.more += a.pts;
    } else if (a.honor) b.honor += a.pts;
    else b.other += a.pts;
  });
  // Les défis du jour relevés, s'ils sont toujours débloqués (un même haut fait ne compte qu'une fois)
  const seen = new Set<string>();
  Object.values(S.daily || {}).forEach((d) => {
    const a = d && byId[d.id];
    if (!a || seen.has(a.id) || !S.unlocked[a.id] || !a.honor || proven(a, byId, ytSubs)) return;
    seen.add(a.id);
    b.daily.n++;
    b.daily.pts += a.pts;
  });
  return b;
}
