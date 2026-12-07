// Les couleurs et la typographie de Dehors, reprises de la PWA : thème sombre et thème clair.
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
  muted: "#9C9C97",
  faint: "#64645F",
  /** Le texte posé sur une couleur (jaune, catégories) : toujours foncé. */
  on: "#0A0A0A",
  /** Le jaune citron des fonds (boutons, médailles, barres). */
  lemon: "#F3EF5C",
  /** Le jaune des textes et des icônes : le citron sur fond sombre, un or foncé sur fond clair (lisible). */
  gold: "#F3EF5C",
  err: "#FF8A7A",
  blue: "#5B7CF6",
  /** Les points sur l'honneur (carte « D'où viennent tes points »). */
  honor: "#8FB4FF",
  tab: "#8C8C87",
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
  muted: "#6E6C66",
  faint: "#9C9A93",
  on: "#0A0A0A",
  lemon: "#F3EF5C",
  gold: "#857300",
  err: "#B3261E",
  blue: "#5B7CF6",
  honor: "#8FB4FF",
  tab: "#8A877F",
  float: "rgba(247,246,242,0.97)",
  bar: "rgba(231,229,223,0.94)",
  chip: "rgba(244,243,239,0.96)",
};

export const C = { ...DARK };
export let scheme: Scheme = "dark";

/** Met la palette du thème dans C. */
export function applyScheme(s: Scheme) {
  scheme = s;
  Object.assign(C, s === "light" ? LIGHT : DARK);
}

export const F = {
  regular: "Onest_400Regular",
  medium: "Onest_500Medium",
  semibold: "Onest_600SemiBold",
  bold: "Onest_700Bold",
  black: "Onest_800ExtraBold",
};

export const R = { card: 24, field: 16, pill: 999 };
