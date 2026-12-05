// Contre la triche : le classement ne compte que les hauts faits prouvés, et on valide au plus 3 hauts faits
// sur l'honneur par jour. Mêmes règles que proven(), boardPts() et honorToday() dans la PWA.
import { SEASON_AUTO, SEASON_HONOR, SEASON_PLUS, SEASON_PLUS_HONOR, YT_SUBS } from "./data";
import type { Achievement, State } from "./types";
import { dayKey } from "./util";

/** Validations sur l'honneur par jour, au plus. */
export const HONOR_PER_DAY = 3;

/** Les défis de saison qui ne prouvent rien : sur l'honneur, ceux qui comptent tous les hauts faits, et la couronne. */
const SEASON_SELF = new Set(
  [...Object.values(SEASON_HONOR).flat(), ...Object.values(SEASON_PLUS_HONOR).flat(), ...SEASON_AUTO.filter((x) => x[5] === "tout"), ...SEASON_PLUS.filter((x) => x[5] === "tout")]
    .map((x) => x[0]).concat("couronne")
);
/** Les secrets qui comptent tous les hauts faits, ceux sur l'honneur compris. */
const COUNTS_ALL = new Set(["collection25", "rafale", "mille", "dixmille", "cent"]);

/** Les abonnés YouTube qu'il faut pour ce haut fait (« honneur:createurs:ytor » → 1 000 000), ou 0. */
export function ytNeed(id: string): number {
  return id.startsWith("honneur:createurs:") ? YT_SUBS[id.slice(18)] || 0 : 0;
}

/**
 * Le haut fait est-il prouvé ? Oui pour le GPS, les capteurs du téléphone, les lieux partenaires et ce qui en découle,
 * et pour les paliers YouTube atteints par la chaîne reliée (ytSubs : abonnés vérifiés par le serveur).
 * Non pour ce qui se valide sur l'honneur, Ma liste, et les secrets qui comptent tous les hauts faits.
 */
export function proven(a: Achievement, byId: Record<string, Achievement>, ytSubs = 0): boolean {
  const id = a.id;
  if (id.startsWith("honneur:")) { const n = ytNeed(id); return n > 0 && ytSubs >= n; }
  if (id.startsWith("liste:") || COUNTS_ALL.has(id)) return false;
  if (id.startsWith("saison:")) return !SEASON_SELF.has(id.split(":")[2]);
  if (id.startsWith("meta:")) return (a.crit || []).every((c) => !!byId[c] && proven(byId[c], byId, ytSubs));
  return true;
}

/** Les points du classement : seulement les hauts faits prouvés. Le rang, lui, compte tous les points. */
export function boardPoints(L: Achievement[], S: State, ytSubs = 0): number {
  const byId: Record<string, Achievement> = {};
  L.forEach((a) => (byId[a.id] = a));
  let p = 0;
  L.forEach((a) => { if (S.unlocked[a.id] && proven(a, byId, ytSubs)) p += a.pts; });
  return p;
}

/** Les hauts faits validés sur l'honneur aujourd'hui (ceux que la chaîne YouTube prouve ne comptent pas). */
export function honorToday(L: Achievement[], S: State, now: number, ytSubs = 0): number {
  const k = dayKey(now);
  return L.filter((a) => {
    const u = a.honor && S.unlocked[a.id], n = ytNeed(a.id);
    return !!u && dayKey(u.at) === k && !(n && ytSubs >= n);
  }).length;
}

/** Les paliers YouTube atteints avec ce nombre d'abonnés : les hauts faits à débloquer. */
export function ytEarned(subs: number): string[] {
  return Object.entries(YT_SUBS).filter(([, n]) => subs >= n).map(([k]) => "honneur:createurs:" + k);
}
