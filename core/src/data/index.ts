// Données du jeu, générées depuis la PWA par scripts/extract.mjs (ne pas modifier game.json à la main).
// Les identifiants qui en découlent (ville:, pays:, site:, honneur:…) ne doivent jamais changer.
import raw from "./game.json";
import { MOVED } from "./moved";

/** [nom, pays, lat, lng, rayon en km, capitale (1)] */
export type City = [name: string, country: string, lat: number, lng: number, radiusKm: number, capital?: number];
/** [id, titre, catégorie, lat, lng, rayon en m, palier, emoji, description] */
export type Site = [id: string, title: string, cat: string, lat: number, lng: number, radiusM: number, tier: number, emoji: string, desc: string];
/** [clé, titre, description, emoji, sous-catégorie, palier] */
export type HonorItem = [key: string, title: string, desc: string, icon: string, sub?: string, tier?: number];
/** [catégorie, clé, titre, description, emoji, palier, villes] */
export type LocalItem = [cat: string, key: string, title: string, desc: string, icon: string, tier: number, cities: string[]];
/** [clé, titre, description, icône, palier] */
export type PhoneItem = [key: string, title: string, desc: string, icon: string, tier: number];
/** [clé, titre, description, emoji, palier, mesure, objectif] */
export type GoalItem = [key: string, title: string, desc: string, icon: string, tier: number, measure: string, goal: number];
/** [clé, titre, description, emoji, palier] */
export type SimpleItem = [key: string, title: string, desc: string, icon: string, tier: number];
/** [clé, titre, catégorie, description, emoji, palier, critères] */
export type Meta = [key: string, title: string, cat: string, desc: string, icon: string, tier: number, crit: string[]];
export type SeasonType = "hiver" | "printemps" | "ete" | "automne";
export interface Category { id: string; label: string; icon: string }
export interface ListPack { k: string; t: string; d: string; ic: string; ids: string[] }
export interface Price { label: string; price: string; per: string; sub?: string; tag?: string }

interface GameData {
  PRICES: Record<"annual" | "monthly" | "founder" | "pass", Price>;
  CITIES: City[];
  FLAGS: Record<string, string>;
  CATS: Category[];
  VENUE_MILESTONES: Record<string, [number, string][]>;
  HONOR: Record<string, HonorItem[]>;
  SITES: Site[];
  TIER_PTS: number[];
  TIER_NAME: string[];
  EU: string[];
  RANKS: [number, string][];
  AVATARS: string[];
  COLORS: [string, string][];
  TITLES: [string, string][];
  PLUS_COLORS: [string, string][];
  PLUS_AVATARS: string[];
  PHONE: PhoneItem[];
  LIST_PACKS: ListPack[];
  CAT_COL: Record<string, [string, string]>;
  LOCAL: LocalItem[];
  SEASON_NAMES: Record<SeasonType, string>;
  SEASON_ICONS: Record<SeasonType, string>;
  SEASON_AUTO: GoalItem[];
  SEASON_HONOR: Record<SeasonType, SimpleItem[]>;
  SEASON_PLUS: GoalItem[];
  SEASON_PLUS_HONOR: Record<SeasonType, SimpleItem[]>;
  HINTS: Record<string, string>;
  METAS: Meta[];
  LONG: GoalItem[];
  COAST: string[];
  MOUNT: string[];
  TAG_HONOR: Record<"mer" | "montagne" | "capitale" | "ville", string[]>;
  CITY_HONOR: Record<string, string[]>;
  /** id du lieu mythique → [QID Wikidata, nom, article fr, article en, photo Commons] */
  SITE_WIKI: Record<string, [qid: string, name: string, fr: string, en: string, img?: string]>;
  /** ville → article Wikipédia quand il diffère du nom */
  CITY_WIKI: Record<string, string>;
  /** Icônes de la PWA : nom → contenu SVG (viewBox 0 0 24 24, trait) */
  ICONS: Record<string, string>;
  CAT_ICON: Record<string, string>;
  SEASON_SVG: Record<string, string>;
  SUB_ICON: Record<string, string>;
  /** Paliers d'abonnés YouTube (clé du haut fait honneur:createurs:… → abonnés) : prouvés quand la chaîne est reliée */
  YT_SUBS: Record<string, number>;
}

const D = raw as unknown as GameData;

export const {
  PRICES, CITIES, FLAGS, CATS, VENUE_MILESTONES, SITES: PWA_SITES, TIER_PTS, TIER_NAME, EU, RANKS, AVATARS, COLORS, TITLES,
  PLUS_COLORS, PLUS_AVATARS, PHONE, LIST_PACKS, CAT_COL, LOCAL, SEASON_NAMES, SEASON_ICONS, SEASON_AUTO, SEASON_HONOR,
  SEASON_PLUS, SEASON_PLUS_HONOR, HINTS, METAS, LONG, TAG_HONOR, SITE_WIKI, CITY_WIKI, ICONS, CAT_ICON, SEASON_SVG, SUB_ICON, YT_SUBS,
} = D;

/** Les lieux mythiques, chacun là où l'on va vraiment (moved.ts). `PWA_SITES` : les points du site, seulement pour comparer. */
export const SITES: Site[] = PWA_SITES.map((x) => { const p = MOVED[x[0]]; return p ? [x[0], x[1], x[2], p[0], p[1], p[2], x[6], x[7], x[8]] : x; });
export { MOVED };

export const COAST = new Set(D.COAST);
export const MOUNT = new Set(D.MOUNT);

/** Le catalogue sur l'honneur, avec les spécialités et expériences locales ajoutées comme dans la PWA. */
export const HONOR: Record<string, HonorItem[]> = Object.fromEntries(
  Object.entries(D.HONOR).map(([k, v]) => [k, v.slice()])
);
LOCAL.forEach(([cat, k, t, d, ic, tr]) => {
  (HONOR[cat] = HONOR[cat] || []).push([k, t, d, ic, cat === "food" ? "Spécialités locales" : "Expériences locales", tr]);
});

/** Les hauts faits sur l'honneur à proposer dans chaque ville, spécialités locales comprises. */
export const CITY_HONOR: Record<string, string[]> = Object.fromEntries(
  Object.entries(D.CITY_HONOR).map(([k, v]) => [k, v.slice()])
);
LOCAL.forEach(([cat, k, , , , , cities]) =>
  cities.forEach((c) => {
    (CITY_HONOR[c] = CITY_HONOR[c] || []).push("honneur:" + cat + ":" + k);
  })
);

/** Pays de chaque ville. */
export const CITY_COUNTRY: Record<string, string> = Object.fromEntries(CITIES.map((x) => [x[0], x[1]]));
/** Les pays, dans l'ordre de première apparition. */
export const COUNTRIES: string[] = [...new Set(CITIES.map((c) => c[1]))];
