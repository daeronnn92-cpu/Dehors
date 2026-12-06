// Les rêves du premier lancement : des hauts faits qui existent, visibles, sans Dehors+ ni saison.
import { describe, expect, it } from "vitest";
import * as core from "../src";

describe("rêves du premier lancement", () => {
  const state = core.fresh();
  const L = core.catalog({ state, now: Date.UTC(2026, 11, 7, 12), venues: [], plusOn: true, authOn: true, seasonPlusOK: false, secured: false });
  const byId = core.byIdOf(L);

  it("chaque rêve est un haut fait qui existe, une seule fois", () => {
    expect(core.DREAMS.length).toBeGreaterThanOrEqual(10);
    expect(new Set(core.DREAMS.map((d) => d.id)).size).toBe(core.DREAMS.length);
    core.DREAMS.forEach((d) => {
      const a = byId[d.id];
      expect(a, d.id).toBeTruthy();
      expect(!!(a.hidden || a.plus || a.season || a.legacy), d.id).toBe(false);
      expect(d.label.length, d.id).toBeLessThanOrEqual(18);
    });
  });

  it("ils vont dans la liste comme n'importe quel haut fait", () => {
    const S = core.fresh();
    core.DREAMS.slice(0, 3).forEach((d) => expect(core.listAdd(S, byId[d.id], 1)).toBe(true));
    expect(S.list.map((x) => x.id)).toEqual(core.DREAMS.slice(0, 3).map((d) => d.id));
    expect(core.dreamsTitle(S)).toBe("Ma liste de rêves");
    S.listName = "100 choses avant mes 30 ans";
    expect(core.dreamsTitle(S)).toBe("100 choses avant mes 30 ans");
  });
});
