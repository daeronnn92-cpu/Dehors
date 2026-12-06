// Le défi du jour : un seul haut fait sur l'honneur, simple et faisable aujourd'hui, le même pour tout le monde
// (sauf ce que tu as déjà fait), pour savoir quoi faire en ouvrant l'app et pouvoir le relever avec un ami.
// Règle propre à l'app.
import type { Achievement, State } from "./types";
import { localCities } from "./collections";
import { dayKey } from "./util";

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
