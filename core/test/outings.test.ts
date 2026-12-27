// « À faire autour de toi », quand il n'y a rien de facile à portée : un village, la campagne.
import { describe, expect, it } from "vitest";
import * as core from "../src";

const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const NOW = at(2026, 12, 28, 15);
const AUBUSSON = [45.9566, 2.1686] as const;
function here(lat: number, lng: number, now = NOW, done: string[] = []) {
  const S = core.fresh();
  S.checkins.push({ city: null, lat, lng, at: now });
  done.forEach((id) => { S.unlocked[id] = { at: now - 1 }; });
  const ctx: core.Ctx = { state: S, now, venues: [], plusOn: true, authOn: true, seasonPlusOK: false, secured: false }, L = core.catalog(ctx);
  return { S, ctx, L, byId: core.byIdOf(L) };
}
const list = (g: ReturnType<typeof here>, skip = "") => core.outings(g.L, g.byId, g.ctx, [], skip);
const NEAR = ["ville:Limoges", "ville:Clermont-Ferrand"];

describe("ce qui se fait partout", () => {
  it("chaque défi existe, est facile ou moyen, et peut être un défi du jour", () => {
    const { L, S, byId } = here(...AUBUSSON), pool = new Set(core.dailyPool(L, S, NOW).map((a) => a.id));
    expect(new Set(core.ANYWHERE).size).toBe(core.ANYWHERE.length);
    core.ANYWHERE.forEach((id) => { expect(byId[id], id).toBeTruthy(); expect(pool.has(id), id).toBe(true); });
  });
  it("dans un village : le coucher du soleil, un défi d'ici et le lieu le plus proche", () => {
    const g = here(...AUBUSSON), r = list(g);
    expect(core.easyAround(g.L, g.byId, g.ctx)).toEqual([]);
    expect(r).toHaveLength(3);
    expect(r[0].a.id).toBe("tel:coucher");
    expect(core.ANYWHERE).toContain(r[1].a.id);
    expect([r[1].d, r[1].at]).toEqual([undefined, undefined]);
    expect(NEAR).toContain(r[2].a.id);
    expect(r[2].d!).toBeGreaterThan(core.OUTING_KM);
  });
  it("le coucher déjà gagné laisse la place au lever, puis à deux défis d'ici", () => {
    expect(list(here(...AUBUSSON, NOW, ["tel:coucher"]))[0].a.id).toBe("tel:lever");
    const r = list(here(...AUBUSSON, NOW, ["tel:coucher", "tel:lever"]));
    expect(r).toHaveLength(3);
    expect(r.slice(0, 2).every((x) => core.ANYWHERE.includes(x.a.id))).toBe(true);
  });
  it("une nuit de pleine lune se propose", () => {
    const now = at(2026, 12, 24, 15), r = list(here(...AUBUSSON, now, ["tel:coucher", "tel:lever"]));
    expect(r[0].a.id).toBe("tel:lune");
    expect(new Date(r[0].at![0]).getHours()).toBe(17);
    expect(new Date(r[0].at![1]).getHours()).toBeLessThan(10); // jusqu'au lendemain matin
  });
  it("change chaque jour, sans jamais répéter le défi du jour", () => {
    const seen = new Set<string>();
    for (let d = 0; d < 30; d++) {
      const g = here(...AUBUSSON, NOW + d * 864e5), id = list(g)[1].a.id;
      seen.add(id);
      expect(list(g, id)[1].a.id).not.toBe(id);
    }
    expect(seen.size).toBeGreaterThan(6);
  });
  it("tout est déjà fait : il reste les lieux les plus proches", () => {
    const r = list(here(...AUBUSSON, NOW, [...core.ANYWHERE, "tel:coucher", "tel:lever", "tel:lune"]));
    expect(r).toHaveLength(3);
    expect(r.every((x) => typeof x.d === "number")).toBe(true);
  });
  it("près d'une ville où tout ce qui est facile est fait : les lieux les plus proches, comme avant", () => {
    const g = here(43.2965, 5.3698);
    const done = (core.nearby(g.S, g.byId, 1000) || []).filter((x) => (x.a.tier || 9) <= 2 && x.d <= 5).map((x) => x.a.id);
    const h = here(43.2965, 5.3698, NOW, done), near = core.nearby(h.S, h.byId, 3)!;
    if (near[1].d <= core.OUTING_KM) expect(list(h)).toEqual(near);
    else expect(list(h)[0].a.id).toBe("tel:coucher");
  });
  it("sans position : rien", () => {
    const g = here(...AUBUSSON);
    g.S.checkins = [];
    expect(list(g)).toEqual([]);
  });
});

describe("l'heure du ciel", () => {
  const hm = (t: number) => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes(); };
  const next = (k: "coucher" | "lever", now: number) => core.skyNext(k, ...AUBUSSON, now)!;
  const wins = (k: string, t: number) => {
    const g = here(...AUBUSSON, t);
    return core.checkin(g.ctx, { latitude: AUBUSSON[0], longitude: AUBUSSON[1], accuracy: 10 }).events.some((e) => e.a.id === "tel:" + k);
  };
  // Aubusson, le 28 décembre 2026 : coucher du soleil vers 17 h 10, lever vers 8 h 35 (heure de Paris)
  it("annonce de quand à quand, autour du vrai coucher, et « Je suis là » le valide du début à la fin", () => {
    const [from, to] = next("coucher", NOW);
    expect(hm(from)).toBeGreaterThan(16 * 60);
    expect(hm(from)).toBeLessThan(16 * 60 + 45);
    expect(hm(to)).toBeGreaterThanOrEqual(17 * 60 + 10);
    expect(hm(to)).toBeLessThan(17 * 60 + 30);
    for (let t = from; t <= to; t += 5 * 60000) expect(wins("coucher", t), hm(t) + "").toBe(true);
    [from - 6 * 60000, to + 6 * 60000].forEach((t) => expect(wins("coucher", t)).toBe(false));
  });
  it("le lever aussi", () => {
    const [from, to] = next("lever", NOW);
    expect(core.dayKey(from)).toBe("2026-12-29");
    expect(hm(from)).toBeLessThan(8 * 60 + 35);
    expect(hm(to)).toBeGreaterThan(8 * 60 + 35);
    expect(hm(to)).toBeLessThan(9 * 60 + 30);
    [from, to].forEach((t) => expect(wins("lever", t)).toBe(true));
  });
  it("pendant, c'est maintenant, avec la même fin ; juste après, c'est celui de demain", () => {
    const [from, to] = next("coucher", NOW), mid = from + 12 * 60000 + 345;
    expect(next("coucher", mid)).toEqual([mid, to]);
    expect(next("coucher", to)).toEqual([to, to]);
    const [f, t] = next("coucher", to + 6 * 60000);
    expect([core.dayKey(f), core.dayKey(t)]).toEqual(["2026-12-29", "2026-12-29"]);
  });
  it("au pôle, l'hiver, il n'y a pas de coucher : rien, et pas d'erreur", () => {
    expect(core.skyNext("coucher", 85, 0, NOW)).toBeNull();
    expect(core.skyNext("lever", 85, 0, NOW)).toBeNull();
  });
});
