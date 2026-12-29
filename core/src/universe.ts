// L'univers d'une ville ou d'un pays : tout ce qu'on peut y faire, et les recherches de villes.
import { CITIES, CITY_HONOR, CITY_WIKI, COAST, MOUNT, MOVED, SITES, SITE_WIKI, TAG_HONOR, type City } from "./data";
import type { Achievement, Ctx, State, Venue } from "./types";
import { km, normTxt } from "./util";

export function cityByName(n: string): City | null {
  const q = normTxt(n);
  return CITIES.find((c) => normTxt(c[0]) === q) || null;
}

/** La ville la plus proche, en comptant depuis le bord de son rayon, à `extra` km au plus. */
export function nearestCity(lat: number, lng: number, extra: number): City | null {
  let best: City | null = null, bd = 1e9;
  CITIES.forEach((c) => { const d = km(lat, lng, c[2], c[3]) - c[4]; if (d < bd) { bd = d; best = c; } });
  return best && bd <= extra ? best : null;
}

/** La ville de la dernière position validée. */
export function lastCity(S: State): string | null {
  const last = S.checkins[S.checkins.length - 1];
  if (!last) return null;
  if (last.city) return last.city;
  const c = nearestCity(last.lat, last.lng, 60);
  return c ? c[0] : null;
}

/** Les hauts faits d'une ville (kind "city", ref = la ville) ou d'un pays (kind "country", ref = son nom). */
export function universe(kind: "city" | "country", ref: City | string, L: Achievement[], byId: Record<string, Achievement>, ctx: Ctx): Achievement[] {
  const S = ctx.state, venues = ctx.venues;
  const ids = new Set<string>(), out: Achievement[] = [];
  const add = (id: string) => { if (byId[id] && !ids.has(id)) { ids.add(id); out.push(byId[id]); } };
  if (kind === "city") {
    const c = ref as City;
    add("ville:" + c[0]);
    add("pays:" + c[1]);
    SITES.forEach((x) => { if (km(c[2], c[3], x[3], x[4]) <= c[4] + 12) add("site:" + x[0]); });
    venues.forEach((v) => {
      if ((v.city && normTxt(v.city) === normTxt(c[0])) || (typeof v.lat === "number" && km(c[2], c[3], v.lat, v.lng!) <= c[4] + 5)) add("lieu:" + v.code);
    });
    (CITY_HONOR[c[0]] || []).forEach(add);
    if (COAST.has(c[0])) TAG_HONOR.mer.forEach(add);
    if (MOUNT.has(c[0])) TAG_HONOR.montagne.forEach(add);
    if (c[5]) TAG_HONOR.capitale.forEach(add);
    TAG_HONOR.ville.forEach(add);
  } else {
    const n = ref as string;
    add("pays:" + n);
    CITIES.filter((c) => c[1] === n).forEach((c) => add("ville:" + c[0]));
    SITES.forEach((x) => { const nc = nearestCity(x[3], x[4], 300); if (nc && nc[1] === n) add("site:" + x[0]); });
    venues.forEach((v) => { const c = v.city && cityByName(v.city); if (c && c[1] === n) add("lieu:" + v.code); });
  }
  const ms = L.filter((a) => a.id.startsWith("villes:") && !S.unlocked[a.id]).sort((a, b) => +a.id.split(":")[1] - +b.id.split(":")[1])[0];
  if (ms) add(ms.id);
  L.filter((a) => a.crit && a.crit.some((id) => ids.has(id))).forEach((a) => add(a.id));
  return out;
}

/** La ville (ou le pays) dont l'univers contient ce haut fait. */
export function universeFor(a: Achievement, venues: Venue[]): string | null {
  if (a.spot && a.spot.city && cityByName(a.spot.city)) return a.spot.city;
  if (a.id.startsWith("ville:")) return a.id.slice(6);
  if (a.id.startsWith("pays:")) return a.id.slice(5);
  if (a.id.startsWith("site:")) {
    const x = SITES.find((s) => "site:" + s[0] === a.id);
    if (x) { const c = nearestCity(x[3], x[4], 30); if (c) return c[0]; }
  }
  if (a.id.startsWith("lieu:")) {
    const v = venues.find((z) => "lieu:" + z.code === a.id);
    if (v) {
      const c = (v.city && cityByName(v.city)) || (typeof v.lat === "number" ? nearestCity(v.lat, v.lng!, 10) : null);
      if (c) return c[0];
    }
  }
  return null;
}

/** Les hauts faits pas encore débloqués les plus proches de la dernière position (lieux mythiques, incontournables, villes). */
export function nearby(S: State, byId: Record<string, Achievement>, n: number, spotsAround: { a: Achievement; lat: number; lng: number }[] = []): { a: Achievement; d: number }[] | null {
  const last = S.checkins[S.checkins.length - 1];
  if (!last) return null;
  const out: { a: Achievement; d: number }[] = [];
  SITES.forEach((x) => { const a = byId["site:" + x[0]]; if (!a || S.unlocked[a.id]) return; out.push({ a, d: km(last.lat, last.lng, x[3], x[4]) }); });
  spotsAround.forEach((s) => { if (S.unlocked[s.a.id]) return; out.push({ a: byId[s.a.id] || s.a, d: km(last.lat, last.lng, s.lat, s.lng) }); });
  CITIES.forEach((x) => { const a = byId["ville:" + x[0]]; if (!a || S.unlocked[a.id]) return; out.push({ a, d: Math.max(0.05, km(last.lat, last.lng, x[2], x[3]) - x[4]) }); });
  return out.sort((p, q) => p.d - q.d).slice(0, n);
}

/** Un haut fait facile près de toi : un lieu (d = distance en km) ou un haut fait de ta ville, sur l'honneur (d = null). */
export interface EasyPick { a: Achievement; d: number | null }

/** Jusqu'où chercher les lieux « autour de toi », en km. */
export const EASY_KM = 5;

/**
 * Les hauts faits faciles autour de la dernière position validée, pour passer vite à l'action (accueil de l'app).
 * - Les lieux (mythiques, incontournables, villes) Faciles ou Moyens à moins de 5 km, du plus proche au plus loin ;
 *   un Moyen compte comme deux fois plus loin, pour faire passer les Faciles devant.
 * - Les hauts faits sur l'honneur Faciles ou Moyens de la ville où tu es : ses spécialités d'abord, puis les Faciles.
 * Deux lieux et un haut fait de la ville quand c'est possible ; sinon l'un complète l'autre.
 * Renvoie null sans position validée, et une liste vide si rien de facile n'est à portée.
 */
export function easyAround(L: Achievement[], byId: Record<string, Achievement>, ctx: Ctx, n = 3,
  spotsAround: { a: Achievement; lat: number; lng: number }[] = []): EasyPick[] | null {
  const S = ctx.state, last = S.checkins[S.checkins.length - 1];
  if (!last) return null;
  const ok = (a: Achievement) => !S.unlocked[a.id] && !(S.earned && S.earned[a.id]) && !a.hidden && !a.plus && (a.tier || 9) <= 2;
  const far = (x: { a: Achievement; d: number }) => x.d * (x.a.tier === 1 ? 1 : 2);
  const places = (nearby(S, byId, 1000, spotsAround) || []).filter((x) => ok(x.a) && x.d <= EASY_KM).sort((p, q) => far(p) - far(q));
  const c = (last.city && cityByName(last.city)) || nearestCity(last.lat, last.lng, 10);
  const own = new Set(c ? CITY_HONOR[c[0]] || [] : []);
  const town = c
    ? universe("city", c, L, byId, ctx).filter((a) => a.honor && ok(a)).sort((p, q) => +own.has(q.id) - +own.has(p.id) || (p.tier || 2) - (q.tier || 2))
    : [];
  let np = Math.min(places.length, town.length ? n - 1 : n);
  const nh = Math.min(town.length, n - np);
  np = Math.min(places.length, n - nh);
  return places.slice(0, np).map((x): EasyPick => ({ a: x.a, d: x.d })).concat(town.slice(0, nh).map((a) => ({ a, d: null })));
}

/** Ce qu'il faut pour la fiche d'un lieu : position, nom, articles Wikipédia, photo, zoom de la carte. */
export interface Place {
  key: string; lat: number; lng: number; name: string; q: string; fr?: string; en?: string; img?: string; descr?: string;
  alt?: string; city?: boolean; nowiki?: boolean; zoom: 1 | 2 | 3;
  /** Où mène « Itinéraire », quand l'entrée n'est pas au milieu du lieu. */
  go?: [lat: number, lng: number];
}

export function placeOf(a: Achievement, venues: Venue[]): Place | null {
  if (a.spot) {
    const x = a.spot;
    return { key: "spot:" + x.qid, lat: x.lat, lng: x.lng, name: x.name, q: x.name + (x.city ? ", " + x.city : ""), fr: x.fr, en: x.en, img: x.img, descr: x.descr, zoom: x.r > 600 ? 2 : 1 };
  }
  if (a.id.startsWith("site:")) {
    const x = SITES.find((z) => "site:" + z[0] === a.id);
    if (!x) return null;
    const w = SITE_WIKI[x[0]] || [], c = nearestCity(x[3], x[4], 40), nm = w[1] || x[1], go = MOVED[x[0]]?.[3];
    return { key: a.id, lat: x[3], lng: x[4], name: nm, q: nm + (c ? ", " + c[0] : ""), fr: w[2] || "", en: w[3] || "", img: w[4] || "", descr: "", zoom: x[5] > 600 ? 2 : 1, ...(go ? { go } : null) };
  }
  if (a.id.startsWith("ville:")) {
    const c = cityByName(a.id.slice(6));
    if (!c) return null;
    return { key: a.id, lat: c[2], lng: c[3], name: c[0], q: c[0] + ", " + c[1], fr: CITY_WIKI[c[0]] || c[0], alt: c[0] + " (" + c[1] + ")", city: true, zoom: 3 };
  }
  if (a.id.startsWith("lieu:")) {
    const v = venues.find((z) => "lieu:" + z.code === a.id);
    if (v && typeof v.lat === "number") return { key: a.id, lat: v.lat, lng: v.lng!, name: v.name, q: v.name + (v.city ? ", " + v.city : ""), nowiki: true, zoom: 1 };
  }
  return null;
}

export const gmapsUrl = (p: Place) => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(p.q || p.lat + "," + p.lng);
