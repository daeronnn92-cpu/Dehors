// « Faciles autour de toi » (accueil de l'app) : une règle propre à l'app, sans équivalent dans la PWA.
import { describe, expect, it } from "vitest";
import * as core from "../src";

const NOW = Date.UTC(2026, 11, 4, 12);
const VIEUX_PORT = { lat: 43.2951, lng: 5.374 };

function setup(lat: number, lng: number, city: string | null, unlocked: string[] = []) {
  const state = core.fresh();
  state.pseudo = "Test";
  state.checkins.push({ city, lat, lng, at: NOW - 60_000 });
  unlocked.forEach((id) => { state.unlocked[id] = { at: NOW - 1000 }; });
  const ctx: core.Ctx = { state, now: NOW, venues: [], plusOn: true, authOn: true, seasonPlusOK: false, secured: false };
  const L = core.catalog(ctx);
  return { ctx, L, byId: core.byIdOf(L) };
}

const spotAt = (qid: string, lat: number, lng: number, tier: number): core.Spot => ({
  qid, name: "Lieu " + qid, lat, lng, cat: "culture", tier, r: 150, kind: "musée", city: "Marseille", fr: "", en: "", img: "", descr: "", com: "",
});
const around = (spots: core.Spot[]) => spots.map((s) => ({ a: core.spotAch(s), lat: s.lat, lng: s.lng }));

describe("easyAround", () => {
  it("ne propose rien sans position validée", () => {
    const g = setup(0, 0, null);
    g.ctx.state.checkins = [];
    expect(core.easyAround(g.L, g.byId, g.ctx)).toBeNull();
  });

  it("à Marseille : deux lieux faciles tout près, puis une spécialité de la ville", () => {
    const { ctx, L, byId } = setup(VIEUX_PORT.lat, VIEUX_PORT.lng, "Marseille", ["ville:Marseille", "pays:France"]);
    const r = core.easyAround(L, byId, ctx)!;
    expect(r).toHaveLength(3);
    const places = r.filter((x) => x.d != null), town = r.filter((x) => x.d == null);
    expect(places).toHaveLength(2);
    expect(town).toHaveLength(1);
    expect(r.indexOf(town[0])).toBe(2);
    places.forEach((x) => expect(x.d!).toBeLessThanOrEqual(core.EASY_KM));
    expect(places[0].d! * (places[0].a.tier === 1 ? 1 : 2)).toBeLessThanOrEqual(places[1].d! * (places[1].a.tier === 1 ? 1 : 2));
    expect(town[0].a.honor).toBe(true);
    expect(core.CITY_HONOR.Marseille).toContain(town[0].a.id);
    r.forEach((x) => {
      expect(x.a.tier).toBeLessThanOrEqual(2);
      expect(ctx.state.unlocked[x.a.id]).toBeUndefined();
      expect(x.a.hidden || x.a.plus).toBeFalsy();
    });
  });

  it("un incontournable facile à 300 m passe devant, un difficile à 200 m est écarté", () => {
    // Les lieux à moins d'1 km sont déjà faits (le Vieux-Port, où l'on se tient)
    const g = setup(VIEUX_PORT.lat, VIEUX_PORT.lng, "Marseille");
    const done = (core.nearby(g.ctx.state, g.byId, 1000) || []).filter((x) => x.d < 1).map((x) => x.a.id);
    expect(done).toContain("site:vieuxport");
    const { ctx, L, byId } = setup(VIEUX_PORT.lat, VIEUX_PORT.lng, "Marseille", done);
    const near = spotAt("Q900001", VIEUX_PORT.lat + 0.0027, VIEUX_PORT.lng, 1);
    const hard = spotAt("Q900002", VIEUX_PORT.lat - 0.0018, VIEUX_PORT.lng, 3);
    const r = core.easyAround(L, byId, ctx, 3, around([near, hard]))!;
    expect(r[0].a.id).toBe("spot:Q900001");
    expect(r[0].d!).toBeCloseTo(0.3, 1);
    expect(r.some((x) => x.a.id === "spot:Q900002")).toBe(false);
  });

  it("ce qui est déjà fait laisse sa place", () => {
    const g = setup(VIEUX_PORT.lat, VIEUX_PORT.lng, "Marseille", ["ville:Marseille"]);
    const first = core.easyAround(g.L, g.byId, g.ctx)!;
    const h = setup(VIEUX_PORT.lat, VIEUX_PORT.lng, "Marseille", ["ville:Marseille", ...first.map((x) => x.a.id)]);
    const next = core.easyAround(h.L, h.byId, h.ctx)!;
    expect(next.length).toBeGreaterThan(0);
    next.forEach((x) => expect(first.map((y) => y.a.id)).not.toContain(x.a.id));
  });

  it("sans lieu à portée, la ville complète la liste", () => {
    // Le haut fait de la ville seulement : on se place au centre-ville sans aucun lieu facile non fait autour
    const g = setup(VIEUX_PORT.lat, VIEUX_PORT.lng, "Marseille");
    const places = (core.nearby(g.ctx.state, g.byId, 1000) || []).filter((x) => x.d <= core.EASY_KM).map((x) => x.a.id);
    const h = setup(VIEUX_PORT.lat, VIEUX_PORT.lng, "Marseille", places);
    const r = core.easyAround(h.L, h.byId, h.ctx)!;
    expect(r).toHaveLength(3);
    r.forEach((x) => expect(x.d).toBeNull());
  });

  it("loin de tout, la liste est vide", () => {
    const { ctx, L, byId } = setup(40, -40, null);
    expect(core.easyAround(L, byId, ctx)).toEqual([]);
  });
});
