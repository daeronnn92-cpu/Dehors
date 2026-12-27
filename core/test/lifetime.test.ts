// Le nombre de hauts faits montré au joueur ne baisse jamais, même quand la saison change.
import { describe, expect, it } from "vitest";
import * as core from "../src";

const AUTUMN = Date.UTC(2026, 11, 20, 12), WINTER = Date.UTC(2026, 11, 27, 12);
const IDS = ["ville:Paris", "pays:France", "honneur:food:croissant",
  "saison:automne-2026:assidu", "saison:automne-2026:explo", "saison:automne-2026:p_jours"];
function at(now: number, ids = IDS) {
  const state = core.fresh();
  state.unlocked = Object.fromEntries(ids.map((id) => [id, { at: AUTUMN - 3600e3 }]));
  const ctx: core.Ctx = { state, now, venues: [], plusOn: true, authOn: true, seasonPlusOK: false, secured: false };
  const L = core.catalog(ctx);
  return { old: core.totals(L, ctx), all: core.lifetimeTotals(L, ctx) };
}

describe("les totaux montrés au joueur", () => {
  it("gardent les défis des saisons passées", () => {
    const a = at(AUTUMN), w = at(WINTER);
    expect(a.all.got).toBe(IDS.length);
    expect(w.all.got).toBe(IDS.length); // l'hiver a commencé : rien n'est retiré
    expect(w.old.got).toBe(IDS.length - 3); // le calcul d'avant en oubliait 3
    expect(w.all.pts).toBe(a.all.pts);
  });

  it("comptent ces défis aussi dans le nombre à débloquer", () => {
    const w = at(WINTER);
    expect(w.all.total).toBe(w.old.total + 3);
    expect(w.all.pct).toBe(Math.floor((w.all.got / w.all.total) * 100));
  });

  it("ne changent rien sans saison passée", () => {
    const w = at(WINTER, ["ville:Paris"]);
    expect(w.all).toEqual(w.old);
  });
});
