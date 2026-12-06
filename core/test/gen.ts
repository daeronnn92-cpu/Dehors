// Génère des progressions de joueurs au hasard (mais reproductibles) pour les tests de parité.
import { CITIES, SITES, PHONE, catalog, fresh, seasonInfo, spotRow, type Ctx, type State, type Venue, type Spot, type PlusStatus } from "../src";

export function rng(seed: number) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n: number) => Math.floor(r() * n);
  const pick = <T>(xs: readonly T[]): T => xs[int(xs.length)];
  const chance = (p: number) => r() < p;
  return { r, int, pick, chance };
}
export type Rng = ReturnType<typeof rng>;

const DAY = 864e5;
const T0 = Date.UTC(2024, 0, 1), T1 = Date.UTC(2027, 11, 31);
/** Dates piégeuses : changements de saison, solstices, 1er janvier, vendredi 13, 19 novembre, 14 février, minuit. */
const EDGE_DATES = [
  "2026-12-20T23:30", "2026-12-21T00:02", "2027-03-19T12:00", "2027-03-20T09:00", "2026-06-21T05:40", "2026-09-22T19:00",
  "2026-09-23T07:10", "2027-01-01T00:03", "2026-11-13T22:30", "2026-11-19T14:00", "2027-02-14T21:00", "2026-12-04T15:40",
  "2025-12-21T12:00", "2026-03-20T00:00",
].map((s) => +new Date(s));

export function randomNow(g: Rng): number {
  return g.chance(0.35) ? g.pick(EDGE_DATES) : T0 + g.int(T1 - T0);
}

export function randomSpot(g: Rng, lat: number, lng: number): Spot {
  return {
    qid: "Q" + (100 + g.int(900000)), name: "Lieu " + g.int(1000), lat: lat + (g.r() - 0.5) * 0.004, lng: lng + (g.r() - 0.5) * 0.004,
    cat: g.pick(["culture", "nature", "sport", "food"]), tier: 1 + g.int(5), r: 50 + g.int(400),
    kind: g.pick(["musée", "plage", "élément", "place", "théâtre", "", "sommet"]), city: g.pick(["Marseille", "Paris", "", "Nulle-part"]),
    fr: "", en: "", img: g.chance(0.5) ? "Photo_" + g.int(99) + ".jpg" : "", descr: "", com: "",
  };
}

export function randomVenues(g: Rng): Venue[] {
  const n = g.int(4), out: Venue[] = [];
  for (let i = 0; i < n; i++) {
    const c = g.pick(CITIES);
    out.push({ code: "v" + i + g.int(99), name: "Lieu partenaire " + i, cat: g.pick(["food", "sport", "culture", "luxe", "nature"]), city: g.chance(0.7) ? c[0] : undefined,
      ...(g.chance(0.5) ? { lat: c[2] + 0.01, lng: c[3] - 0.01 } : {}) });
  }
  return out;
}

export interface Scenario {
  state: State; now: number; venues: Venue[]; plusOn: boolean; authOn: boolean; plus: PlusStatus; email: string | null;
}

export function randomScenario(g: Rng): Scenario {
  const now = randomNow(g), venues = randomVenues(g), plusOn = g.chance(0.8), authOn = g.chance(0.8);
  const S = fresh();
  const cur = seasonInfo(now);
  const ids = catalog({ state: S, now, venues, plusOn: true, authOn: true, seasonPlusOK: true, secured: false }).map((a) => a.id);
  const extra = ["saison:ete-2025:explo", "saison:hiver-2024:couronne", "saison:automne-2025:p_brame", "lieu:inconnu", "honneur:food:inexistant"];
  const back = () => now - g.int(g.chance(0.5) ? 60 * DAY : 900 * DAY);
  const nUnlock = g.pick([0, 1, 3, 8, 25, 60, 200, ids.length]);
  for (let i = 0; i < nUnlock; i++) S.unlocked[g.chance(0.95) ? g.pick(ids) : g.pick(extra)] = { at: back() };
  if (g.chance(0.4)) ids.filter((id) => id.startsWith("saison:" + cur.key + ":p_")).forEach((id) => { if (g.chance(0.5)) S.earned[id] = { at: back() }; });
  if (g.chance(0.1)) S.earned["saison:ete-2020:p_jours"] = { at: back() };
  // Jours d'activité, avec des séries
  const nDays = g.pick([0, 2, 10, 40, 120]);
  let t = back();
  for (let i = 0; i < nDays; i++) {
    const d = new Date(t);
    S.days.push(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"));
    t += g.chance(0.7) ? DAY : g.int(20) * DAY;
    if (t > now) t = back();
  }
  // Positions
  const nCk = g.pick([0, 1, 5, 20]);
  for (let i = 0; i < nCk; i++) {
    const c = g.pick(CITIES), inCity = g.chance(0.8);
    S.checkins.push({ city: inCity ? c[0] : null, lat: +(c[2] + (g.r() - 0.5) * 0.1).toFixed(3), lng: +(c[3] + (g.r() - 0.5) * 0.1).toFixed(3),
      at: g.chance(0.3) ? now - g.int(DAY) : back(), ...(g.chance(0.4) ? { alt: g.pick([-20, 30, 90, 500, 1200, 2500]) } : {}) });
  }
  if (nCk && g.chance(0.8)) S.home = { lat: S.checkins[0].lat, lng: S.checkins[0].lng };
  // Ma liste
  const nList = g.pick([0, 3, 12, 40]);
  for (let i = 0; i < nList; i++) {
    if (g.chance(0.7)) S.list.push({ id: g.pick(ids), at: back() });
    else S.list.push({ t: "Idée " + g.int(30), at: back(), ...(g.chance(0.4) ? { done: true } : {}) });
  }
  if (g.chance(0.3)) S.listName = "100 choses à faire avant mes 30 ans";
  // Incontournables connus
  for (let i = 0, n = g.int(4); i < n; i++) {
    const sp = randomSpot(g, 43.3, 5.37);
    S.spots[sp.qid] = spotRow(sp);
    if (g.chance(0.5)) S.unlocked["spot:" + sp.qid] = { at: back() };
  }
  if (g.chance(0.1)) S.spots["pas-un-qid"] = ["x"];
  S.hrs = g.chance(0.3) ? 0xffffff : g.int(0x1000000);
  if (g.chance(0.3)) S.pseudo = "Joueur" + g.int(99);
  if (g.chance(0.3)) S.profile = { ...S.profile, avatar: "🦊", title: g.pick(["villes:1", "plus:membre", "meta:tdf", "legende:Marseille", ""]), _t: back() };
  // Villes finies à 100 % (Légendes), tirées de S.hrs pour ne pas changer la suite des nombres au hasard
  if (S.hrs % 3 === 0) S.legends = { Marseille: { at: now - (S.hrs % 50) * DAY }, ...(S.hrs % 2 ? { Atlantide: { at: now } } : {}), ...(S.hrs % 5 === 0 ? { Paris: { at: now - DAY } } : {}), ...(S.hrs % 7 === 0 ? { "Le Caire": { at: now - 2 * DAY }, "Étretat": { at: now - 3 * DAY } } : {}) };
  // Défis du jour relevés en photo, tirés eux aussi de S.hrs
  if (S.hrs % 4 === 1) S.daily = { "2026-12-05": { id: "honneur:sport:bowling", at: now - 2 * DAY + (S.hrs % 1000) }, ...(S.hrs % 3 ? { "2026-12-06": { id: "honneur:food:pique", at: now - DAY - (S.hrs % 777) } } : {}), ...(S.hrs % 5 === 1 ? { "pas-un-jour": { id: "x", at: now } } : {}) };
  const plan = g.pick(["free", "plus", "founder"] as const);
  const plus: PlusStatus = {
    ok: g.chance(0.8), plus: plan !== "free" && g.chance(0.9), plan,
    until: g.chance(0.5) ? null : new Date(now + (g.chance(0.5) ? 1 : -1) * 10 * DAY).toISOString(),
    passes: g.chance(0.3) ? [cur.key] : [],
  };
  return { state: S, now, venues, plusOn, authOn, plus, email: g.chance(0.3) ? "joueur@exemple.fr" : null };
}

/** Une position intéressante : dans une ville, sur un lieu mythique, en mer, sur l'équateur, en avion… */
export function randomCoords(g: Rng) {
  const kind = g.int(6);
  let lat: number, lng: number;
  if (kind === 0) { const s = g.pick(SITES); lat = s[3] + (g.r() - 0.5) * 0.002; lng = s[4] + (g.r() - 0.5) * 0.002; }
  else if (kind === 1) { const c = g.pick(CITIES); lat = c[2] + (g.r() - 0.5) * 0.1; lng = c[3] + (g.r() - 0.5) * 0.1; }
  else if (kind === 2) { lat = g.pick([0.001, -0.01, 51.4779, 66.6, -70, 23.4, 45]); lng = g.pick([0.0005, -0.001, 30, -150, 2.35]); }
  else { lat = -60 + g.r() * 140; lng = -180 + g.r() * 360; }
  return {
    latitude: lat, longitude: lng, accuracy: g.pick([5, 20, 45, 80, 200, 0]),
    altitude: g.chance(0.6) ? g.pick([-30, -5, 50, 950, 1050, 2100, 3200, 9000]) : null,
    altitudeAccuracy: g.chance(0.7) ? g.pick([5, 30, 61, 100]) : null,
    speed: g.chance(0.4) ? g.pick([-1, 0, 30, 70, 200]) : null,
  };
}

export const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

export function ctxOf(sc: Scenario, seasonPlusOK: boolean): Ctx {
  return { state: sc.state, now: sc.now, venues: sc.venues, plusOn: sc.plusOn, authOn: sc.authOn, seasonPlusOK, secured: !!sc.email };
}

export { PHONE };
