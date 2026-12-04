// Les collections d'une ville : tout ce que Dehors y connaît (la ville elle-même, ses lieux mythiques, ses incontournables
// et ses expériences locales), rangé en albums par thème, avec une médaille de bronze, d'argent puis d'or.
// Tout finir dans une ville fait de toi sa Légende : un titre pour le profil et le classement, gardé pour toujours.
import { CITIES, LOCAL, SITES, type City } from "./data";
import { spotAch, spotIcon } from "./spots";
import type { Achievement, Spot, State, Unlock } from "./types";
import { km, normTxt } from "./util";

/** 0 = pas encore de médaille, 1 = bronze (un quart), 2 = argent (la moitié), 3 = or (tout). */
export type MedalLevel = 0 | 1 | 2 | 3;
export const MEDAL_NAME = ["", "Bronze", "Argent", "Or"] as const;

export function medalOf(got: number, total: number): MedalLevel {
  if (!total || !got) return 0;
  if (got >= total) return 3;
  if (got * 2 >= total) return 2;
  return got * 4 >= total ? 1 : 0;
}

/** La médaille suivante et ce qu'il reste à faire pour l'avoir (null quand l'or est atteint). */
export function nextMedal(got: number, total: number): { level: MedalLevel; need: number } | null {
  const lvl = medalOf(got, total);
  if (lvl >= 3 || !total) return null;
  const goal = [Math.ceil(total / 4), Math.ceil(total / 2), total][lvl];
  return { level: (lvl + 1) as MedalLevel, need: Math.max(1, goal - got) };
}

/** Un album : ses hauts faits, combien sont faits, et la médaille. */
export interface Album { k: string; title: string; icon: string; items: Achievement[]; got: number; medal: MedalLevel }

export interface CityCollection {
  city: string;
  /** Tout ce qu'on peut faire dans la ville. */
  all: Album;
  /** Les albums par thème (3 hauts faits au moins). */
  albums: Album[];
}

/** Les thèmes, dans l'ordre d'affichage : [clé, titre, icône]. Les incontournables y vont d'après leur icône. */
export const ALBUMS: [string, string, string][] = [
  ["mythes", "Lieux mythiques", "star"],
  ["monuments", "Monuments", "monument"],
  ["musees", "Musées", "columns"],
  ["parcs", "Parcs et jardins", "tree"],
  ["eau", "Au bord de l'eau", "wave"],
  ["reliefs", "Sommets et grottes", "mountain"],
  ["quartiers", "Places et quartiers", "city"],
  ["scenes", "Scènes", "mask"],
  ["stades", "Stades", "stadium"],
  ["local", "Expériences locales", "bowl"],
];
const BY_ICON: Record<string, string> = {
  monument: "monuments", columns: "musees", tree: "parcs", wave: "eau", mountain: "reliefs", city: "quartiers", mask: "scenes", stadium: "stades", bowl: "local",
};
/** L'album d'un incontournable, d'après son icône ; un musée mal typé (« Musée Cantini », site touristique) va avec les musées. */
export function themeOf(s: Spot): string {
  if (s.cat === "culture" && /^(musee|museum)\b/.test(normTxt(s.name))) return "musees";
  return BY_ICON[spotIcon(s)] || "monuments";
}

/** Un album a au moins 3 hauts faits. */
export const ALBUM_MIN = 3;

/** Les lieux mythiques d'une ville : à moins de 12 km de son bord, comme dans son univers. */
export const citySites = (c: City) => SITES.filter((x) => km(c[2], c[3], x[3], x[4]) <= c[4] + 12).map((x) => "site:" + x[0]);
/** Ses expériences et spécialités locales (pas les exploits sur l'honneur qu'on peut faire partout). */
export const cityLocal = (c: City) => LOCAL.filter((x) => x[6].includes(c[0])).map((x) => "honneur:" + x[0] + ":" + x[1]);

/**
 * La collection d'une ville. `spots` : ses incontournables, tels que spots_city les renvoie.
 * Les hauts faits inconnus du catalogue (un lieu mythique retiré…) sont ignorés.
 */
export function cityCollection(c: City, spots: Spot[], byId: Record<string, Achievement>, S: State): CityCollection {
  const groups: Record<string, Achievement[]> = {}, all: Achievement[] = [], seen = new Set<string>();
  const add = (k: string, a: Achievement | undefined) => {
    if (!a || seen.has(a.id)) return;
    seen.add(a.id);
    all.push(a);
    if (k) (groups[k] = groups[k] || []).push(a);
  };
  add("", byId["ville:" + c[0]]);
  citySites(c).forEach((id) => add("mythes", byId[id]));
  spots.forEach((s) => add(themeOf(s), byId["spot:" + s.qid] || spotAch(s)));
  cityLocal(c).forEach((id) => add("local", byId[id]));
  const album = (k: string, title: string, icon: string, items: Achievement[]): Album => {
    const got = items.filter((a) => S.unlocked[a.id]).length;
    return { k, title, icon, items, got, medal: medalOf(got, items.length) };
  };
  return {
    city: c[0],
    all: album("tout", c[0], "city", all),
    albums: ALBUMS.filter(([k]) => (groups[k] || []).length >= ALBUM_MIN).map(([k, t, ic]) => album(k, t, ic, groups[k])),
  };
}

/* ---------- Légendes : les villes faites à 100 % ---------- */

const legendsOf = (S: State): Record<string, Unlock> => (S.legends && typeof S.legends === "object" ? (S.legends as Record<string, Unlock>) : {});

/** « de Marseille », « d'Étretat », « du Caire », « des Sables-d'Olonne ». */
export const ofCity = (city: string) =>
  /^Les /.test(city) ? "des " + city.slice(4) : /^Le /.test(city) ? "du " + city.slice(3) : /^[AEIOUYÀÂÄÉÈÊËÎÏÔÖÙÛÜ]/i.test(city) ? "d'" + city : "de " + city;
/** « à Marseille », « au Caire », « aux Sables-d'Olonne ». */
export const atCity = (city: string) => (/^Les /.test(city) ? "aux " + city.slice(4) : /^Le /.test(city) ? "au " + city.slice(3) : "à " + city);

/** Le titre gagné en finissant une ville. */
export const legendTitle = (city: string) => "Légende " + ofCity(city);

/** Les villes dont tu es la Légende, de la plus ancienne à la plus récente. */
export function legends(S: State): { city: string; at: number }[] {
  return Object.entries(legendsOf(S))
    .filter(([c, v]) => v && typeof v.at === "number" && CITIES.some((x) => x[0] === c))
    .map(([city, v]) => ({ city, at: v.at }))
    .sort((a, b) => a.at - b.at);
}

/**
 * Note la ville comme finie quand toute sa collection est faite (3 hauts faits au moins).
 * Renvoie true si c'est nouveau. Une fois gagnée, la Légende reste, même si de nouveaux lieux arrivent dans la ville.
 */
export function earnLegend(S: State, col: CityCollection, now: number): boolean {
  if (col.all.items.length < ALBUM_MIN || col.all.got < col.all.items.length || legendsOf(S)[col.city]) return false;
  S.legends = { ...legendsOf(S), [col.city]: { at: now } };
  return true;
}
