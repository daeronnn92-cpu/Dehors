// Les statistiques du joueur (villes, séries, saison…), les points et le rang.
import { CITY_COUNTRY, RANKS } from "./data";
import { seasonInfo } from "./seasons";
import type { Achievement, Ctx, Facts } from "./types";
import { dayKey, km } from "./util";

export function facts(L: Achievement[], ctx: Ctx): Facts {
  const S = ctx.state, u = S.unlocked, now = ctx.now;
  const cities = L.filter((a) => a.id.startsWith("ville:") && u[a.id]).length;
  const countries = L.filter((a) => a.id.startsWith("pays:") && u[a.id]).length;
  let maxDist = 0;
  if (S.home) { const h = S.home; S.checkins.forEach((c) => { maxDist = Math.max(maxDist, km(h.lat, h.lng, c.lat, c.lng)); }); }
  const venuesBy: Record<string, number> = {};
  ctx.venues.forEach((v) => { if (u["lieu:" + v.code]) venuesBy[v.cat] = (venuesBy[v.cat] || 0) + 1; });
  const byDay: Record<string, number> = {};
  Object.entries(u).forEach(([id, v]) => { if (id.startsWith("ville:")) { const k = dayKey(v.at); byDay[k] = (byDay[k] || 0) + 1; } });
  const citiesSameDay = Math.max(0, ...Object.values(byDay));
  const days = new Set(S.days);
  let weekend = false;
  days.forEach((k) => {
    const d = new Date(k + "T12:00");
    if (d.getDay() === 6) { const n = new Date(d.getTime() + 864e5); if (days.has(dayKey(+n))) weekend = true; }
  });
  let streak = 0, run = 0, prev: number | null = null;
  const sorted = [...days].sort();
  sorted.forEach((k) => {
    const t = new Date(k + "T12:00").getTime();
    run = prev && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1;
    prev = t;
    streak = Math.max(streak, run);
  });
  const count = Object.keys(u).length;
  const sp = ctx.seasonPlusOK, allOthers = L.filter((a) => a.id !== "cent" && !a.legacy && (!a.plus || sp)).every((a) => u[a.id]);
  // Saison en cours
  const cs = seasonInfo(now), inS = (t: number) => t >= cs.start && t < cs.end;
  const season = { villes: 0, sites: 0, tout: 0, jours: 0 };
  Object.entries(u).forEach(([id, v]) => {
    if (!inS(v.at)) return;
    season.tout++;
    if (id.startsWith("ville:")) season.villes++;
    if (id.startsWith("site:")) season.sites++;
  });
  S.days.forEach((k) => { if (inS(new Date(k + "T12:00").getTime())) season.jours++; });
  let seasonPlus = 0;
  L.forEach((a) => { if (a.plus && a.season === cs.key && !a.id.endsWith(":couronne") && (u[a.id] || (S.earned && S.earned[a.id]))) seasonPlus++; });
  // Au long cours
  const wk = (t: number) => { const d = new Date(t), j = new Date(d.getFullYear(), 0, 1); return d.getFullYear() + "-" + Math.floor((+d - +j) / 6048e5); };
  const cityWeeks = new Set(Object.entries(u).filter(([id]) => id.startsWith("ville:")).map(([, v]) => wk(v.at))).size;
  const seasonTypes = new Set(S.days.map((k) => seasonInfo(new Date(k + "T12:00").getTime()).type)).size;
  const years = new Set(S.days.map((k) => k.slice(0, 4))).size;
  const countryYears = new Set(Object.entries(u).filter(([id]) => id.startsWith("pays:")).map(([, v]) => new Date(v.at).getFullYear())).size;
  const first = sorted.length ? new Date(sorted[0] + "T12:00").getTime() : now;
  const memberDays = Math.floor((now - first) / 864e5);
  const perDay: Record<string, number> = {};
  Object.values(u).forEach((v) => { const k = dayKey(v.at); perDay[k] = (perDay[k] || 0) + 1; });
  const maxPerDay = Math.max(0, ...Object.values(perDay));
  let points = 0;
  L.forEach((a) => { if (u[a.id]) points += a.pts; });
  // Téléphone : heures de la journée, deux pays le même jour, grand écart d'altitude
  let hours = 0;
  for (let i = 0; i < 24; i++) if ((S.hrs | 0) & (1 << i)) hours++;
  const cc: Record<string, Set<string>> = {}, ad: Record<string, { hi?: 1; lo?: 1 }> = {};
  S.checkins.forEach((c) => {
    const k = dayKey(c.at), co = c.city && CITY_COUNTRY[c.city];
    if (co) (cc[k] = cc[k] || new Set()).add(co);
    if (typeof c.alt === "number") { const o = (ad[k] = ad[k] || {}); if (c.alt >= 1000) o.hi = 1; if (c.alt <= 100) o.lo = 1; }
  });
  const twoCountries = Object.values(cc).some((x) => x.size >= 2), altSwing = Object.values(ad).some((o) => !!(o.hi && o.lo));
  // Ma liste : ce qui a été fait après avoir été ajouté
  const lst = Array.isArray(S.list) ? S.list : [];
  const listN = lst.length, listDone = lst.filter((x) => (x.id ? u[x.id] && u[x.id].at >= (x.at || 0) : !!x.done)).length;
  return {
    cities, countries, maxDist, venues: venuesBy, citiesSameDay, weekend, streak, count, allOthers, season, cityWeeks, seasonTypes,
    years, countryYears, memberDays, maxPerDay, activeDays: S.days.length, points, secured: ctx.secured, seasonPlus, hours,
    twoCountries, altSwing, listN, listDone,
  };
}

export interface Totals { pts: number; got: number; total: number; pct: number }

/** Points du classement et pourcentage de la collection. */
export function totals(L: Achievement[], ctx: Ctx): Totals {
  const S = ctx.state, sp = ctx.seasonPlusOK;
  let pts = 0, got = 0, total = 0;
  L.forEach((a) => {
    const on = !!S.unlocked[a.id];
    if (on) pts += a.pts;
    if (!a.legacy && (!a.plus || sp || on)) { total++; if (on) got++; }
  });
  return { pts, got, total, pct: total ? Math.floor((got / total) * 100) : 0 };
}

/** Les totaux montrés au joueur dans l'app : avec ce qu'il a gagné pendant les saisons passées. Sans eux, son nombre de
 *  hauts faits baissait le jour où la saison changeait. Règle propre à l'app : la PWA compte encore avec totals(). */
export function lifetimeTotals(L: Achievement[], ctx: Ctx): Totals {
  const t = totals(L, ctx), old = L.filter((a) => a.legacy && ctx.state.unlocked[a.id]).length;
  const got = t.got + old, total = t.total + old;
  return { pts: t.pts, got, total, pct: total ? Math.floor((got / total) * 100) : 0 };
}

export interface RankInfo { i: number; cur: [number, string]; nxt: [number, string] | null; p: number }

/** Le rang (0 Touriste … 4 Légende du monde réel) et le pourcentage vers le suivant. */
export function rankInfo(p: number): RankInfo {
  let i = 0;
  RANKS.forEach((r, k) => { if (p >= r[0]) i = k; });
  const cur = RANKS[i], nxt = RANKS[i + 1] || null;
  return { i, cur, nxt, p: nxt ? Math.floor(((p - cur[0]) / (nxt[0] - cur[0])) * 100) : 100 };
}
