// D'où viennent les points : prouvés (classement), sur l'honneur (dont les défis du jour) et bonus.
import { describe, expect, it } from "vitest";
import * as core from "../src";

const NOW = Date.UTC(2026, 11, 7, 14, 0);
function setup(ids: string[], daily: Record<string, core.DailyDone> = {}) {
  const state = core.fresh();
  state.unlocked = Object.fromEntries(ids.map((id) => [id, { at: NOW - 3600e3 }]));
  state.daily = daily;
  const ctx: core.Ctx = { state, now: NOW, venues: [], plusOn: true, authOn: true, seasonPlusOK: true, secured: false };
  const L = core.catalog(ctx);
  const pt = (id: string) => L.find((a) => a.id === id)!.pts;
  return { L, S: state, ctx, pt };
}

describe("d'où viennent les points", () => {
  it("sépare les lieux, le téléphone, l'honneur et les bonus", () => {
    const { L, S, ctx, pt } = setup(["ville:Paris", "pays:France", "tel:lever", "levetot", "honneur:sport:bowling", "liste:n10"]);
    const b = core.pointsBreakdown(L, S);
    expect(b.places).toBe(pt("ville:Paris") + pt("pays:France"));
    expect(b.phone).toBe(pt("tel:lever"));
    expect(b.more).toBe(pt("levetot"));
    expect(b.honor).toBe(pt("honneur:sport:bowling"));
    expect(b.other).toBe(pt("liste:n10"));
    expect(b.proven).toBe(core.boardPoints(L, S));
    expect(b.total).toBe(core.totals(L, ctx).pts);
  });

  it("un palier YouTube prouvé par la chaîne passe dans les prouvés", () => {
    const { L, S, pt } = setup(["honneur:createurs:ytor"]);
    expect(core.pointsBreakdown(L, S).honor).toBe(pt("honneur:createurs:ytor"));
    const b = core.pointsBreakdown(L, S, 2_000_000);
    expect(b.honor).toBe(0);
    expect(b.more).toBe(pt("honneur:createurs:ytor"));
  });

  it("compte les défis du jour relevés, une fois chacun, s'ils sont débloqués", () => {
    const { L, S, pt } = setup(["honneur:sport:bowling", "honneur:food:pique"], {
      "2026-12-05": { id: "honneur:sport:bowling", at: NOW - 2 * 864e5 },
      "2026-12-06": { id: "honneur:sport:bowling", at: NOW - 864e5 },
      "2026-12-07": { id: "honneur:social:karaoke", at: NOW },
    });
    const b = core.pointsBreakdown(L, S);
    expect(b.daily).toEqual({ n: 1, pts: pt("honneur:sport:bowling") });
    expect(b.honor).toBe(pt("honneur:sport:bowling") + pt("honneur:food:pique"));
  });

  it("les parts font toujours le total, quoi qu'on ait débloqué", () => {
    const { L } = setup([]);
    for (let k = 1; k <= 7; k++) {
      const ids = L.filter((_, i) => i % k === 0).map((a) => a.id);
      const { L: L2, S, ctx } = setup(ids);
      const b = core.pointsBreakdown(L2, S);
      expect(b.places + b.phone + b.more).toBe(b.proven);
      expect(b.proven + b.honor + b.other).toBe(b.total);
      expect(b.proven).toBe(core.boardPoints(L2, S));
      expect(b.total).toBe(core.totals(L2, ctx).pts);
    }
  });
});
