// Le tout premier haut fait : fêté une seule fois, quelle que soit la façon de le gagner.
import { describe, expect, it } from "vitest";
import * as core from "../src";

const NOW = new Date(2026, 11, 28, 15, 0).getTime();
const ctxOf = (S: core.State, now = NOW): core.Ctx => ({ state: S, now, venues: [], plusOn: true, authOn: true, seasonPlusOK: false, secured: false });
const go = (S: core.State, latitude: number, longitude: number) => core.checkin(ctxOf(S), { latitude, longitude, accuracy: 10 }).events;
const byId = core.byIdOf(core.catalog(ctxOf(core.fresh())));

describe("le tout premier haut fait", () => {
  it("un compte tout neuf est nouveau, même avec des rêves et un e-mail", () => {
    const S = core.fresh();
    expect(core.isNew(S)).toBe(true);
    S.list.push({ t: "Voir une aurore", at: 1 });
    S.unlocked = { coffre: { at: 1 }, "liste:n10": { at: 1 } };
    expect(core.isNew(S)).toBe(true);
    S.unlocked["honneur:sport:5km"] = { at: 1 };
    expect(core.isNew(S)).toBe(false);
  });

  it("n'importe où sur Terre, la première position en donne au moins un", () => {
    for (let lat = -85; lat <= 85; lat += 17) for (let lng = -175; lng <= 175; lng += 35) {
      const S = core.fresh(), ev = go(S, lat, lng);
      expect(core.firstWins(S, ev).length, lat + "," + lng).toBeGreaterThan(0);
      expect(core.isNew(S)).toBe(false);
    }
  });

  it("à Marseille, tout ce qui est gagné se fête ensemble ; ensuite, plus jamais", () => {
    const S = core.fresh(), ev = go(S, 43.2965, 5.3698), won = core.firstWins(S, ev);
    expect(won[0].id).toBe("ville:Marseille");
    expect(won.map((a) => a.id)).toEqual(expect.arrayContaining(["pays:France", "villes:1"]));
    expect(core.firstWins(S, go(S, 48.8566, 2.3522))).toEqual([]);
    expect(core.firstWins(S, [])).toEqual([]);
  });

  it("dans un village, c'est « Hors des sentiers battus »", () => {
    const S = core.fresh();
    expect(core.firstWins(S, go(S, 45.9566, 2.1686)).map((a) => a.id)).toEqual(["offmap"]);
  });

  it("en photo ou sur l'honneur aussi, mais pas pour l'e-mail ni la liste", () => {
    const S = core.fresh(), won = (id: string): core.GameEvent[] => { S.unlocked[id] = { at: NOW }; return [{ type: "unlock", a: byId[id] }]; };
    expect(core.firstWins(S, won("coffre"))).toEqual([]);
    expect(core.firstWins(S, won("liste:n10"))).toEqual([]);
    expect(core.firstWins(S, won("honneur:culture:musee")).map((a) => a.id)).toEqual(["honneur:culture:musee"]);
    expect(core.firstWins(S, won("honneur:sport:5km"))).toEqual([]);
  });

  it("retrouver son compte ne le refête pas", () => {
    const S = core.fresh(), old = core.fresh();
    go(old, 43.2965, 5.3698);
    core.merge(S, JSON.parse(JSON.stringify(old)));
    expect(core.firstWins(S, go(S, 48.8566, 2.3522))).toEqual([]);
  });
});
