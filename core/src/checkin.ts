// « Je suis là » : ce qu'une position validée débloque (ville, pays, lieux mythiques, incontournables,
// défis du téléphone, secrets liés à l'heure). Le GPS lui-même est lu par l'app (expo-location).
import { CITIES, SITES } from "./data";
import { cascade, unlock } from "./progress";
import { rememberSpot, spotAch } from "./spots";
import type { City } from "./data";
import type { Achievement, Ctx, GameEvent, Spot } from "./types";
import { catalog } from "./catalog";
import { dayKey, km } from "./util";

/** Les champs de position fournis par le téléphone (mêmes noms qu'expo-location et que le navigateur). */
export interface Coords {
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  altitude?: number | null;
  altitudeAccuracy?: number | null;
  speed?: number | null;
}

/** Au-delà, une position est trop vague pour un lieu : l'imprécision du GPS n'est rattrapée que jusque-là, en mètres. */
export const VAGUE_M = 150;

/** Dans une rue, un GPS se trompe facilement de 30 m, même quand il s'annonce précis. L'app compte donc au moins 50 m, pour
 *  « Je suis là » comme pour l'arrivée automatique (le site, lui, s'en tient à ce que dit le téléphone). */
export const roomy = (c: Coords): Coords => ({ ...c, accuracy: Math.max(c.accuracy || 0, 50) });

/** Hauteur du soleil (degrés) et part éclairée de la lune (0 à 1), d'après les formules de SunCalc. */
export function sunMoon(t: number, lat: number, lng: number): { sun: number; moon: number } {
  const R = Math.PI / 180, d = t / 864e5 - 10957.5, e = R * 23.4397, M = R * (357.5291 + 0.98560028 * d),
    L = M + R * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) + R * 102.9372 + Math.PI,
    dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.sin(L) * Math.cos(e), Math.cos(L)),
    H = R * (280.16 + 360.9856235 * d) - R * -lng - ra, phi = R * lat,
    alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H)),
    Lm = R * (218.316 + 13.176396 * d), Mm = R * (134.963 + 13.064993 * d), F = R * (93.272 + 13.22935 * d),
    l = Lm + R * 6.289 * Math.sin(Mm), b = R * 5.128 * Math.sin(F), dist = 385001 - 20905 * Math.cos(Mm),
    mdec = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l)),
    mra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l)),
    ph = Math.acos(Math.max(-1, Math.min(1, Math.sin(dec) * Math.sin(mdec) + Math.cos(dec) * Math.cos(mdec) * Math.cos(ra - mra)))),
    inc = Math.atan2(149598000 * Math.sin(ph), dist - 149598000 * Math.cos(ph));
  return { sun: alt / R, moon: (1 + Math.cos(inc)) / 2 };
}

/** Ce que montre le ciel à cette heure-là : le lever ou le coucher du soleil, une nuit de pleine lune, ou rien de spécial. */
export function sky(t: number, lat: number, lng: number): "lever" | "coucher" | "lune" | null {
  const { sun, moon } = sunMoon(t, lat, lng);
  if (sun >= -1.5 && sun <= 6) return sunMoon(t + 15 * 60000, lat, lng).sun > sun ? "lever" : "coucher";
  return moon >= 0.97 && sun < -6 ? "lune" : null;
}

/** Défis détectés par le téléphone : soleil, lune, dates, lignes du globe, altitude, vitesse, réseau. */
export function phoneChecks(c: Coords, ctx: Ctx, L: Achievement[], events: GameEvent[], online = true): void {
  const S = ctx.state, now = ctx.now;
  const u = (k: string) => unlock("tel:" + k, L, ctx, events);
  const lat = c.latitude, lng = c.longitude, acc = Math.min(c.accuracy || 0, 100);
  if (online === false) u("zoneblanche");
  S.hrs = (S.hrs | 0) | (1 << new Date(now).getHours());
  const seen = sky(now, lat, lng);
  if (seen) u(seen);
  const d = new Date(now), m = d.getMonth(), j = d.getDate(), nord = lat >= 0;
  if (m === 5 && j >= 20 && j <= 22) u(nord ? "solstice_ete" : "solstice_hiver");
  if (m === 11 && j >= 20 && j <= 22) u(nord ? "solstice_hiver" : "solstice_ete");
  if ((m === 2 && j >= 19 && j <= 21) || (m === 8 && j >= 21 && j <= 23)) u("equinoxe");
  if (Math.abs(lng) * 111320 * Math.cos((lat * Math.PI) / 180) <= 150 + acc) u("greenwich");
  if (Math.abs(lat) * 110574 <= 2000 + acc) u("equateur");
  if (Math.abs(lat) <= 23.436) u("tropiques");
  if (Math.abs(lat) >= 66.563) u("polaire");
  if (lat < 0) u("sud");
  // L'altitude ne compte que si le téléphone donne une mesure assez précise
  if (typeof c.altitude === "number" && typeof c.altitudeAccuracy === "number" && c.altitudeAccuracy <= 60) {
    const a = c.altitude;
    if (a >= 1000) u("alt1000");
    if (a >= 2000) u("alt2000");
    if (a >= 3000) u("alt3000");
    if (a >= 8000) u("vol");
    if (a <= -10 && a + c.altitudeAccuracy < 0) u("sousmer");
  }
  if (typeof c.speed === "number" && c.speed > 0 && (c.accuracy || 999) <= 50) {
    const v = c.speed * 3.6;
    if (v >= 250) u("v250");
    if (v >= 600) u("v600");
  }
}

/** La ville dont le rayon contient la position (la plus proche s'il y en a plusieurs). */
export function cityAt(lat: number, lng: number): City | null {
  let best: City | null = null, bd = 1e9;
  CITIES.forEach((x) => { const d = km(lat, lng, x[2], x[3]); if (d <= x[4] && d < bd) { bd = d; best = x; } });
  return best;
}

/** Débloque les incontournables à portée : leur rayon, plus l'imprécision du GPS. */
export function unlockSpots(ctx: Ctx, c: Coords, spots: Spot[], L: Achievement[], events: GameEvent[]): void {
  const S = ctx.state, slack = Math.min(c.accuracy || 0, VAGUE_M);
  spots.forEach((sp) => {
    const id = "spot:" + sp.qid;
    if (!S.unlocked[id] && km(c.latitude, c.longitude, sp.lat, sp.lng) * 1000 <= sp.r + slack) {
      rememberSpot(S, sp);
      if (!L.some((x) => x.id === id)) L.push(spotAch(sp));
      unlock(id, L, ctx, events);
    }
  });
}

export interface CheckinResult {
  /** La ville où l'on se trouve, ou null hors des villes connues. */
  city: City | null;
  /** Tout ce qui a été débloqué, cascade comprise, dans l'ordre. */
  events: GameEvent[];
  /** true si rien de nouveau n'a été débloqué (« déjà dans ta collection »). */
  nothingNew: boolean;
}

/**
 * Valide une position. `nearSpots` : les incontournables autour, déjà demandés au serveur avec
 * la position arrondie (spots_near) ; la distance exacte est calculée ici, sur le téléphone.
 */
export function checkin(ctx: Ctx, c: Coords, opts: { nearSpots?: Spot[] | null; online?: boolean } = {}): CheckinResult {
  const S = ctx.state, now = ctx.now, events: GameEvent[] = [];
  const L = catalog(ctx);
  const best = cityAt(c.latitude, c.longitude);
  if (!S.home) S.home = { lat: c.latitude, lng: c.longitude };
  const ck: (typeof S.checkins)[number] = { city: best ? best[0] : null, lat: +c.latitude.toFixed(3), lng: +c.longitude.toFixed(3), at: now };
  if (typeof c.altitude === "number" && typeof c.altitudeAccuracy === "number" && c.altitudeAccuracy <= 60) ck.alt = Math.round(c.altitude);
  S.checkins.push(ck);
  if (S.checkins.length > 300) S.checkins = S.checkins.slice(-300);
  const h = new Date(now).getHours();
  if (best) { unlock("ville:" + best[0], L, ctx, events); unlock("pays:" + best[1], L, ctx, events); }
  else unlock("offmap", L, ctx, events);
  const slack = Math.min(c.accuracy || 0, VAGUE_M);
  SITES.forEach((x) => { if (km(c.latitude, c.longitude, x[3], x[4]) * 1000 <= x[5] + slack) unlock("site:" + x[0], L, ctx, events); });
  unlockSpots(ctx, c, opts.nearSpots || [], L, events);
  phoneChecks(c, ctx, L, events, opts.online !== false);
  if (h >= 5 && h < 8) unlock("levetot", L, ctx, events);
  if (h >= 22 || h < 2) unlock("noctambule", L, ctx, events);
  const dd = new Date(now);
  if (h === 0 && dd.getMinutes() < 5) unlock("minuit", L, ctx, events);
  if (dd.getDay() === 5 && dd.getDate() === 13) unlock("vendredi13", L, ctx, events);
  if (dd.getMonth() === 0 && dd.getDate() === 1) unlock("nouvelan", L, ctx, events);
  if (best && best[0] === "Paris" && dd.getMonth() === 1 && dd.getDate() === 14) unlock("valentin", L, ctx, events);
  if (dd.getMonth() === 10 && dd.getDate() === 19) unlock("anniv", L, ctx, events);
  const k = dayKey(now);
  if (!S.days.includes(k)) S.days.push(k);
  const nothingNew = events.length === 0;
  cascade(ctx, events);
  return { city: best, events, nothingNew };
}
