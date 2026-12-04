import { SEASON_NAMES, type SeasonType } from "./data";

export interface SeasonInfo { type: SeasonType; yr: number; key: string; start: number; end: number; label: string }

/** La saison d'un instant : hiver du 21/12 au 20/03, printemps jusqu'au 21/06, été jusqu'au 23/09, puis automne. */
export function seasonInfo(t: number): SeasonInfo {
  const d = new Date(t), y = d.getFullYear(), md = (d.getMonth() + 1) * 100 + d.getDate();
  let type: SeasonType, yr = y, start: Date, end: Date;
  if (md >= 1221 || md < 320) { type = "hiver"; yr = md >= 1221 ? y : y - 1; start = new Date(yr, 11, 21); end = new Date(yr + 1, 2, 20); }
  else if (md < 621) { type = "printemps"; start = new Date(y, 2, 20); end = new Date(y, 5, 21); }
  else if (md < 923) { type = "ete"; start = new Date(y, 5, 21); end = new Date(y, 8, 23); }
  else { type = "automne"; start = new Date(y, 8, 23); end = new Date(y, 11, 21); }
  const label = SEASON_NAMES[type] + " " + (type === "hiver" ? yr + "-" + String(yr + 1).slice(2) : yr);
  return { type, yr, key: type + "-" + yr, start: +start, end: +end, label };
}

/** La saison à partir de sa clé (« hiver-2026 »). */
export function seasonFromKey(key: string): SeasonInfo {
  const [type, yr] = key.split("-");
  const t = type === "hiver" ? new Date(+yr, 11, 25) : type === "printemps" ? new Date(+yr, 3, 15) : type === "ete" ? new Date(+yr, 6, 15) : new Date(+yr, 9, 15);
  return seasonInfo(+t);
}

export const seasonAdj = (t: string) => ({ hiver: "d'hiver", printemps: "de printemps", ete: "d'été", automne: "d'automne" } as Record<string, string>)[t] || "";
export const saisonDe = (t: string) => ({ hiver: "de l'hiver", printemps: "du printemps", ete: "de l'été", automne: "de l'automne" } as Record<string, string>)[t] || "";

/** « 12 jours » restants dans la saison. */
export function daysLeft(si: SeasonInfo, now: number): string {
  const n = Math.max(0, Math.ceil((si.end - now) / 864e5));
  return n + " jour" + (n > 1 ? "s" : "");
}
