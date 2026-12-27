// Ce qu'il y a à faire autour de toi. La première idée se voit sur l'accueil, toutes sont dans autour.tsx.
import { dayKey, easyAround, fmtDist, outings, spotAch, type Outing } from "@dehors/core";
import { useMemo } from "react";
import { useDaily } from "./daily";
import { useGame } from "./game";

/** Les hauts faits faciles tout près, pour passer vite à l'action (6 au plus) ; s'il n'y a rien d'autre que le défi du jour,
 *  de quoi sortir quand même (outings). null : on ne sait pas encore où tu es. */
export function useAround(): Outing[] | null {
  const { L, byId, ctx, nearSpots } = useGame();
  const daily = useDaily().a?.id;
  return useMemo(() => {
    const spots = nearSpots.map((s) => ({ a: byId["spot:" + s.qid] || spotAch(s), lat: s.lat, lng: s.lng }));
    const easy = easyAround(L, byId, ctx, 6, spots);
    if (!easy) return null;
    const list = easy.map(({ a, d }): Outing => (d == null ? { a } : { a, d }));
    return list.some((x) => x.a.id !== daily) ? list : list.concat(outings(L, byId, ctx, spots, daily));
  }, [L, byId, ctx, nearSpots, daily]);
}

/** « 8 min à pied » jusqu'à une demi-heure de marche (4 km/h à vol d'oiseau, détours compris), sinon la distance. */
export function onFoot(d: number) {
  const m = Math.max(1, Math.round(d * 15));
  return d < 0.1 ? "juste à côté" : m <= 30 ? m + " min à pied" : "à " + fmtDist(d);
}

const clock = (t: number) => new Date(t).getHours() + " h " + String(new Date(t).getMinutes()).padStart(2, "0");

/** Un moment du ciel, en mots : ce que c'est, quand, et de quelle heure à quelle heure « Je suis là » le validera. */
export function skyWords(x: Outing, now: number) {
  const [from, to] = x.at || [now, now], k = x.a.id.slice(4);
  return {
    what: k === "lune" ? "la pleine lune" : k === "lever" ? "le lever du soleil" : "le coucher du soleil",
    when: from <= now ? "Maintenant" : dayKey(from) !== dayKey(now) ? "Demain" : k === "lever" ? "Ce matin" : "Ce soir",
    from: clock(from), to: clock(to), now: from <= now,
  };
}

/** Une idée en quelques mots : « Vieux-Port, 8 min à pied », « Le coucher du soleil, demain ». */
export function teaser(x: Outing, now: number): string {
  if (x.d != null) return x.a.title + ", " + onFoot(x.d);
  if (!x.at) return x.a.title;
  const s = skyWords(x, now);
  return s.what.charAt(0).toUpperCase() + s.what.slice(1) + ", " + s.when.toLowerCase();
}
