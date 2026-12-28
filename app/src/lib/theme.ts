// Les couleurs et la typographie de Dehors, reprises de la PWA : thème sombre et thème clair,
// plus la couleur choisie dans le profil (accent, tint).
// C est l'objet lu partout. applyScheme() y recopie la palette choisie ; la racine (_layout.tsx) redessine alors
// toute l'app (lib/appearance.tsx garde le choix Auto / Clair / Sombre).

export type Scheme = "light" | "dark";

const DARK = {
  bg: "#000000",
  s1: "#121212",
  s2: "#1D1D1C",
  s3: "#2C2C2A",
  line: "rgba(255,255,255,0.07)",
  /** Un trait un peu plus marqué (bord des champs). */
  line2: "rgba(255,255,255,0.12)",
  ink: "#F5F5F2",
  ink2: "#E6E6E2",
  muted: "#A9A9A4",
  faint: "#8F8F8A",
  /** Le texte posé sur une couleur (jaune, catégories) : toujours foncé. */
  on: "#0A0A0A",
  /** Le petit texte posé sur une couleur (« 12/78 », « pts ») : un peu plus doux, 4,5 même sur le bleu. */
  on2: "rgba(10,10,10,0.86)",
  /** Le jaune citron des fonds (boutons, médailles, barres). */
  lemon: "#F3EF5C",
  /** La couleur choisie dans le profil : fonds des boutons et des pastilles (texte foncé posé dessus). */
  accent: "#C8B8F6",
  /** La même couleur pour les textes et les icônes : telle quelle sur fond sombre, plus foncée sur fond clair (lisible). */
  tint: "#C8B8F6",
  /** Et pour ce qui se dessine sans texte dessus : barres, interrupteurs, bords. Sur fond clair, un pastel ne s'y verrait pas. */
  mark: "#C8B8F6",
  /** Deux couleurs de confettis, qui se voient sur le fond : blanc et citron en sombre, orange et jaune d'or en clair. */
  party: "#FFFFFF",
  partyYellow: "#F3EF5C",
  err: "#FF8A7A",
  /** Le rouge des boutons qui suppriment (texte blanc posé dessus, contraste 5). */
  danger: "#D32F2F",
  blue: "#5B7CF6",
  /** Les points sur l'honneur (carte « D'où viennent tes points »). */
  honor: "#8FB4FF",
  tab: "#9A9A95",
  /** Une petite barre éteinte (photos d'un lieu) : on la voit, sans la confondre avec celle qui est allumée. */
  off: "#4A4A47",
  /** Les panneaux posés sur la carte. */
  float: "rgba(30,30,29,0.97)",
  /** Le fond des puces (filtres). */
  chip: "rgba(18,18,18,0.96)",
};

const LIGHT: typeof DARK = {
  bg: "#E7E5DF",
  s1: "#F4F3EF",
  s2: "#E1DFD8",
  s3: "#D3D0C8",
  line: "rgba(0,0,0,0.07)",
  line2: "rgba(0,0,0,0.13)",
  ink: "#161614",
  ink2: "#2A2A27",
  muted: "#57554F",
  faint: "#62605A",
  on: "#0A0A0A",
  on2: "rgba(10,10,10,0.86)",
  lemon: "#F3EF5C",
  accent: "#C8B8F6",
  tint: "#C8B8F6",
  mark: "#C8B8F6",
  party: "#F27A3D",
  partyYellow: "#F2B705",
  err: "#B3261E",
  danger: "#D32F2F",
  blue: "#5B7CF6",
  honor: "#8FB4FF",
  tab: "#5F5D56",
  off: "#A6A39A",
  float: "rgba(247,246,242,0.97)",
  chip: "rgba(244,243,239,0.96)",
};

export const C = { ...DARK };
export let scheme: Scheme = "dark";

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c: number[]) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();
const lin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const gam = (v: number) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const lum = (c: number[]) => { const [r, g, b] = c.map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** Le contraste entre deux couleurs (« #RRGGBB »), de 1 à 21. Un texte en demande 4,5. */
export const contrast = (a: string, b: string) => { const x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

// OKLab : la clarté, la vivacité et la teinte d'une couleur, séparées comme l'œil les voit (Björn Ottosson, 2020)
function toLch(c: number[]) {
  const [r, g, b] = c.map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, C: Math.hypot(A, B), h: Math.atan2(B, A) };
}
/** null : trop vive pour un écran. */
function fromLch(L: number, C: number, h: number): number[] | null {
  const A = C * Math.cos(h), B = C * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const c = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return c.some((v) => v < -0.0005 || v > 1.0005) ? null : c.map((v) => gam(Math.min(1, Math.max(0, v))));
}
/** Cherche entre a (bon) et b (pas bon) la limite, en 14 essais. */
function edge(a: number, b: number, ok: (x: number) => boolean) {
  for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (ok(m)) a = m; else b = m; }
  return a;
}

const done = new Map<string, string>();
/**
 * La même teinte, plus foncée, juste ce qu'il faut pour se voir sur un fond clair (contraste `min`). Un pastel devient plus
 * vif en fonçant, sinon il tourne au gris ; un jaune tournerait au kaki, alors il va jusqu'au presque noir.
 */
export function readable(color: string, bg: string, min = 4.5) {
  if (!/^#[0-9a-f]{6}$/i.test(color) || contrast(color, bg) >= min) return color;
  const key = color + bg + min, known = done.get(key);
  if (known) return known;
  const { L, C, h } = toLch(rgb(color)), deg = ((h * 180) / Math.PI + 360) % 360, yellow = deg > 80 && deg < 125 && C > 0.08;
  const want = yellow ? Math.max(9, min) : min, vivid = yellow ? 0.05 : Math.max(C, Math.min(0.15, C * 1.9));
  const at = (l: number) => hex(fromLch(l, edge(0, vivid, (q) => !!fromLch(l, q, h)), h) || [0, 0, 0]);
  const out = at(edge(0, L, (l) => contrast(at(l), bg) >= want));
  done.set(key, out);
  return out;
}

/** Met la palette du thème et la couleur du profil dans C. */
export function applyScheme(s: Scheme, color = "#C8B8F6") {
  scheme = s;
  Object.assign(C, s === "light" ? LIGHT : DARK);
  C.accent = color;
  C.tint = s === "light" ? readable(color, C.s2) : color;
  // 2,4 sur la piste d'une barre, donc plus de 3 sur sa carte ; le nombre est toujours écrit à côté
  C.mark = s === "light" ? readable(color, C.s3, 2.4) : color;
}

export const F = {
  regular: "Onest_400Regular",
  medium: "Onest_500Medium",
  semibold: "Onest_600SemiBold",
  bold: "Onest_700Bold",
  black: "Onest_800ExtraBold",
};

export const R = { card: 24, field: 16, pill: 999 };
