// Les collections d'une ville : tout ce que Dehors y connaît (la ville elle-même, ses lieux mythiques, ses incontournables
// et ses expériences locales), rangé en albums par thème, avec une médaille de bronze, d'argent puis d'or.
// Tout finir dans une ville fait de toi sa Légende : un titre pour le profil et le classement, gardé pour toujours.
// À côté des villes, des collections par thème (stades de légende, merveilles du monde, saveurs de France…), avec les mêmes médailles.
import { CITIES, CITY_COUNTRY, LIST_PACKS, LOCAL, SITES, type City } from "./data";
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

/* ---------- Collections par thème : partout dans le monde, autour d'une même idée ---------- */

/** Une collection par thème. `icon` : le nom d'une icône de l'app. */
export interface Theme { k: string; title: string; icon: string; desc: string; ids: string[] }
/** L'album d'une collection par thème, avec sa phrase. */
export interface ThemeAlbum extends Album { desc: string }

const sitesOf = (...ks: string[]) => ks.map((k) => "site:" + k);

/**
 * Les collections par thème, dans l'ordre d'affichage. Elles reprennent des hauts faits qui existent déjà
 * (lieux mythiques, spécialités locales) : rien ne change pour la progression ni pour le classement.
 * Pas de titre au bout, seulement les médailles : les titres viennent des Légendes des villes.
 */
export const THEMES: Theme[] = [
  {
    k: "saveurs", title: "Saveurs de France", icon: "bowl", desc: "Les spécialités à goûter sur place, de Marseille à La Réunion",
    // Les spécialités locales d'au moins une ville de France, outre-mer compris
    ids: LOCAL.filter((x) => x[0] === "food" && x[6].some((c) => CITY_COUNTRY[c] === "France")).map((x) => "honneur:food:" + x[1]),
  },
  {
    k: "stades", title: "Stades de légende", icon: "stadium", desc: "Les stades où s'écrit l'histoire du sport",
    ids: sitesOf("sdf", "parc", "velodrome", "rg", "campnou", "bernabeu", "wembley", "oldtrafford"),
  },
  {
    k: "marches", title: "Grands marchés", icon: "basket", desc: "Les halles et les marchés qui valent le détour",
    ids: [...sitesOf("bocuse", "boqueria", "borough", "tsukiji"), "honneur:culture:marche_noel", "honneur:food:marche_nuit"],
  },
  {
    // Les mêmes que le pack « Les merveilles du monde » de Ma liste
    k: "merveilles", title: "Merveilles du monde", icon: "globe", desc: "Les lieux qui font rêver, de Gizeh à Rio",
    ids: (LIST_PACKS.find((p) => p.k === "merveilles")?.ids || []).slice(),
  },
  {
    k: "nature", title: "Merveilles de la nature", icon: "mountain", desc: "Gorges, dunes, fjords et volcans",
    ids: sitesOf("montblanc", "verdon", "pilat", "falaises", "calanques", "gavarnie", "fournaise", "bluelagoon", "geiranger", "merzouga", "niagara", "grandcanyon"),
  },
];

/** Les villes où goûter ou vivre une spécialité locale (honneur:<catégorie>:<clé>) ; rien pour les autres hauts faits. */
export const localCities = (id: string): string[] => LOCAL.find((x) => "honneur:" + x[0] + ":" + x[1] === id)?.[6].slice() || [];

/** Une collection par thème : ses hauts faits (ceux que le catalogue connaît), ce qui est fait et la médaille. null si la clé est inconnue. */
export function themeCollection(k: string, byId: Record<string, Achievement>, S: State): ThemeAlbum | null {
  const t = THEMES.find((x) => x.k === k);
  if (!t) return null;
  const items = t.ids.map((id) => byId[id]).filter((a): a is Achievement => !!a);
  const got = items.filter((a) => S.unlocked[a.id]).length;
  return { k: t.k, title: t.title, icon: t.icon, desc: t.desc, items, got, medal: medalOf(got, items.length) };
}

/** Toutes les collections par thème (3 hauts faits au moins), dans l'ordre d'affichage. */
export function themeCollections(byId: Record<string, Achievement>, S: State): ThemeAlbum[] {
  return THEMES.map((t) => themeCollection(t.k, byId, S)).filter((al): al is ThemeAlbum => !!al && al.items.length >= ALBUM_MIN);
}

/** Les collections par thème dont fait partie un haut fait. */
export function themesOf(id: string, byId: Record<string, Achievement>, S: State): ThemeAlbum[] {
  return themeCollections(byId, S).filter((al) => al.items.some((a) => a.id === id));
}

/**
 * Les collections par thème qui viennent de gagner une médaille grâce aux hauts faits débloqués à l'instant (`ids`).
 * Sans mémoire : on compare la médaille d'avant (sans ces hauts faits) à celle d'après.
 */
export function themeMedalsWon(ids: string[], byId: Record<string, Achievement>, S: State): ThemeAlbum[] {
  const now = new Set(ids);
  return themeCollections(byId, S).filter((al) => {
    const n = al.items.filter((a) => now.has(a.id) && S.unlocked[a.id]).length;
    return n > 0 && medalOf(al.got - n, al.items.length) < al.medal;
  });
}
