// La validation automatique : quels lieux l'iPhone doit surveiller autour de toi, et ce qu'une arrivée débloque.
// Règle propre à l'app. Les mêmes règles que « Je suis là » (checkin) : seul le bouton disparaît.
import { catalog } from "./catalog";
import { checkin, roomy, unlockSpots, VAGUE_M, type Coords } from "./checkin";
import { CITIES, SITES } from "./data";
import { spotFrom, spotRow } from "./spots";
import type { Achievement, Ctx, GameEvent, Spot, SpotRow, State } from "./types";
import { km } from "./util";

/** iOS surveille 20 zones au plus par app : 19 lieux, et la zone autour de toi (en sortir refait le choix). */
export const WATCH_MAX = 19;
/** En dessous de 100 m, l'iPhone ne détecte pas l'arrivée de façon fiable. */
export const WATCH_MIN_R = 100;
export const WATCH_ZONE = "zone";

/** Une zone à surveiller. r : rayon en mètres. */
export interface WatchRegion { id: string; lat: number; lng: number; r: number }

/** Les lieux à débloquer les plus proches (villes comprises, d'après leur bord), puis la zone autour de toi. */
export function watchRegions(S: State, spots: Spot[], lat: number, lng: number): WatchRegion[] {
  const all: (WatchRegion & { d: number })[] = [];
  const add = (id: string, la: number, ln: number, r: number) => {
    if (S.unlocked[id]) return;
    r = Math.max(WATCH_MIN_R, r);
    all.push({ id, lat: la, lng: ln, r, d: Math.max(0, km(lat, lng, la, ln) * 1000 - r) });
  };
  SITES.forEach((x) => add("site:" + x[0], x[3], x[4], x[5]));
  spots.forEach((s) => add("spot:" + s.qid, s.lat, s.lng, s.r));
  CITIES.forEach((x) => add("ville:" + x[0], x[2], x[3], x[4] * 1000));
  all.sort((p, q) => p.d - q.d);
  // On refait le choix avant d'atteindre un lieu qui n'a pas eu de place ; à 5 km au plus, car les lieux sont connus à 7 km
  const next = all[WATCH_MAX];
  const zone = Math.max(200, Math.min(5000, next ? next.d * 0.7 : 5000));
  return all.slice(0, WATCH_MAX).map(({ id, lat: la, lng: ln, r }): WatchRegion => ({ id, lat: la, lng: ln, r }))
    .concat({ id: WATCH_ZONE, lat, lng, r: Math.round(zone) });
}

/** Une arrivée notée pendant que l'app était fermée, rejouée à l'ouverture. Elle ne quitte pas le téléphone. */
export interface Arrival { at: number; c: Coords; spots: SpotRow[] }

/** Rejoue des arrivées dans la progression, à l'heure où elles ont eu lieu. Renvoie tout ce qui a été débloqué. */
export function replayArrivals(ctx: Ctx, list: Arrival[]): GameEvent[] {
  const out: GameEvent[] = [];
  list.forEach((x) => {
    const near = (x.spots || []).map(spotFrom).filter(Boolean) as Spot[];
    out.push(...checkin({ ...ctx, now: x.at }, x.c, { nearSpots: near }).events);
  });
  return out;
}

/**
 * Tu viens d'arriver quelque part : la position débloque-t-elle un nouveau lieu ? (`S` n'est pas modifié ; `pending` : les
 * arrivées déjà notées.) Renvoie l'arrivée à noter et les lieux gagnés, ou null s'il n'y a rien de nouveau.
 */
export function arrivalAt(S: State, pending: Arrival[], c: Coords, spots: Spot[], now: number): { arrival: Arrival; won: Achievement[] } | null {
  // Les petits lieux sont surveillés à 100 m
  const c2 = roomy(c);
  const close = spots.filter((s) => km(c.latitude, c.longitude, s.lat, s.lng) * 1000 <= Math.max(WATCH_MIN_R, s.r) + VAGUE_M)
    .map((s) => ({ ...s, r: Math.max(WATCH_MIN_R, s.r) }));
  const arrival: Arrival = { at: now, c: c2, spots: close.map(spotRow) };
  const ctx: Ctx = { state: JSON.parse(JSON.stringify(S)), now, venues: [], plusOn: true, authOn: true, seasonPlusOK: false, secured: false };
  replayArrivals(ctx, pending);
  const won = replayArrivals(ctx, [arrival]).filter((e) => e.type === "unlock" && /^(site|spot|ville):/.test(e.a.id)).map((e) => e.a);
  return won.length ? { arrival, won } : null;
}

/** Une position validée sans réseau, dans un coin que le téléphone ne connaît pas : elle attend la liste des lieux d'ici. */
export interface Waiting { at: number; c: Coords }

/** La liste est arrivée : débloque les lieux où l'on était, à l'heure où l'on y était. */
export function lateSpots(ctx: Ctx, w: Waiting, spots: Spot[]): GameEvent[] {
  const events: GameEvent[] = [], then: Ctx = { ...ctx, now: w.at };
  unlockSpots(then, w.c, spots, catalog(then), events);
  return events;
}

/** La notification d'une arrivée : le lieu le plus précis d'abord (un monument avant sa ville). */
export function arrivalNote(won: Achievement[]): { title: string; body: string } {
  const list = [...won].sort((a, b) => +a.id.startsWith("ville:") - +b.id.startsWith("ville:"));
  const pts = won.reduce((n, a) => n + a.pts, 0), more = list.length - 1;
  return {
    title: list.length > 1 ? list.length + " hauts faits débloqués !" : "Haut fait débloqué !",
    body: "« " + list[0].title + " »" + (more ? " et " + more + " autre" + (more > 1 ? "s" : "") : "") + " : +" + pts + " pts. Tu y es, c'est validé.",
  };
}
