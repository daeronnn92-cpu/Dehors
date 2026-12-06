// Contre la triche au défi du jour. La photo est prise avec l'appareil photo (jamais la galerie : pas de capture
// d'écran possible), puis le téléphone regarde une toute petite copie en PNG (32 × 32 pixels) : une photo toute
// noire (objectif caché) ou d'une seule couleur (un mur, un écran vide) est refusée. La photo ne quitte jamais
// le téléphone : elle reste en souvenir.

/** Décompresse un flux zlib (fflate unzlibSync dans l'app, zlib de Node dans les tests). */
export type Inflate = (data: Uint8Array) => Uint8Array;

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const B64_VAL = new Int16Array(128).fill(-1);
for (let i = 0; i < 64; i++) B64_VAL[B64.charCodeAt(i)] = i;
B64_VAL["-".charCodeAt(0)] = 62;
B64_VAL["_".charCodeAt(0)] = 63;

/** Le base64 en octets (un éventuel « data:image/png;base64, » devant est ignoré). */
export function b64ToBytes(b64: string): Uint8Array {
  const s = b64.slice(b64.indexOf(",") + 1);
  const out = new Uint8Array(Math.floor((s.length * 3) / 4));
  let n = 0, acc = 0, bits = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i), v = c < 128 ? B64_VAL[c] : -1;
    if (v < 0) continue; // « = », retours à la ligne, espaces
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) { bits -= 8; out[n++] = (acc >> bits) & 255; }
  }
  return out.slice(0, n);
}

/** Une image en niveaux de luminosité (de 0, noir, à 255, blanc), ligne par ligne. */
export interface Pixels { w: number; h: number; lum: number[] }

const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const lumOf = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/**
 * Décode un PNG simple : 8 ou 16 bits par couleur, en gris, en couleurs ou avec palette, avec ou sans transparence,
 * non entrelacé. Renvoie null pour tout le reste (le jeu ne bloque alors pas la photo).
 */
export function decodePng(bytes: Uint8Array, inflate: Inflate): Pixels | null {
  const SIG = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 33 || SIG.some((v, i) => bytes[i] !== v)) return null;
  const u32 = (o: number) => ((bytes[o] << 24) | (bytes[o + 1] << 16) | (bytes[o + 2] << 8) | bytes[o + 3]) >>> 0;
  let w = 0, h = 0, depth = 0, type = -1, interlace = 0, pal: Uint8Array | null = null;
  const parts: Uint8Array[] = [];
  for (let o = 8; o + 8 <= bytes.length;) {
    const len = u32(o), kind = String.fromCharCode(bytes[o + 4], bytes[o + 5], bytes[o + 6], bytes[o + 7]), d = o + 8;
    if (d + len > bytes.length) return null;
    if (kind === "IHDR") { w = u32(d); h = u32(d + 4); depth = bytes[d + 8]; type = bytes[d + 9]; interlace = bytes[d + 12]; }
    else if (kind === "PLTE") pal = bytes.subarray(d, d + len);
    else if (kind === "IDAT") parts.push(bytes.subarray(d, d + len));
    else if (kind === "IEND") break;
    o = d + len + 4; // les données, puis le CRC
  }
  const ch = CHANNELS[type];
  if (!ch || !w || !h || w * h > 1 << 20 || interlace || (depth !== 8 && depth !== 16) || (type === 3 && (depth !== 8 || !pal)) || !parts.length) return null;
  const all = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  parts.forEach((p) => { all.set(p, at); at += p.length; });
  let raw: Uint8Array;
  try { raw = inflate(all); } catch { return null; }
  const bpp = (ch * depth) / 8, stride = w * bpp;
  if (raw.length < h * (stride + 1)) return null;
  // Les filtres de chaque ligne : aucun, gauche, haut, moyenne, Paeth
  const img = new Uint8Array(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, row = y * stride, up = row - stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? img[row + x - bpp] : 0, b = y ? img[up + x] : 0, c = x >= bpp && y ? img[up + x - bpp] : 0;
      let v = raw[src + x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      else if (f !== 0) return null;
      img[row + x] = v & 255;
    }
  }
  // La luminosité de chaque pixel (en 16 bits, l'octet de poids fort suffit)
  const step = depth / 8, lum: number[] = new Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * bpp, s = (k: number) => img[p + k * step];
    if (type === 3) { const j = img[p] * 3; lum[i] = pal && j + 2 < pal.length ? lumOf(pal[j], pal[j + 1], pal[j + 2]) : 0; }
    else lum[i] = ch >= 3 ? lumOf(s(0), s(1), s(2)) : s(0);
  }
  return { w, h, lum };
}

/** Ce qu'on regarde d'une photo : sa luminosité moyenne, et celle de ses parties les plus sombres et les plus claires. */
export interface PhotoLook { mean: number; low: number; high: number }

export function photoLook(p: Pixels): PhotoLook {
  const s = [...p.lum].sort((a, b) => a - b), n = s.length;
  const at = (q: number) => s[Math.min(n - 1, Math.floor(q * n))];
  return { mean: s.reduce((t, v) => t + v, 0) / n, low: at(0.05), high: at(0.95) };
}

/** « dark » : presque rien d'éclairé (objectif caché, photo dans le noir) ; « flat » : une seule couleur partout. */
export type PhotoVerdict = "ok" | "dark" | "flat";

export function photoVerdict(l: PhotoLook): PhotoVerdict {
  if (l.high < 40) return "dark";
  if (l.high - l.low < 12) return "flat";
  return "ok";
}
