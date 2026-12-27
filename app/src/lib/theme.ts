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
  /** Le jaune citron des fonds (boutons, médailles, barres). */
  lemon: "#F3EF5C",
  /** La couleur choisie dans le profil : fonds des boutons, interrupteurs, barres (texte foncé posé dessus). */
  accent: "#C8B8F6",
  /** La même couleur pour les textes et les icônes : telle quelle sur fond sombre, assombrie sur fond clair (lisible). */
  tint: "#C8B8F6",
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
  /** La barre du bas d'une fiche, posée sur le contenu. */
  bar: "rgba(0,0,0,0.92)",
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
  lemon: "#F3EF5C",
  accent: "#C8B8F6",
  tint: "#C8B8F6",
  party: "#F27A3D",
  partyYellow: "#F2B705",
  err: "#B3261E",
  danger: "#D32F2F",
  blue: "#5B7CF6",
  honor: "#8FB4FF",
  tab: "#5F5D56",
  off: "#A6A39A",
  float: "rgba(247,246,242,0.97)",
  bar: "rgba(231,229,223,0.94)",
  chip: "rgba(244,243,239,0.96)",
};

export const C = { ...DARK };
export let scheme: Scheme = "dark";

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (c: number[]) => {
  const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const hex = (c: number[]) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();

/** La couleur du profil, assombrie juste ce qu'il faut pour se lire sur le fond (contraste 4,5 au moins). */
export function readable(color: string, bg: string) {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  const lb = lum(rgb(bg));
  let c = rgb(color);
  for (let i = 0; i < 20 && (lb + 0.05) / (lum(c) + 0.05) < 4.5; i++) c = c.map((v) => v * 0.9);
  return hex(c);
}

/** Met la palette du thème et la couleur du profil dans C. */
export function applyScheme(s: Scheme, color = "#C8B8F6") {
  scheme = s;
  Object.assign(C, s === "light" ? LIGHT : DARK);
  C.accent = color;
  C.tint = s === "light" ? readable(color, C.s2) : color;
}

export const F = {
  regular: "Onest_400Regular",
  medium: "Onest_500Medium",
  semibold: "Onest_600SemiBold",
  bold: "Onest_700Bold",
  black: "Onest_800ExtraBold",
};

export const R = { card: 24, field: 16, pill: 999 };
