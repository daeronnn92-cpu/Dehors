// Le défi du jour : un seul haut fait sur l'honneur, simple et faisable aujourd'hui, le même pour tout le monde
// (sauf ce que tu as déjà fait), pour savoir quoi faire en ouvrant l'app et pouvoir le relever avec un ami.
// Règle propre à l'app.
import type { Achievement, State } from "./types";
import { localCities } from "./collections";
import { nearby, placeOf } from "./universe";
import { dayKey, km } from "./util";

const startOfDay = (now: number) => { const d = new Date(now); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** Un nombre tiré d'un texte (FNV-1a) : le même sur tous les téléphones. */
function draw(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Les catégories où l'on trouve des défis faisables dans la journée (pas l'argent, la carrière, le luxe ni les réseaux). */
export const DAILY_CATS = ["sport", "food", "culture", "nature", "social", "mental", "defis"];
/** Ce qui dépend de la météo, de l'heure ou d'une date, ou qui dure plusieurs jours : jamais en défi du jour (dans toutes les catégories). */
const SKIP_ANY = [
  "pluie", "neige", "lever", "soleil", "matin", "festival", "nouvel_an", "nuit", "journal", "gratitude", "sucre", "digital", "transport", "train",
  "voyage_amis", "roadtrip", "billet", "livre", "10livres", "10restos", "salle30", "bivouac", "camping", "lac", "rafting", "luge", "patinoire",
];
/** Ce qui demande un endroit, une saison, un voyage ou beaucoup d'argent, ou ce qu'on ne décide pas seul (te faire un ami, tes parents). */
const SKIP_IDS = [
  "sport:froid", "sport:baignade", "sport:surf", "sport:ski", "sport:snow", "sport:kite", "sport:plongee", "sport:parapente", "sport:via",
  "sport:sommet", "sport:golf", "sport:tournoi",
  "food:streetfood", "food:truffe", "food:bouchon", "food:crepe", "food:vin", "food:cueillette", "food:barbecue",
  "culture:unesco", "culture:expo", "culture:culture_g", "culture:plein_air",
  "nature:etoiles", "nature:ocean", "nature:ile", "nature:cascade", "nature:arbre",
  "social:don", "social:benevolat", "social:rencontre", "social:ami", "social:parents",
  "mental:sommeil", "mental:eau", "mental:spa",
  "defis:couchsurfing", "defis:passeport", "defis:avion",
];
export const DAILY_SKIP = new Set([
  ...SKIP_ANY.flatMap((k) => DAILY_CATS.map((c) => "honneur:" + c + ":" + k)),
  ...SKIP_IDS.map((x) => "honneur:" + x),
]);

/** Les défis possibles aujourd'hui : faciles ou moyens, pas encore faits (ou faits aujourd'hui, pour que le défi du jour ne change pas une fois relevé). */
export function dailyPool(L: Achievement[], S: State, now: number): Achievement[] {
  const start = startOfDay(now);
  return L.filter((a) => a.honor && !a.hidden && !a.plus && !a.season && (a.tier || 0) >= 1 && (a.tier || 0) <= 2
    && DAILY_CATS.includes(a.cat) && !DAILY_SKIP.has(a.id) && !localCities(a.id).length
    && (!S.unlocked[a.id] || S.unlocked[a.id].at >= start));
}

/**
 * Le défi du jour. Chaque jour, les défis sont tirés dans le même ordre pour tout le monde : chacun reçoit le premier
 * qu'il n'a pas encore fait. `skip` : combien de fois on a demandé un autre défi aujourd'hui.
 */
export function dailyPick(L: Achievement[], S: State, now: number, skip = 0): Achievement | null {
  const day = dayKey(now);
  const pool = dailyPool(L, S, now).map((a) => ({ a, h: draw(day + "|" + a.id) })).sort((x, y) => x.h - y.h || (x.a.id < y.a.id ? -1 : 1));
  return pool.length ? pool[Math.min(Math.max(0, skip), pool.length - 1)].a : null;
}

/** Jusqu'où aller chercher le lieu du défi du jour, en km (environ 45 minutes de marche). */
export const DAILY_KM = 3;
/** Un lieu déjà choisi ce matin reste le défi tant qu'on n'en est pas parti plus loin que ça (voyage), en km. */
const KEEP_KM = 15;

/**
 * Le défi du jour prouvé par GPS : un lieu Facile ou Moyen tout près de la dernière position, pas encore débloqué.
 * Tiré d'après la date parmi les 5 plus proches (un Moyen compte double) : pas le même tous les jours.
 * `kept` : le lieu choisi plus tôt aujourd'hui, gardé même si l'on bouge, et une fois débloqué aujourd'hui.
 * Renvoie null sans position ou sans lieu à portée : c'est alors le défi en photo (dailyPick).
 */
export function dailyPlace(S: State, byId: Record<string, Achievement>, now: number,
  spotsAround: { a: Achievement; lat: number; lng: number }[] = [], kept?: string): { a: Achievement; d: number | null } | null {
  const last = S.checkins[S.checkins.length - 1], day = dayKey(now);
  if (kept && byId[kept]) {
    const a = byId[kept], u = S.unlocked[kept], p = placeOf(a, []);
    const d = p && last ? km(last.lat, last.lng, p.lat, p.lng) : null;
    if (u) { if (dayKey(u.at) === day) return { a, d }; }
    else if (d != null && d <= KEEP_KM) return { a, d };
  }
  const far = (x: { a: Achievement; d: number }) => x.d * (x.a.tier === 1 ? 1 : 2);
  const pool = (nearby(S, byId, 1000, spotsAround) || [])
    .filter((x) => /^(site|spot):/.test(x.a.id) && x.d <= DAILY_KM && !(S.earned && S.earned[x.a.id]) && !x.a.hidden && !x.a.plus && (x.a.tier || 9) <= 2)
    .sort((p, q) => far(p) - far(q)).slice(0, 5)
    .map((x) => ({ ...x, h: draw(day + "|" + x.a.id) })).sort((x, y) => x.h - y.h);
  return pool.length ? { a: pool[0].a, d: pool[0].d } : null;
}
