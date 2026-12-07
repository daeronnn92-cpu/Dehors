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

// Le moment « Rêve réalisé » : depuis quand le rêve attendait, et le prochain haut fait de la liste (heure de Paris).
describe("rêve réalisé", () => {
  const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();
  const done = at(2026, 12, 7, 21, 30);

  it("dit 1er, puis 2e, 10e", () => {
    expect([1, 2, 3, 10].map(core.ordinal)).toEqual(["1er", "2e", "3e", "10e"]);
  });

  it("compte en jours du calendrier, puis en semaines, en mois et en années", () => {
    expect(core.dreamSince(at(2026, 12, 7, 8), done)).toBe("Noté et réalisé le même jour.");
    expect(core.dreamSince(at(2026, 12, 6, 23, 50), at(2026, 12, 7, 0, 10))).toBe("Tu l'avais noté hier. Aujourd'hui, c'est fait.");
    expect(core.dreamSince(at(2026, 11, 25), done)).toBe("Tu l'avais noté il y a 12 jours. Aujourd'hui, c'est fait.");
    expect(core.dreamSince(at(2026, 11, 24), done)).toBe("Tu l'avais noté il y a 13 jours. Aujourd'hui, c'est fait.");
    expect(core.dreamSince(at(2026, 11, 23), done)).toBe("Tu l'avais noté il y a 2 semaines. Aujourd'hui, c'est fait.");
    expect(core.dreamSince(at(2026, 10, 9), done)).toBe("Tu l'avais noté il y a 8 semaines. Aujourd'hui, c'est fait.");
    expect(core.dreamSince(at(2026, 10, 8), done)).toBe("Tu l'avais noté il y a 1 mois. Aujourd'hui, c'est fait.");
    expect(core.dreamSince(at(2026, 3, 28), done)).toBe("Tu l'avais noté il y a 8 mois. Aujourd'hui, c'est fait.");
    expect(core.dreamSince(at(2025, 11, 1), done)).toBe("Tu l'avais noté il y a 1 an. Aujourd'hui, c'est fait.");
    expect(core.dreamSince(at(2023, 6, 1), done)).toBe("Tu l'avais noté il y a 3 ans. Aujourd'hui, c'est fait.");
  });

  it("ne se trompe pas au changement d'heure", () => {
    // Fin de l'heure d'été le 25 octobre 2026 : 49 heures, mais deux jours du calendrier
    expect(core.dreamSince(at(2026, 10, 24, 12), at(2026, 10, 26, 12))).toBe("Tu l'avais noté il y a 2 jours. Aujourd'hui, c'est fait.");
    expect(core.dreamSince(at(2026, 3, 28, 23, 30), at(2026, 3, 29, 0, 30))).toBe("Tu l'avais noté hier. Aujourd'hui, c'est fait.");
  });

  it("se tait quand on ne sait pas quand le rêve a été noté", () => {
    expect(core.dreamSince(0, done)).toBeNull();
    expect(core.dreamSince(NaN, done)).toBeNull();
    expect(core.dreamSince(done + 60e3, done)).toBeNull();
  });

  it("vise « Coché ! », puis « Cent choses », et oublie ceux déjà gagnés", () => {
    const S = core.fresh();
    const L = core.catalog({ state: S, now: done, venues: [], plusOn: true, authOn: true, seasonPlusOK: false, secured: false });
    const byId = core.byIdOf(L);
    expect(core.dreamGoal(3, byId, {})).toEqual({ id: "liste:d10", title: byId["liste:d10"].title, left: 7 });
    expect(core.dreamGoal(9, byId, {})?.left).toBe(1);
    expect(core.dreamGoal(10, byId, { "liste:d10": { at: 1 } })).toEqual({ id: "liste:d100", title: byId["liste:d100"].title, left: 90 });
    // Coché ! déjà gagné, puis des lignes supprimées : on ne le vise plus
    expect(core.dreamGoal(4, byId, { "liste:d10": { at: 1 } })?.id).toBe("liste:d100");
    expect(core.dreamGoal(120, byId, { "liste:d10": { at: 1 } })).toBeNull();
    expect(core.dreamGoal(40, byId, { "liste:d10": { at: 1 }, "liste:d100": { at: 2 } })).toBeNull();
  });
});
