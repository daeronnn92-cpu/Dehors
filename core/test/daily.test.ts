// Le défi du jour : une règle propre à l'app, sans équivalent dans la PWA.
import { describe, expect, it } from "vitest";
import * as core from "../src";

const DAY = new Date(2026, 11, 6, 9).getTime();
const H = 3600e3;

function setup(unlocked: [string, number][] = [], now = DAY) {
  const state = core.fresh();
  unlocked.forEach(([id, at]) => { state.unlocked[id] = { at }; });
  const ctx: core.Ctx = { state, now, venues: [], plusOn: true, authOn: true, seasonPlusOK: false, secured: false };
  return { S: state, L: core.catalog(ctx) };
}

describe("dailyPick", () => {
  it("le même défi pour tout le monde le même jour, à toute heure", () => {
    const a = setup(), b = setup([["ville:Paris", DAY - 48 * H]]);
    const pick = core.dailyPick(a.L, a.S, DAY);
    expect(pick).not.toBeNull();
    expect(core.dailyPick(b.L, b.S, DAY)?.id).toBe(pick!.id);
    expect(core.dailyPick(a.L, a.S, DAY + 12 * H)?.id).toBe(pick!.id);
  });
  it("un autre défi presque chaque jour", () => {
    const { L, S } = setup();
    const days = Array.from({ length: 14 }, (_, i) => core.dailyPick(L, S, DAY + i * 24 * H)!.id);
    expect(new Set(days).size).toBeGreaterThan(10);
  });
  it("un défi relevé aujourd'hui reste le défi du jour ; fait un autre jour, il laisse sa place", () => {
    const first = setup();
    const pick = core.dailyPick(first.L, first.S, DAY)!;
    const today = setup([[pick.id, DAY + H]], DAY + 2 * H);
    expect(core.dailyPick(today.L, today.S, DAY + 2 * H)?.id).toBe(pick.id);
    const before = setup([[pick.id, DAY - 30 * 24 * H]]);
    expect(core.dailyPick(before.L, before.S, DAY)?.id).not.toBe(pick.id);
  });
  it("« Un autre défi » donne un autre défi", () => {
    const { L, S } = setup();
    const ids = [0, 1, 2].map((n) => core.dailyPick(L, S, DAY, n)!.id);
    expect(new Set(ids).size).toBe(3);
  });
  it("seulement des défis faciles ou moyens sur l'honneur, faisables partout et sans attendre la météo", () => {
    const { L, S } = setup();
    const pool = core.dailyPool(L, S, DAY);
    expect(pool.length).toBeGreaterThan(60);
    for (const a of pool) {
      expect(a.honor).toBe(true);
      expect(a.tier).toBeGreaterThanOrEqual(1);
      expect(a.tier).toBeLessThanOrEqual(2);
      expect(core.DAILY_CATS).toContain(a.cat);
      expect(core.localCities(a.id)).toEqual([]);
      expect(a.hidden || a.plus || a.season).toBeFalsy();
    }
    const ids = pool.map((a) => a.id);
    for (const id of ["honneur:nature:pluie", "honneur:food:socca", "honneur:defis:roadtrip"]) expect(ids).not.toContain(id);
    expect(ids).toContain("honneur:sport:bowling");
  });
});
