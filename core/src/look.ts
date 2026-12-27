// L'apparence d'un haut fait (couleur de médaille, icône) et le profil public du classement,
// identiques à la PWA pour que les joueurs des deux versions se voient pareil.
import { CAT_COL, CAT_ICON, ICONS, RANKS, SEASON_SVG, SUB_ICON } from "./data";
import { isPlus, safeAvatar, safeColor, titleOf, type PlusStatus } from "./account";
import { spotIcon } from "./spots";
import { cutText } from "./util";
import type { Achievement, Spot, State } from "./types";
import type { Totals } from "./facts";

/** [couleur claire, couleur foncée] de la médaille. */
export function colOf(a: Achievement): [string, string] {
  if (a.cat === "saison" && a.season) return CAT_COL[a.season.split("-")[0]] || CAT_COL.defis;
  return CAT_COL[a.cat] || CAT_COL.secrets;
}

/** Nom de l'icône (clé de ICONS) d'un haut fait. */
export function iconKey(a: Achievement): string {
  const id = a.id, k = id.split(":").pop()!, has = (...w: string[]) => w.some((x) => k.startsWith(x));
  if (id.startsWith("spot:")) return spotIcon(a.spot || ({} as Spot));
  if (id.startsWith("tel:")) return a.icon && ICONS[a.icon] ? a.icon : "bolt";
  if (id.startsWith("liste:")) return "list";
  if (id.startsWith("ville:")) return (a.desc || "").startsWith("Capitale") ? "columns" : "city";
  if (id.startsWith("pays:")) return "flag";
  if (id.startsWith("site:")) return ({ culture: "monument", nature: "mountain", sport: "stadium", luxe: "diamond", food: "bowl" } as Record<string, string>)[a.cat] || "monument";
  if (id.startsWith("villes:")) return "map";
  if (id.startsWith("paysN:")) return "globe";
  if (id.startsWith("dist:")) return "plane";
  if (id === "offmap") return "tree";
  if (id.startsWith("lieu:")) return "pin";
  if (id.startsWith("lieux:")) return "qr";
  if (id.startsWith("meta:")) return "crown";
  if (id.startsWith("long:")) return has("serie") ? "flame" : has("actif", "semaines") ? "calendar" : has("saisons") ? "leaf" : has("paysan") ? "flag" : "clock";
  if (id.startsWith("saison:")) {
    const m: Record<string, string> = { explo: "compass", globe: "globe", assidu: "calendar", inarretable: "flame", mythe: "monument", chelem: "trophy",
      p_jours: "calendar", p_villes: "map", p_tout: "diamond", p_sites: "monument", couronne: "crown", p_ciel: "moon", p_refuge: "house", p_cascade: "snow",
      p_aube: "sun", p_frontale: "moon", p_paddle: "wave", p_sauvage: "wave", p_minuit: "moon", p_via: "mountain", p_brame: "tree", p_champi: "leaf", p_nuages: "mountain" };
    return m[k] || SEASON_SVG[id.split(":")[1].split("-")[0]] || "leaf";
  }
  const sec: Record<string, string> = { levetot: "sun", noctambule: "moon", collection25: "star", cent: "crown", minuit: "clock", vendredi13: "key", nouvelan: "spark",
    valentin: "heart", anniv: "bolt", rafale: "bolt", mille: "star", dixmille: "trophy", weekend: "calendar", marathon: "city", serie7: "flame", coffre: "lock" };
  if (sec[id]) return sec[id];
  if (id.startsWith("honneur:")) {
    if (SUB_ICON[a.sub]) return SUB_ICON[a.sub];
    switch (a.cat) {
      case "food": return has("etoile", "3etoiles") ? "star" : has("vin", "huitres", "caviar", "truffe") ? "cutlery" : "bowl";
      case "culture": return has("livre", "10livres", "bibli", "culture_g") ? "book" : has("concert", "festival", "instrument", "opera") ? "mic" : has("chateau", "unesco", "merveille", "visite") ? "monument" : "mask";
      case "nature": return has("lever", "coucher") ? "sun" : has("etoiles", "aurore") ? "moon" : has("volcan", "glacier", "desert") ? "mountain" : has("ocean", "dauphin", "baleine", "lac", "ile") ? "wave" : has("foret", "arbre", "bivouac", "camping") ? "tree" : has("neige") ? "snow" : "leaf";
      case "argent": return has("dep") ? "card" : has("immo", "locatif") ? "house" : has("invest", "pea", "dividende", "passif", "ca") ? "chart" : has("1m", "10m", "100m", "1md", "500k", "liberte") ? "diamond" : "coin";
      case "carriere": return has("augmentation", "promo") ? "chart" : has("conference") ? "mic" : has("code", "app", "site") ? "spark" : "briefcase";
      case "social": return has("benevolat", "don", "compliment", "aide") ? "heart" : "people";
      case "mental": return has("sommeil") ? "moon" : has("matin") ? "sun" : has("objectif") ? "star" : "lotus";
      case "luxe": return has("jet", "business", "first", "helico") ? "plane" : has("yacht", "croisiere") ? "wave" : has("montre") ? "clock" : has("villa", "ile_privee", "palace", "suite") ? "house" : "diamond";
      case "defis": return has("continent", "5continents", "hemisphere", "equateur") ? "globe" : has("avion", "train", "autostop") ? "plane" : has("passeport") ? "flag" : has("nuit", "soleil") ? "moon" : "bolt";
    }
  }
  return CAT_ICON[a.cat] || "trophy";
}

/** Le contenu SVG d'une icône (viewBox 0 0 24 24, trait de 2, extrémités arrondies). */
export const iconSvg = (key: string) => ICONS[key] || ICONS.trophy;

export interface PublicProfile {
  pseudo: string; plus: boolean; avatar: string; color: string; title: string; bio: string;
  showcase: { t: string; icon: string; pts: number; col: string }[]; points: number; count: number; rank: string; since: string | null;
}

/** Ce que les autres voient au classement (même forme que la PWA, pour la fonction `save`). */
export function publicProfile(S: State, T: Totals, byId: Record<string, Achievement>, p: PlusStatus, now: number, plusOn = true): PublicProfile {
  const pr = S.profile, plus = isPlus(p, now, plusOn), tt = titleOf(pr.title, S, p, now, plusOn);
  const show = (pr.showcase || []).filter((id) => S.unlocked[id] && byId[id]).slice(0, plus ? 6 : 3)
    .map((id) => ({ t: byId[id].title, icon: iconKey(byId[id]), pts: byId[id].pts, col: colOf(byId[id])[0] }));
  let rank = RANKS[0][1];
  RANKS.forEach((r) => { if (T.pts >= r[0]) rank = r[1]; });
  return { pseudo: S.pseudo, plus, avatar: safeAvatar(pr.avatar, plus), color: safeColor(pr.color, plus), title: tt, bio: cutText(pr.bio || "", 90),
    showcase: show, points: T.pts, count: T.got, rank, since: S.days.length ? [...S.days].sort()[0] : null };
}

/* ---------- Clé du compte (code de récupération) ---------- */

export const KEY_ABC = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
/** Une nouvelle clé de 16 caractères, à partir de 16 octets aléatoires (expo-crypto dans l'app). */
export function newKey(bytes: Uint8Array): string {
  let k = "";
  bytes.forEach((x) => { k += KEY_ABC[x % 32]; });
  return k;
}
/** Nettoie un code saisi (minuscules, tirets, O pour 0, I ou L pour 1, U pour V). */
export const normKey = (x: unknown) => String(x || "").toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1").replace(/U/g, "V");
export const isKey = (k: string) => /^[0-9A-HJKMNP-TV-Z]{16}$/.test(k);
/** « ABCD-EFGH-JKMN-PQRS » */
export const fmtKey = (k: string) => String(k || "").replace(/(.{4})(?=.)/g, "$1-");
/** Empreinte courte pour savoir si la progression a changé depuis le dernier envoi. */
export function hashStr(x: string): string {
  let h = 2166136261;
  for (let i = 0; i < x.length; i++) { h ^= x.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36) + "." + x.length;
}

/** La progression telle qu'envoyée au serveur : positions arrondies à environ 1 km, altitude à 50 m. */
export function serverState(S: State): State {
  const o = JSON.parse(JSON.stringify(S)) as State, r2 = (x: number) => Math.round(x * 100) / 100;
  if (o.home && typeof o.home.lat === "number") o.home = { lat: r2(o.home.lat), lng: r2(o.home.lng) };
  (o.checkins || []).forEach((c) => {
    if (typeof c.lat === "number" && typeof c.lng === "number") { c.lat = r2(c.lat); c.lng = r2(c.lng); }
    if (typeof c.alt === "number") c.alt = Math.round(c.alt / 50) * 50;
  });
  return o;
}

export const PSEUDO_RE = /^[A-Za-z0-9À-ÖØ-öø-ÿĀ-ž][A-Za-z0-9À-ÖØ-öø-ÿĀ-ž _.'-]*$/;
/** Message d'erreur pour un pseudo (vide si tout va bien). */
export function pseudoError(v: string, code?: string): string {
  if (code === "taken") return "« " + v + " » est déjà pris. Essaie une variante !";
  if (code === "net") return "Connexion impossible. Vérifie ton réseau et réessaie.";
  if (code === "length" || v.length < 2 || v.length > 20) return "Ton pseudo doit faire entre 2 et 20 caractères.";
  if (code === "chars" || !PSEUDO_RE.test(v)) return "Lettres, chiffres, espaces et _ . ' - seulement (pas d'emoji).";
  return code ? "Ce pseudo n'est pas possible. Essaie autre chose." : "";
}
