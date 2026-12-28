// Avec les plus grandes lettres de l'iPhone, l'app rapetisse un mot trop long au lieu de le couper au milieu (T, dans ui.tsx). Il
// faut pour ça que la largeur estimée ne soit jamais plus petite que la vraie : on la compare ici au fichier de la police.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as core from "../src";

/** La largeur de chaque lettre, lue dans le fichier de la police (tables cmap et hmtx), pour une taille de 1. */
function widths(file: string): (c: string) => number {
  const b = readFileSync(new URL("../../app/node_modules/@expo-google-fonts/onest/" + file, import.meta.url)), t: Record<string, number> = {};
  for (let i = 0; i < b.readUInt16BE(4); i++) t[b.toString("latin1", 12 + i * 16, 16 + i * 16)] = b.readUInt32BE(20 + i * 16);
  const em = b.readUInt16BE(t.head + 18), last = b.readUInt16BE(t.hhea + 34) - 1;
  let f = 0;
  for (let i = 0; i < b.readUInt16BE(t.cmap + 2); i++) { const o = t.cmap + b.readUInt32BE(t.cmap + 8 + i * 8); if (b.readUInt16BE(o) === 4) f = o; }
  const n = b.readUInt16BE(f + 6) / 2, end = f + 14, start = end + n * 2 + 2, delta = start + n * 2, range = delta + n * 2;
  return (ch) => {
    const c = ch.codePointAt(0)!;
    let i = 0;
    while (i < n && c > b.readUInt16BE(end + i * 2)) i++;
    const s = i < n ? b.readUInt16BE(start + i * 2) : Infinity, r = i < n ? b.readUInt16BE(range + i * 2) : 0;
    if (c < s) return 0; // pas dans la police (emoji) : l'iPhone prend la sienne
    const g = r ? b.readUInt16BE(range + i * 2 + r + (c - s) * 2) : c;
    return b.readUInt16BE(t.hmtx + Math.min((g + (r && !g ? 0 : b.readInt16BE(delta + i * 2))) & 0xffff, last) * 4) / em;
  };
}
const FONTS = ["400Regular/Onest_400Regular.ttf", "500Medium/Onest_500Medium.ttf", "600SemiBold/Onest_600SemiBold.ttf", "700Bold/Onest_700Bold.ttf", "800ExtraBold/Onest_800ExtraBold.ttf"].map(widths);
const real = (word: string) => Math.max(...FONTS.map((w) => [...word].reduce((n, c) => n + (c === "\u2060" ? 0 : w(c)), 0)));

const DAYS = [Date.UTC(2026, 11, 28, 12), Date.UTC(2027, 3, 15, 12), Date.UTC(2027, 6, 15, 12), Date.UTC(2027, 9, 15, 12)];
const L = DAYS.flatMap((now) => core.catalog({ state: core.fresh(), now, venues: [], plusOn: true, authOn: true, seasonPlusOK: true, secured: false }));
const texts = [...new Set(L.flatMap((a) => [a.title, a.desc]))];

describe("la largeur du plus long mot", () => {
  it("n'est jamais plus petite que la vraie, pour tous les hauts faits et les lettres de la police", () => {
    expect(real("Thessalonique")).toBeGreaterThan(6);
    for (const c of "abcdefghijklmnopqrstuvwxyzàâäçéèêëîïôöùûüœæABCDEFGHIJKLMNOPQRSTUVWXYZÀÂÇÉÈÊËÎÔ0123456789’'+/.,:;!?()%€@*«»·…—")
      expect(core.widest("a" + c + "a"), c).toBeGreaterThanOrEqual(real("a" + c + "a"));
    for (const t of texts)
      for (const word of core.glue(t).split(/[ -]/)) expect(core.widest(t), word + " | " + t).toBeGreaterThanOrEqual(real(word));
  });

  it("ne rapetisse pas pour rien : au plus un tiers de trop", () => {
    for (const t of texts) {
      const w = Math.max(...core.glue(t).replace(/-(?!\u2060)/g, "- ").split(/ /).map(real));
      if (w > 3) expect(core.widest(t) / w, t).toBeLessThan(1.34);
    }
  });

  it("compte ensemble ce qu'une espace insécable retient, et coupe au trait d'union", () => {
    expect(core.widest("faire ?")).toBeGreaterThan(core.widest("faire"));
    expect(core.widest("Saint-Jacques-de-Compostelle")).toBeCloseTo(core.widest("Compostelle"), 5);
    expect(core.widest("")).toBe(0);
  });
});
