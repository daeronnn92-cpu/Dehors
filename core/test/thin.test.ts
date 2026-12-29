import { describe, expect, it } from "vitest";
import { thin } from "../src";

const paris = { latitude: 48.8566, longitude: 2.3522 };
// 200 lieux serrés autour du centre, du plus connu au moins connu
let s = 7;
const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const pins = Array.from({ length: 200 }, (_, i) => ({ i, lat: 48.8566 + (rnd() - 0.5) * 0.07, lng: 2.3522 + (rnd() - 0.5) * 0.1 }));
const at = (delta: number) => thin(pins, { ...paris, longitudeDelta: delta }, 402, 874, 30);

describe("la carte sans fouillis", () => {
  it("jamais deux repères l'un sur l'autre, et le plus important reste", () => {
    const k = 402 / 0.12, L = at(0.12);
    expect(L[0].i).toBe(0);
    expect(L.length).toBeLessThan(120);
    L.forEach((a, n) => L.slice(n + 1).forEach((b) => {
      const y = (a.lat - b.lat) / Math.cos(paris.latitude * Math.PI / 180);
      expect(Math.hypot((a.lng - b.lng) * k, y * k)).toBeGreaterThan(29.5);
    }));
  });
  it("en zoomant, il en apparaît d'autres ; de tout près, il n'en manque plus", () => {
    const near = (d: number) => pins.filter((p) => Math.abs(p.lng - paris.longitude) < d / 2 && Math.abs(p.lat - paris.latitude) < d / 2).length;
    const share = (d: number) => at(d).filter((p) => Math.abs(p.lng - paris.longitude) < d / 2 && Math.abs(p.lat - paris.latitude) < d / 2).length / near(d);
    expect(share(0.03)).toBeGreaterThan(share(0.12));
    const p = pins[150], q = pins.filter((x) => Math.hypot(x.lat - p.lat, x.lng - p.lng) > 1e-4 || x === p);
    expect(thin(q, { latitude: p.lat, longitude: p.lng, longitudeDelta: 0.001 }, 402, 874, 30)).toContain(p);
  });
  it("loin de l'écran, rien ; de l'autre côté du monde, la carte se referme", () => {
    expect(thin([{ lat: 43.3, lng: 5.4 }], { ...paris, longitudeDelta: 0.1 }, 402, 874, 30)).toEqual([]);
    expect(thin([{ lat: -17, lng: 179.9 }], { latitude: -17, longitude: -179.9, longitudeDelta: 1 }, 402, 874, 30).length).toBe(1);
  });
  it("un doigt sur la carte ne l'attend pas : 1 000 repères en moins de 20 ms", () => {
    const L = Array.from({ length: 1000 }, () => ({ lat: 48.8 + rnd() * 0.12, lng: 2.25 + rnd() * 0.2 })), t = performance.now();
    for (let i = 0; i < 5; i++) thin(L, { ...paris, longitudeDelta: 0.12 }, 402, 874, 30);
    expect((performance.now() - t) / 5).toBeLessThan(20);
  });
});
