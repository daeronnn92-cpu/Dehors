// Rien de facile à portée : un village, la campagne, ou une ville où tout est déjà fait. S'il y a des lieux à une petite
// sortie d'ici, on les propose. Sinon, plutôt que trois villes à 60 km, ce qui se fait partout : le prochain coucher de
// soleil (prouvé par le téléphone, il compte au classement), un défi d'ici, et le lieu le plus proche. Règle propre à l'app.
import { sky } from "./checkin";
import type { Achievement, Ctx } from "./types";
import { nearby } from "./universe";
import { dayKey, draw } from "./util";

/** Une idée de sortie. d : la distance d'un lieu, en km ; at : de quand à quand le ciel s'y prête ; ni l'un ni l'autre : sur l'honneur. */
export interface Outing { a: Achievement; d?: number; at?: [number, number] }

/** Jusqu'où va une petite sortie, en km. */
export const OUTING_KM = 15;

/** Ce qui se fait dehors, partout et toute l'année, sans réserver ni rien acheter. */
export const ANYWHERE = [
  "nature:foret", "nature:oiseaux", "nature:ramassage", "social:embarque", "sport:rando", "sport:velo", "sport:10000pas", "sport:5km",
  "food:marche", "food:ferme", "social:voisin", "defis:chemin", "defis:micro",
].map((k) => "honneur:" + k);

/** Le prochain coucher (ou lever) de soleil, ou la prochaine nuit de pleine lune, dans les 24 heures : de quand à quand
 *  « Je suis là » le validera (le soleil est bas, puis il disparaît). À 5 minutes près, toujours du bon côté ; null s'il
 *  n'y en a pas d'ici là (près des pôles, ou lune trop fine). */
export function skyNext(k: "coucher" | "lever" | "lune", lat: number, lng: number, now: number): [number, number] | null {
  const step = 5 * 60000, day = 864e5, ok = (t: number) => sky(t, lat, lng) === k;
  let from = now, to = Math.floor(now / step) * step;
  if (!ok(now)) {
    do { to += step; if (to > now + day) return null; } while (!ok(to));
    from = to;
  }
  while (to - from < day && ok(to + step)) to += step;
  return [from, Math.max(from, to)];
}

/** spotsAround : les incontournables d'ici ; skip : un haut fait déjà proposé ailleurs sur l'écran (le défi du jour). */
export function outings(L: Achievement[], byId: Record<string, Achievement>, ctx: Ctx,
  spotsAround: { a: Achievement; lat: number; lng: number }[] = [], skip = ""): Outing[] {
  const S = ctx.state, last = S.checkins[S.checkins.length - 1];
  if (!last) return [];
  const near = nearby(S, byId, 3, spotsAround) || [];
  if (near[1] && near[1].d <= OUTING_KM) return near;
  const todo = (id: string) => (byId[id] && !S.unlocked[id] && id !== skip ? byId[id] : null);
  const out: Outing[] = [], day = dayKey(ctx.now);
  for (const k of ["coucher", "lever", "lune"] as const) {
    const a = todo("tel:" + k), at = a && skyNext(k, last.lat, last.lng, ctx.now);
    if (a && at) { out.push({ a, at }); break; }
  }
  ANYWHERE.map(todo).filter((a): a is Achievement => !!a).sort((p, q) => draw(day + "|" + p.id) - draw(day + "|" + q.id))
    .slice(0, 2 - out.length).forEach((a) => out.push({ a }));
  return out.concat(near.slice(0, 3 - out.length));
}
