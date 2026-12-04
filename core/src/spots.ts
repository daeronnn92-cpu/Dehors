// Incontournables : les lieux les plus connus de chaque ville (Wikidata), venus du serveur.
import { TIER_PTS } from "./data";
import type { Achievement, Spot, SpotRow, State } from "./types";
import { capFirst, normTxt, round2 } from "./util";

/**
 * Lit une ligne compacte du serveur :
 * [qid, nom, lat, lng, catégorie, palier, rayon, type, ville, article fr, article en, photo, description, catégorie Commons].
 * Renvoie null si la ligne n'est pas valable.
 */
export function spotFrom(r: unknown): Spot | null {
  if (!Array.isArray(r) || !/^Q\d{1,12}$/.test(String(r[0])) || !isFinite(+r[2]) || !isFinite(+r[3])) return null;
  const t = (x: unknown) => (typeof x === "string" ? x : "");
  return {
    qid: r[0], name: t(r[1]).slice(0, 120) || r[0], lat: +r[2], lng: +r[3],
    cat: ["culture", "nature", "sport", "food"].includes(r[4]) ? r[4] : "culture",
    tier: Math.min(5, Math.max(1, Math.round(+r[5]) || 1)), r: Math.min(5000, Math.max(50, +r[6] || 150)),
    kind: t(r[7]).slice(0, 60), city: t(r[8]).slice(0, 80), fr: t(r[9]).slice(0, 200), en: t(r[10]).slice(0, 200),
    img: /^[^\s"'<>\\]{1,250}$/.test(t(r[11])) ? r[11] : "", descr: t(r[12]).slice(0, 200), com: t(r[13]).slice(0, 200),
  };
}

/** La ligne compacte gardée dans la progression (S.spots). */
export function spotRow(s: Spot): SpotRow {
  return [s.qid, s.name, s.lat, s.lng, s.cat, s.tier, s.r, s.kind, s.city, s.fr, s.en, s.img];
}

export function spotDesc(s: Spot): string {
  const k = s.kind && !/^(élément|entité|lieu|bâtiment)$/i.test(s.kind) ? capFirst(s.kind) : "Incontournable";
  return s.city ? k + " · " + s.city : k;
}

export function spotAch(s: Spot): Achievement {
  return { id: "spot:" + s.qid, cat: s.cat, sub: "Incontournables", title: s.name, desc: spotDesc(s), tier: s.tier, pts: TIER_PTS[s.tier], gps: true, spot: s };
}

export function rememberSpot(S: State, s: Spot): void {
  if (!S.spots || typeof S.spots !== "object") S.spots = {};
  S.spots[s.qid] = spotRow(s);
}

export function knownSpot(S: State, q: string): Spot | null {
  const m = S.spots && S.spots[q];
  return m ? spotFrom(m) : null;
}

/** Nom d'icône pour un incontournable, d'après sa catégorie et son type. */
export function spotIcon(s: Spot): string {
  const k = normTxt(s.kind || "");
  if (s.cat === "sport") return "stadium";
  if (s.cat === "food") return "bowl";
  if (s.cat === "nature")
    return /plage|ile|archipel|baie|lac|cap|cote|lagon|lagune/.test(k) ? "wave"
      : /mont|massif|sommet|volcan|grotte|colline|falaise|gorge|glacier|chaine/.test(k) ? "mountain" : "tree";
  if (/musee|galerie|bibliotheque/.test(k)) return "columns";
  if (/place|rue|avenue|boulevard|quartier|quai|promenade|port|gratte|immeuble|gare|habitat/.test(k)) return "city";
  if (/theatre|opera|salle|cinema/.test(k)) return "mask";
  return "monument";
}

/** Vignette Wikimedia Commons d'une photo (toujours créditer l'auteur et la licence à l'affichage). */
export function thumb(img: string, w: number): string {
  return "https://commons.wikimedia.org/wiki/Special:FilePath/" + img + "?width=" + w;
}

/** Clé de cache des incontournables autour d'une position, arrondie à environ 1 km. */
export const nearKey = (lat: number, lng: number) => "n:" + round2(lat) + "," + round2(lng);

/** Paramètres de spots_near : la position exacte ne quitte jamais le téléphone. */
export const spotsNearArgs = (lat: number, lng: number) => ({ p_lat: round2(lat), p_lng: round2(lng) });

/** Paramètres de spots_search : la dernière position, arrondie à environ 10 km, aide à classer les résultats. */
export function spotsSearchArgs(q: string, last?: { lat: number; lng: number }): { p_q: string; p_lat?: number; p_lng?: number } | null {
  const n = normTxt(q).slice(0, 60);
  if (n.length < 2) return null;
  const args: { p_q: string; p_lat?: number; p_lng?: number } = { p_q: n };
  if (last) { args.p_lat = Math.round(last.lat * 10) / 10; args.p_lng = Math.round(last.lng * 10) / 10; }
  return args;
}
