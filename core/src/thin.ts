// La carte sans fouillis : des repères qui se chevauchent ne se lisent pas et ne se touchent pas. On garde les premiers de la
// liste (les plus importants) ; les autres attendent qu'on zoome, comme sur les autres cartes.

export interface Look { latitude: number; longitude: number; longitudeDelta: number }

const rad = Math.PI / 180;
/** La projection de la carte (Mercator), en degrés : une même distance à l'écran partout. */
const up = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * rad) / 2)) / rad;

/**
 * Les repères à montrer, dans l'ordre reçu, à `gap` points au moins l'un de l'autre, pour une carte de `w` sur `h` points.
 * Un écran de marge tout autour : en glissant un peu, les voisins sont déjà là.
 */
export function thin<T extends { lat: number; lng: number }>(pins: T[], look: Look, w: number, h: number, gap: number): T[] {
  const k = w / Math.max(1e-6, look.longitudeDelta), y0 = up(look.latitude), out: T[] = [], cells = new Map<string, [number, number][]>();
  for (const p of pins) {
    let dx = p.lng - look.longitude;
    if (dx > 180) dx -= 360; else if (dx < -180) dx += 360;
    const x = dx * k, y = (up(p.lat) - y0) * k;
    if (Math.abs(x) > w * 1.5 || Math.abs(y) > h * 1.5) continue;
    const cx = Math.floor(x / gap), cy = Math.floor(y / gap);
    let free = true;
    for (let i = -1; free && i <= 1; i++) for (let j = -1; free && j <= 1; j++)
      for (const [a, b] of cells.get(cx + i + "," + (cy + j)) || []) if ((a - x) ** 2 + (b - y) ** 2 < gap * gap) { free = false; break; }
    if (!free) continue;
    const c = cx + "," + cy, L = cells.get(c);
    if (L) L.push([x, y]); else cells.set(c, [[x, y]]);
    out.push(p);
  }
  return out;
}
