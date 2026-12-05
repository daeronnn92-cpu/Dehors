// Contre la triche : ce qui compte au classement, la limite sur l'honneur, et les jours dehors.
import { describe, expect, it } from "vitest";
import * as core from "../src";

const NOW = Date.UTC(2026, 11, 5, 14, 0);
function ctxOf(unlocked: Record<string, { at: number }> = {}): core.Ctx {
  const state = core.fresh();
  state.unlocked = unlocked;
  return { state, now: NOW, venues: [], plusOn: true, authOn: true, seasonPlusOK: true, secured: false };
}
const pts = (ids: string[], yt = 0) => {
  const ctx = ctxOf(Object.fromEntries(ids.map((id) => [id, { at: NOW - 864e5 }])));
  return core.boardPoints(core.catalog(ctx), ctx.state, yt);
};

describe("points du classement", () => {
  it("le GPS compte, l'honneur non", () => {
    expect(pts(["ville:Paris"])).toBe(10);
    expect(pts(["ville:Salzbourg", "pays:Autriche"])).toBe(25 + 50);
    expect(pts(["honneur:social:parents"])).toBe(0);
    expect(pts(["honneur:argent:1md", "ville:Paris"])).toBe(10);
  });

  it("Ma liste et les secrets qui comptent tout ne comptent pas", () => {
    expect(pts(["liste:n10", "liste:d10", "collection25", "mille", "rafale"])).toBe(0);
    expect(pts(["levetot", "noctambule"])).toBe(60);
  });

  it("un grand accomplissement compte seulement si tous ses critères sont prouvés", () => {
    const capitales = core.METAS.find((m) => m[0] === "capitales")!;
    const couronne = core.METAS.find((m) => m[0] === "couronne")!;
    const villes = capitales[6].length * 25 - 25 + 10; // Paris vaut 10, les autres capitales d'Europe 25
    expect(pts([...capitales[6], "meta:capitales"])).toBe(villes + core.TIER_PTS[capitales[5]]);
    expect(pts([...couronne[6], "meta:couronne"])).toBe(0);
  });

  it("les défis de saison sur l'honneur ou qui comptent tout ne comptent pas", () => {
    const key = core.seasonInfo(NOW).key;
    expect(pts(["saison:" + key + ":explo"])).toBe(25);
    expect(pts(["saison:" + key + ":chelem", "saison:" + key + ":noel", "saison:" + key + ":couronne"])).toBe(0);
  });

  it("YouTube compte quand la chaîne reliée a assez d'abonnés", () => {
    const ids = ["honneur:createurs:yt1k", "honneur:createurs:ytor", "honneur:createurs:ytmonet"];
    expect(pts(ids, 0)).toBe(0);
    expect(pts(ids, 5000)).toBe(50);
    expect(pts(ids, 1200000)).toBe(50 + 250);
    expect(core.ytEarned(1200000)).toEqual(["honneur:createurs:yt100", "honneur:createurs:yt1k", "honneur:createurs:yt10k", "honneur:createurs:ytargent", "honneur:createurs:ytor"]);
    expect(core.ytNeed("honneur:createurs:ytdiamant")).toBe(10000000);
    expect(core.ytNeed("honneur:createurs:ytmonet")).toBe(0);
  });
});

describe("3 validations sur l'honneur par jour", () => {
  it("compte celles d'aujourd'hui seulement", () => {
    const ctx = ctxOf({
      "honneur:social:parents": { at: NOW - 3600e3 },
      "honneur:food:marche": { at: NOW - 2 * 864e5 },
      "ville:Paris": { at: NOW - 60e3 },
      "honneur:createurs:ytor": { at: NOW - 60e3 },
    });
    const L = core.catalog(ctx);
    expect(core.honorToday(L, ctx.state, NOW)).toBe(2);
    // La chaîne YouTube prouve le Bouton or : ce n'est plus une validation sur l'honneur
    expect(core.honorToday(L, ctx.state, NOW, 1500000)).toBe(1);
    expect(core.HONOR_PER_DAY).toBe(3);
  });
});

describe("jours dehors", () => {
  it("un haut fait sur l'honneur ne compte pas comme un jour dehors, une ville oui", () => {
    const ctx = ctxOf();
    const L = core.catalog(ctx), ev: core.GameEvent[] = [];
    core.unlock("honneur:social:parents", L, ctx, ev);
    expect(ctx.state.days).toEqual([]);
    core.unlock("ville:Paris", L, ctx, ev);
    expect(ctx.state.days).toEqual([core.dayKey(NOW)]);
    expect(ev.map((e) => e.a.id)).toEqual(["honneur:social:parents", "ville:Paris"]);
  });
});
