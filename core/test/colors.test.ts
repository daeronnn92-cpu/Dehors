// Les couleurs de l'app (app/src/lib/theme.ts) : chaque couleur du profil se lit et se voit, en clair comme en sombre.
import { describe, expect, it } from "vitest";
import { applyScheme, C, contrast, readable, type Scheme } from "../../app/src/lib/theme";
import * as core from "../src";

const COLORS = [...core.COLORS, ...core.PLUS_COLORS];
const both: Scheme[] = ["dark", "light"];
/** Une couleur en partie transparente, posée sur une autre. */
function over(rgba: string, bg: string) {
  const [r, g, b, a] = rgba.match(/[\d.]+/g)!.map(Number), base = [1, 3, 5].map((i) => parseInt(bg.slice(i, i + 2), 16));
  return "#" + [r, g, b].map((v, i) => Math.round(v * a + base[i] * (1 - a)).toString(16).padStart(2, "0")).join("");
}

describe("la couleur du profil", () => {
  for (const s of both) for (const [name, color] of COLORS) {
    it(`${name}, en ${s === "light" ? "clair" : "sombre"}`, () => {
      applyScheme(s, color);
      // Un texte ou une icône à cette couleur, sur chaque fond ; un texte foncé posé dessus
      for (const bg of [C.bg, C.s1, C.s2]) expect(contrast(C.tint, bg), "texte sur " + bg).toBeGreaterThanOrEqual(4.45);
      expect(contrast(C.on, C.accent), "texte foncé dessus").toBeGreaterThanOrEqual(4.5);
      expect(contrast(over(C.on2, C.accent), C.accent), "petit texte dessus").toBeGreaterThanOrEqual(4.5);
      // Une barre se distingue de sa piste et de sa carte, un bord de sa page
      expect(contrast(C.mark, C.s3), "barre sur sa piste").toBeGreaterThanOrEqual(2.35);
      expect(contrast(C.mark, C.s1), "barre sur sa carte").toBeGreaterThanOrEqual(3);
      expect(contrast(C.mark, C.bg), "bord sur la page").toBeGreaterThanOrEqual(2.8);
    });
  }
  it("en sombre, elle reste telle quelle", () => {
    COLORS.forEach(([, c]) => { applyScheme("dark", c); expect([C.accent, C.tint, C.mark]).toEqual([c, c, c]); });
  });
});

describe("les autres couleurs", () => {
  for (const s of both) it("les gris et le rouge se lisent, en " + (s === "light" ? "clair" : "sombre"), () => {
    applyScheme(s);
    for (const bg of [C.bg, C.s1, C.s2]) for (const c of [C.ink, C.ink2, C.muted, C.faint, C.tab, C.err]) expect(contrast(c, bg), c + " sur " + bg).toBeGreaterThanOrEqual(4.5);
    expect(contrast("#FFFFFF", C.danger)).toBeGreaterThanOrEqual(4.5);
  });
  it("les deux textes posés sur une catégorie", () => {
    applyScheme("light");
    Object.entries(core.CAT_COL).forEach(([k, [c]]) => {
      expect(contrast(C.on, c), k).toBeGreaterThanOrEqual(4.5);
      expect(contrast(over(C.on2, c), c), k + ", petit texte").toBeGreaterThanOrEqual(4.5);
    });
  });
});

describe("readable", () => {
  it("ne touche pas une couleur déjà lisible, ni un texte qui n'est pas une couleur", () => {
    expect(readable("#161614", "#F4F3EF")).toBe("#161614");
    expect(readable("rgba(0,0,0,0.4)", "#F4F3EF")).toBe("rgba(0,0,0,0.4)");
  });
  it("un jaune devient presque noir, jamais kaki ; un gris reste gris", () => {
    expect(contrast(readable("#F3EF5C", "#E1DFD8"), "#E1DFD8")).toBeGreaterThanOrEqual(9);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(readable("#C9CED6", "#E1DFD8").slice(i, i + 2), 16));
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(24);
  });
});
