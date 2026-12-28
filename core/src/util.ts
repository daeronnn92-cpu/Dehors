/** Distance en km entre deux points (formule de haversine). */
export function km(a: number, b: number, c: number, d: number): number {
  const R = 6371, r = Math.PI / 180;
  const x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** « 2026-12-04 », en heure locale du téléphone. */
export function dayKey(t: number): string {
  const d = new Date(t);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

/**
 * Nombre à la française (« 10 000 »), comme toLocaleString("fr-FR") avec une espace fine insécable.
 * Écrit à la main parce que le moteur de React Native ne gère pas toujours les formats régionaux.
 */
export function fmt(n: number): string {
  const neg = n < 0, s = String(Math.abs(Math.round(n * 1000) / 1000));
  const [int, dec] = s.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return (neg ? "-" : "") + grouped + (dec ? "," + dec : "");
}

export function slug(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30);
}

/** Texte simplifié pour comparer : minuscules, sans accents ni apostrophes, espaces réduites. */
export function normTxt(t: unknown): string {
  return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, " ").replace(/\s+/g, " ").trim();
}

export function capFirst(t: unknown): string {
  const s = String(t || "");
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** Un texte que le serveur sait lire : sans caractère nul ni moitié d'emoji (un emoji coupé en deux). Un seul suffit à lui faire
 *  refuser toute la sauvegarde, à chaque fois. */
export const cleanText = (t: string): string =>
  /[\0\ud800-\udfff]/.test(t) ? [...t].filter((c) => c !== "\0" && !(c.length === 1 && c >= "\ud800" && c <= "\udfff")).join("") : t;

/** Coupe un texte à n caractères au plus, sans couper un emoji en deux. */
export const cutText = (t: string, n: number): string => cleanText(t.slice(0, n));

/** Nettoie tous les textes d'un objet, clés comprises. */
export function cleanAll<T>(v: T): T {
  if (typeof v === "string") return cleanText(v) as T;
  if (Array.isArray(v)) return v.map((x) => cleanAll(x)) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [cleanText(k), cleanAll(x)])) as T;
  return v;
}

/** « il y a 5 min », « il y a 2 j »… */
export function ago(t: number, now: number): string {
  const m = Math.round((now - t) / 60000);
  if (m < 1) return "à l'instant";
  if (m < 60) return "il y a " + m + " min";
  const h = Math.round(m / 60);
  if (h < 24) return "il y a " + h + " h";
  return "il y a " + Math.round(h / 24) + " j";
}

/** Distance lisible : « 350 m », « 2,4 km », « 1 200 km ». */
export function fmtDist(d: number): string {
  return d < 1 ? Math.max(50, Math.round(d * 20) * 50) + " m" : d < 10 ? d.toFixed(1).replace(".", ",") + " km" : fmt(Math.round(d)) + " km";
}

/** Les coupures du français : un « ? », un « : », un guillemet, une unité (5 km), une heure (16 h 25) ou un total (3 sur 7) ne
 *  passe jamais seul à la ligne, ni le petit mot après un trait d'union (« Écris-le », « moment-là », « est-ce »), ni la fin de
 *  « e-mail » : un U+2060, invisible, les retient. Et l'apostrophe prend sa forme de livre (« l’app »), comme partout sur l'iPhone. */
export const glue = (s: string): string =>
  s.replace(/ (?=[?!:;»%€])/g, "\u00a0").replace(/« /g, "«\u00a0").replace(/(\d) (?=(?:h|min|s|m|km|ha|pts?|°C|ans?)(?![a-zà-ÿ]))/g, "$1\u00a0").replace(/(\d\u00a0h) (?=\d\d(?!\d))/g, "$1\u00a0").replace(/(^|\s)sur (?=\d)/g, "$1sur\u00a0")
    .replace(/([a-zà-ÿ])-(?=(?:les?|la|moi|toi|lui|nous|vous|leur|en|y|ce|ci|là|je|tu|ils?|elles?|on)(?:[\s,;:!?»)…]|\.?$|\.\s))/gi, "$1-\u2060")
    .replace(/(^|[^a-zà-ÿ])(e)-(?=mails?(?:[\s,;:!?»)…]|\.?$|\.\s))/gi, "$1$2-\u2060")
    .replace(/([a-zà-ÿœ])'(?=[a-zà-ÿœ\d«])(?!\S*@)/gi, "$1’");

/** Le même texte, dit par VoiceOver : nos raccourcis en toutes lettres (« 3 / 7 » : 3 sur 7, « +25 pts » : 25 points), une virgule
 *  à la place du point du milieu, et sans le caractère invisible de glue. */
export const spoken = (s: string): string =>
  s.replace(/\u2060/g, "").replace(/(\d)[ \u00a0]?\/[ \u00a0]?(?=\d)/g, "$1 sur ").replace(/\+(?=\d[\d \u00a0\u202f]*pts?(?![a-zà-ÿ]))/g, "")
    .replace(/(\d[ \u00a0\u202f]?)pt(s?)(?![a-zà-ÿ])/g, "$1point$2").replace(/ · /g, ", ");

/** La largeur d'une lettre de la police de l'app (Onest, la plus grasse), pour une taille de 1 : par familles, arrondie vers le haut. */
const letter = (c: string): number =>
  c === "\u2060" ? 0 : "iîïjlI'’.,:;!|·()".includes(c) ? 0.34 : "frt1-/*\u00a0\u202f".includes(c) ? 0.53 : "mwMWœæŒÆ@%—…".includes(c) ? 1.02 : c > "\u2030" ? 1.4 : c === c.toLowerCase() ? 0.67 : 0.79;
/** La largeur du plus long morceau d'un texte que rien ne coupe (un mot, ou « faire ? » avec son espace insécable), pour des
 *  lettres de taille 1. Avec les plus grandes lettres de l'iPhone, l'app s'en sert pour ne jamais couper un mot au milieu. */
export const widest = (s: string): number =>
  glue(s).replace(/-(?![\u2060\d])/g, "- ").split(/[ \n]+/).reduce((n, x) => Math.max(n, [...x].reduce((m, c) => m + letter(c), 0)), 0);

/** Un nombre tiré d'un texte (FNV-1a) : le même sur tous les téléphones. */
export function draw(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Arrondi à 2 décimales (environ 1 km) : la seule précision qui part vers le serveur. */
export const round2 = (x: number) => Math.round(x * 100) / 100;
