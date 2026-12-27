import { describe, expect, it } from "vitest";
import * as core from "../src";

const NOW = new Date(2026, 11, 28, 15, 0).getTime();
const HERE = { lat: 43.3, lng: 5.38 };
const spot = (qid: string, dLat: number, r = 150): core.Spot => ({
  qid, name: "Lieu " + qid, lat: HERE.lat + dLat, lng: HERE.lng, cat: "culture", tier: 1, r, kind: "musée", city: "Marseille", fr: "", en: "", img: "", descr: "", com: "" });
const state = (ids: string[] = []) => { const S = core.fresh(); ids.forEach((id) => { S.unlocked[id] = { at: NOW - 864e5 }; }); return S; };
const at = (dLat: number, accuracy = 10): core.Coords => ({ latitude: HERE.lat + dLat, longitude: HERE.lng, accuracy });
const MRS = ["ville:Marseille", "pays:France"];

describe("validation automatique", () => {
  it("surveille 20 zones au plus : les plus proches, sans ce qui est débloqué, et la zone autour de toi", () => {
    const spots = Array.from({ length: 60 }, (_, i) => spot("Q" + (i + 1), 0.0005 * (i + 1), 50));
    const w = core.watchRegions(state([...MRS, "spot:Q1"]), spots, HERE.lat, HERE.lng);
    expect(w).toHaveLength(20);
    const ids = w.map((x) => x.id);
    expect(ids).not.toContain("spot:Q1");
    expect(ids).not.toContain("ville:Marseille");
    expect(ids).toContain("spot:Q2");
    expect(ids[19]).toBe(core.WATCH_ZONE);
    expect(Math.min(...w.map((x) => x.r))).toBeGreaterThanOrEqual(100);
  });
  it("la zone fait refaire le choix avant un lieu qui n'a pas eu de place", () => {
    const spots = Array.from({ length: 60 }, (_, i) => spot("Q" + (i + 1), 0.002 * (i + 1)));
    const w = core.watchRegions(state(MRS), spots, HERE.lat, HERE.lng), z = w[19], ids = new Set(w.map((x) => x.id));
    const left = spots.filter((s) => !ids.has("spot:" + s.qid)).map((s) => core.km(HERE.lat, HERE.lng, s.lat, s.lng) * 1000 - s.r);
    expect(z.r).toBeLessThan(Math.min(...left));
    expect(z.r).toBeLessThanOrEqual(5000);
  });
  it("une arrivée débloque le lieu, sans toucher à la progression, et une seule fois", () => {
    const S = state(MRS), before = JSON.stringify(S), spots = [spot("Q1", 0.01, 50)];
    const r = core.arrivalAt(S, [], at(0.0105), spots, NOW)!;
    expect(r.won.map((a) => a.id)).toEqual(["spot:Q1"]);
    expect(JSON.stringify(S)).toBe(before);
    expect(core.arrivalAt(S, [r.arrival], at(0.0105), spots, NOW + 60e3)).toBeNull();
  });
  it("rien si le lieu est trop loin ou déjà débloqué", () => {
    expect(core.arrivalAt(state(MRS), [], at(0), [spot("Q1", 0.01)], NOW)).toBeNull();
    expect(core.arrivalAt(state([...MRS, "spot:Q1"]), [], at(0.01), [spot("Q1", 0.01)], NOW)).toBeNull();
  });
  it("une nouvelle ville se débloque aussi", () => {
    const r = core.arrivalAt(state(), [], at(0), [], NOW)!;
    expect(r.won.map((a) => a.id)).toEqual(["ville:Marseille"]);
  });
  it("rejouée à l'ouverture, l'arrivée compte à son heure et garde le jour dehors", () => {
    const S = state(MRS), r = core.arrivalAt(S, [], at(0.01), [spot("Q1", 0.01)], NOW)!;
    const copy = JSON.parse(JSON.stringify([r.arrival])) as core.Arrival[];
    const ctx: core.Ctx = { state: S, now: NOW + 2 * 864e5, venues: [], plusOn: true, authOn: true, seasonPlusOK: false, secured: false };
    const ev = core.replayArrivals(ctx, copy);
    expect(ev.some((e) => e.a.id === "spot:Q1")).toBe(true);
    expect(S.unlocked["spot:Q1"].at).toBe(NOW);
    expect(S.days).toEqual([core.dayKey(NOW)]);
  });
  it("la notification cite le monument avant la ville", () => {
    const r = core.arrivalAt(state(), [], at(0.01), [spot("Q1", 0.01)], NOW)!;
    const n = core.arrivalNote(r.won);
    expect(n.title).toBe("2 hauts faits débloqués !");
    expect(n.body).toContain("« Lieu Q1 » et 1 autre");
  });
});
