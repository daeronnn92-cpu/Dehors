import { describe, expect, it } from "vitest";
import * as core from "../src";

const NOW = new Date(2026, 11, 28, 15, 0).getTime();
const HERE = { lat: 43.3, lng: 5.38 };
const M = 1 / 111195; // un mètre, en degrés de latitude
const spot = (qid: string, meters: number, r = 150): core.Spot => ({
  qid, name: "Lieu " + qid, lat: HERE.lat + meters * M, lng: HERE.lng, cat: "culture", tier: 1, r, kind: "musée", city: "Marseille", fr: "", en: "", img: "", descr: "", com: "" });
const state = (ids: string[] = []) => { const S = core.fresh(); ids.forEach((id) => { S.unlocked[id] = { at: NOW - 864e5 }; }); return S; };
const ctxOf = (S: core.State, now = NOW): core.Ctx => ({ state: S, now, venues: [], plusOn: true, authOn: true, seasonPlusOK: false, secured: false });
const at = (meters: number, accuracy = 10): core.Coords => ({ latitude: HERE.lat + meters * M, longitude: HERE.lng, accuracy });
const MRS = ["ville:Marseille", "pays:France", ...core.SITES.map((x) => "site:" + x[0])];
const ids = (ev: core.GameEvent[]) => ev.map((e) => e.a.id);

describe("combien de temps chercher la position", () => {
  const fix = (accuracy: number | null, altitudeAccuracy: number | null = 5): core.Coords => ({ latitude: 1, longitude: 1, accuracy, altitudeAccuracy });
  it("une position précise suffit tout de suite ; sans altitude, on lui laisse 2,5 s", () => {
    expect(core.goodFix(fix(12), 0)).toBe(true);
    expect(core.goodFix(fix(12, -1), 0)).toBe(false);
    expect(core.goodFix(fix(12, -1), 2500)).toBe(true);
  });
  it("puis on devient moins exigeant", () => {
    expect(core.goodFix(fix(120), 3000)).toBe(false);
    expect(core.goodFix(fix(120), 5000)).toBe(true);
    expect(core.goodFix(fix(900), 11000)).toBe(false);
    expect(core.goodFix(fix(900), 12000)).toBe(true);
  });
  it("une position invalide ne compte jamais, une position approximative suffit d'emblée", () => {
    expect(core.goodFix(fix(-1), 60000)).toBe(false);
    expect(core.goodFix(fix(null), 60000)).toBe(false);
    expect(core.goodFix(fix(4000), 0, true)).toBe(true);
  });
  it("on n'abandonne pas avant d'avoir accepté n'importe quelle position", () => {
    expect(core.goodFix(fix(5000), core.GIVE_UP_MS)).toBe(true);
  });
});

describe("dire que la position est trop vague", () => {
  const S = () => state(MRS);
  it("rien si un lieu vient d'être gagné, même avec une position vague", () => {
    const s = S(), c = at(100, 400), r = core.checkin(ctxOf(s), c, { nearSpots: [spot("Q1", 0), spot("Q2", 600)] });
    expect(ids(r.events)).toContain("spot:Q1");
    expect(core.vagueMiss(s, c, [spot("Q1", 0), spot("Q2", 600)], r.events)).toBeNull();
  });
  it("un lieu a pu être manqué : on dit à combien près, et quoi faire", () => {
    const m = core.vagueMiss(S(), at(500, 400), [spot("Q1", 0)], [])!;
    expect(m.why).toBe("weak");
    expect(m.text).toContain("à 400 m près");
    expect(m.settings).toBe(false);
  });
  it("rien si aucun lieu à débloquer n'est à portée, ou si la position est assez précise", () => {
    expect(core.vagueMiss(S(), at(5000, 400), [spot("Q1", 0)], [])).toBeNull();
    expect(core.vagueMiss(state([...MRS, "spot:Q1"]), at(500, 400), [spot("Q1", 0)], [])).toBeNull();
    expect(core.vagueMiss(S(), at(400, 150), [spot("Q1", 0)], [])).toBeNull();
  });
  it("« Position exacte » coupée : les Réglages, même quand la ville vient d'être gagnée", () => {
    const s = core.fresh(), c = at(0, 4000), r = core.checkin(ctxOf(s), c, {});
    expect(ids(r.events)).toContain("ville:Marseille");
    const m = core.vagueMiss(s, c, [], r.events, true)!;
    expect(m.why).toBe("coarse");
    expect(m.settings).toBe(true);
  });
  it("chaque message dit quoi faire, sans reproche ni jargon", () => {
    (["refused", "denied", "off", "coarse", "weak", "none", "offline"] as core.MissWhy[]).forEach((why) => {
      const m = core.missOf(why, 800);
      expect(m.why).toBe(why);
      expect(m.text.length).toBeLessThan(190);
      expect(m.text).not.toMatch(/erreur|échec|GPS|autorisation|undefined/i);
    });
    // « Ouvrir les Réglages » mène à la page de Dehors : seulement quand c'est là que ça se règle
    expect(core.missOf("off").settings).toBe(false);
    expect(core.missOf("denied").settings).toBe(true);
  });
});

describe("mêmes règles pour « Je suis là » et l'arrivée automatique", () => {
  it("au même endroit, les deux débloquent la même chose", () => {
    // Un tirage qui se refait à l'identique
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let won = 0;
    for (let i = 0; i < 400; i++) {
      const spots = Array.from({ length: 3 }, (_, k) => spot("Q" + k, rnd() * 900 - 450, 150 + Math.round(rnd() * 200)));
      const c = at(rnd() * 900 - 450, Math.round(rnd() * 300)), a = state(MRS), b = state(MRS);
      const button = ids(core.checkin(ctxOf(a), core.roomy(c), { nearSpots: spots }).events).filter((x) => x.startsWith("spot:")).sort();
      const auto = (core.arrivalAt(b, [], c, spots, NOW)?.won || []).map((x) => x.id).filter((x) => x.startsWith("spot:")).sort();
      expect(auto).toEqual(button);
      won += button.length;
    }
    expect(won).toBeGreaterThan(200);
  });
  it("le bouton compte au moins 50 m d'erreur, et ne change rien au-delà", () => {
    expect(core.roomy(at(0, 5)).accuracy).toBe(50);
    expect(core.roomy(at(0, 90)).accuracy).toBe(90);
    expect(core.roomy({ latitude: 1, longitude: 2, accuracy: null, altitude: 1200 })).toEqual({ latitude: 1, longitude: 2, accuracy: 50, altitude: 1200 });
  });
});

describe("sans réseau, les lieux se débloquent quand leur liste arrive", () => {
  it("même résultat qu'avec du réseau, à l'heure où l'on y était", () => {
    const spots = [spot("Q1", 0), spot("Q2", 100), spot("Q3", 2000)], c = core.roomy(at(20));
    const on = state(MRS), off = state(MRS), later = NOW + 3 * 864e5;
    core.checkin(ctxOf(on), c, { nearSpots: spots });
    core.checkin(ctxOf(off), c, { nearSpots: [] });
    expect(off.unlocked["spot:Q1"]).toBeUndefined();
    const ev = core.lateSpots(ctxOf(off, later), { at: NOW, c }, spots);
    expect(ids(ev)).toEqual(["spot:Q1", "spot:Q2"]);
    ["spot:Q1", "spot:Q2"].forEach((id) => { expect(off.unlocked[id].at).toBe(NOW); expect(on.unlocked[id].at).toBe(NOW); });
    expect(off.unlocked["spot:Q3"]).toBeUndefined();
    expect(off.spots!.Q1).toEqual(on.spots!.Q1);
    expect(off.days).toEqual(on.days);
  });
  it("une deuxième fois, plus rien", () => {
    const s = state(MRS), w = { at: NOW, c: core.roomy(at(20)) };
    expect(core.lateSpots(ctxOf(s), w, [spot("Q1", 0)])).toHaveLength(1);
    expect(core.lateSpots(ctxOf(s), w, [spot("Q1", 0)])).toHaveLength(0);
  });
});
