// La photo du défi du jour : lecture du PNG (tous les filtres, 8 et 16 bits, palette) et refus des photos noires
// ou d'une seule couleur.
import { crc32, deflateSync, inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { b64ToBytes, decodePng, photoLook, photoVerdict } from "../src";

const inflate = (d: Uint8Array) => new Uint8Array(inflateSync(d));
const CH: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

function chunk(kind: string, data: Uint8Array): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(kind, 4, "latin1");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([Buffer.from(kind, "latin1"), Buffer.from(data)])) >>> 0, 0);
  return Buffer.concat([head, Buffer.from(data), crc]);
}

const paeth = (a: number, b: number, c: number) => {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

/** Fabrique un PNG : samples(x, y) donne les valeurs de chaque canal (0 à 255, ou 0 à 65535 en 16 bits). */
function png(w: number, h: number, samples: (x: number, y: number) => number[], o: { type?: number; depth?: number; filter?: (y: number) => number; pal?: number[][]; interlace?: number } = {}) {
  const type = o.type ?? 2, depth = o.depth ?? 8, ch = CH[type], bpp = (ch * depth) / 8, stride = w * bpp;
  const rows: Uint8Array[] = [];
  for (let y = 0; y < h; y++) {
    const r = new Uint8Array(stride);
    for (let x = 0; x < w; x++) samples(x, y).forEach((v, k) => {
      if (depth === 16) { r[x * bpp + k * 2] = v >> 8; r[x * bpp + k * 2 + 1] = v & 255; } else r[x * bpp + k] = v;
    });
    rows.push(r);
  }
  const raw = new Uint8Array(h * (stride + 1));
  rows.forEach((r, y) => {
    const f = o.filter ? o.filter(y) : 0, prev = y ? rows[y - 1] : new Uint8Array(stride);
    raw[y * (stride + 1)] = f;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? r[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
      const pred = f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : f === 4 ? paeth(a, b, c) : 0;
      raw[y * (stride + 1) + 1 + x] = (r[x] - pred) & 255;
    }
  });
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = depth; ihdr[9] = type; ihdr[12] = o.interlace || 0;
  const z = deflateSync(raw);
  const parts = [Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr)];
  if (o.pal) parts.push(chunk("PLTE", new Uint8Array(o.pal.flat())));
  // Deux IDAT, comme le font certains encodeurs
  parts.push(chunk("IDAT", z.subarray(0, z.length >> 1)), chunk("IDAT", z.subarray(z.length >> 1)), chunk("IEND", new Uint8Array(0)));
  return new Uint8Array(Buffer.concat(parts));
}

const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;
const rnd = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % 256);

describe("lecture du PNG", () => {
  it("lit chaque filtre, en couleurs", () => {
    const next = rnd(7), px = Array.from({ length: 12 * 9 }, () => [next(), next(), next()]);
    const want = px.map(([r, g, b]) => lum(r, g, b));
    for (const f of [0, 1, 2, 3, 4]) {
      const p = decodePng(png(12, 9, (x, y) => px[y * 12 + x], { filter: () => f }), inflate)!;
      expect(p.w).toBe(12);
      expect(p.h).toBe(9);
      p.lum.forEach((v, i) => expect(v).toBeCloseTo(want[i], 6));
    }
  });

  it("lit les filtres mélangés, avec transparence, en gris et en 16 bits", () => {
    const next = rnd(3), px = Array.from({ length: 10 * 10 }, () => [next(), next(), next(), next()]);
    const mixed = (y: number) => y % 5;
    const rgba = decodePng(png(10, 10, (x, y) => px[y * 10 + x], { type: 6, filter: mixed }), inflate)!;
    rgba.lum.forEach((v, i) => expect(v).toBeCloseTo(lum(px[i][0], px[i][1], px[i][2]), 6));
    const gray = decodePng(png(10, 10, (x, y) => [px[y * 10 + x][0]], { type: 0, filter: mixed }), inflate)!;
    gray.lum.forEach((v, i) => expect(v).toBe(px[i][0]));
    const ga = decodePng(png(10, 10, (x, y) => [px[y * 10 + x][1], 255], { type: 4, filter: mixed }), inflate)!;
    ga.lum.forEach((v, i) => expect(v).toBe(px[i][1]));
    const deep = decodePng(png(10, 10, (x, y) => px[y * 10 + x].slice(0, 3).map((v) => v * 257), { depth: 16, filter: mixed }), inflate)!;
    deep.lum.forEach((v, i) => expect(v).toBeCloseTo(lum(px[i][0], px[i][1], px[i][2]), 6));
  });

  it("lit une palette", () => {
    const pal = [[0, 0, 0], [255, 255, 255], [200, 30, 30]];
    const p = decodePng(png(6, 4, (x, y) => [(x + y) % 3], { type: 3, pal, filter: (y) => y % 2 }), inflate)!;
    p.lum.forEach((v, i) => { const [r, g, b] = pal[((i % 6) + Math.floor(i / 6)) % 3]; expect(v).toBeCloseTo(lum(r, g, b), 6); });
  });

  it("refuse ce qu'il ne sait pas lire", () => {
    const ok = png(4, 4, () => [10, 20, 30]);
    expect(decodePng(ok.slice(0, 20), inflate)).toBeNull();
    const bad = ok.slice(); bad[0] = 0;
    expect(decodePng(bad, inflate)).toBeNull();
    expect(decodePng(png(4, 4, () => [10, 20, 30], { interlace: 1 }), inflate)).toBeNull();
    expect(decodePng(png(4, 4, () => [1], { type: 3 }), inflate)).toBeNull(); // palette absente
    expect(decodePng(ok, () => { throw new Error("zlib"); })).toBeNull();
  });

  it("lit le base64, avec ou sans « data: » devant", () => {
    const bytes = png(5, 3, (x, y) => [x * 40, y * 80, 100], { filter: (y) => y });
    const b64 = Buffer.from(bytes).toString("base64");
    expect([...b64ToBytes(b64)]).toEqual([...bytes]);
    expect([...b64ToBytes("data:image/png;base64," + b64)]).toEqual([...bytes]);
    expect([...b64ToBytes(b64.replace(/(.{20})/g, "$1\n"))]).toEqual([...bytes]);
  });
});

describe("photo refusée ou acceptée", () => {
  const verdict = (f: (x: number, y: number) => number[]) => photoVerdict(photoLook(decodePng(png(32, 32, f, { filter: (y) => y % 5 }), inflate)!));
  const noise = rnd(11);

  it("refuse une photo noire (objectif caché, capture d'un écran noir)", () => {
    expect(verdict(() => [0, 0, 0])).toBe("dark");
    expect(verdict(() => { const n = noise() % 12; return [n, n, n + 2]; })).toBe("dark");
    expect(verdict((x) => [x, x, x])).toBe("dark"); // dégradé de 0 à 31 : rien d'éclairé
  });

  it("refuse une photo d'une seule couleur", () => {
    expect(verdict(() => [255, 255, 255])).toBe("flat");
    expect(verdict(() => { const n = noise() % 5; return [120 + n, 128 + n, 135 + n]; })).toBe("flat");
    expect(verdict(() => [200, 40, 40])).toBe("flat");
  });

  it("accepte une vraie scène, même sombre ou douce", () => {
    expect(verdict(() => [noise(), noise(), noise()])).toBe("ok");
    expect(verdict((x, y) => [100 + y * 3, 140 + y * 2, 220])).toBe("ok"); // un ciel en dégradé
    expect(verdict((x, y) => (x > 24 && y < 8 ? [255, 230, 180] : [18, 16, 14]))).toBe("ok"); // une pièce sombre et sa lampe
    expect(verdict((x, y) => ((x >> 3) + (y >> 3)) % 2 ? [230, 230, 230] : [40, 60, 50])).toBe("ok");
  });
});
