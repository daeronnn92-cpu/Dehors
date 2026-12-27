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

describe("dailyPlace (défi prouvé par GPS)", () => {
  const PORT = { lat: 43.2951, lng: 5.374 };
  const at = (lat: number, lng: number, unlocked: [string, number][] = [], now = DAY) => {
    const g = setup(unlocked, now);
    g.S.checkins.push({ city: null, lat, lng, at: now - 60e3 });
    return { S: g.S, byId: core.byIdOf(g.L) };
  };
  const spot = (qid: string, dLat: number, tier: number): core.Spot => ({
    qid, name: "Lieu " + qid, lat: PORT.lat + dLat, lng: PORT.lng, cat: "culture", tier, r: 150, kind: "musée", city: "Marseille", fr: "", en: "", img: "", descr: "", com: "" });
  const around = (l: core.Spot[]) => l.map((s) => ({ a: core.spotAch(s), lat: s.lat, lng: s.lng }));

  it("rien sans position, ni loin de tout", () => {
    const g = setup();
    expect(core.dailyPlace(g.S, core.byIdOf(g.L), DAY)).toBeNull();
    const far = at(40, -40);
    expect(core.dailyPlace(far.S, far.byId, DAY)).toBeNull();
  });
  it("un lieu Facile ou Moyen à moins de 3 km, jamais une ville ni un lieu difficile", () => {
    const { S, byId } = at(PORT.lat, PORT.lng), l = around([spot("Q1", 0.002, 3), spot("Q2", 0.004, 1), spot("Q3", 0.05, 1)]);
    for (let i = 0; i < 20; i++) {
      const r = core.dailyPlace(S, byId, DAY + i * 24 * H, l)!;
      expect(r.a.id).toMatch(/^(site|spot):/);
      expect(r.a.tier).toBeLessThanOrEqual(2);
      expect(r.d!).toBeLessThanOrEqual(core.DAILY_KM);
      expect(["spot:Q1", "spot:Q3"]).not.toContain(r.a.id);
      expect(core.proven(r.a, byId)).toBe(true);
    }
  });
  it("change selon les jours", () => {
    const { S, byId } = at(PORT.lat, PORT.lng), l = around([1, 2, 3, 4, 5].map((n) => spot("Q" + n, 0.001 * n, 1)));
    expect(new Set(Array.from({ length: 12 }, (_, i) => core.dailyPlace(S, byId, DAY + i * 24 * H, l)!.a.id)).size).toBeGreaterThan(2);
  });
  it("le lieu choisi reste le même quand on marche, une fois gagné, mais pas après un voyage ni le lendemain", () => {
    const s = spot("Q9", 0.02, 2), key = "spot:Q9";
    const near = at(PORT.lat - 0.02, PORT.lng), ids = { ...near.byId, [key]: core.spotAch(s) };
    expect(core.dailyPlace(near.S, ids, DAY, [], key)!.a.id).toBe(key);
    const paris = at(48.8566, 2.3522);
    expect(core.dailyPlace(paris.S, { ...paris.byId, [key]: core.spotAch(s) }, DAY, [], key)?.a.id).not.toBe(key);
    const won = at(PORT.lat, PORT.lng, [[key, DAY]]);
    expect(core.dailyPlace(won.S, { ...won.byId, [key]: core.spotAch(s) }, DAY + H, [], key)!.a.id).toBe(key);
    expect(core.dailyPlace(won.S, { ...won.byId, [key]: core.spotAch(s) }, DAY + 24 * H, [], key)?.a.id).not.toBe(key);
  });
});
