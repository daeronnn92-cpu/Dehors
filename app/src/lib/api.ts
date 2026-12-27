// Le serveur Supabase : la même base que la PWA. Seule la clé publiable va dans l'app,
// et l'app n'écrit jamais dans les tables : tout passe par les fonctions (rpc) qui vérifient la clé du joueur.
import { cleanAll } from "@dehors/core";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const SUPA_URL = "https://xyyffpfrzfeimddieoti.supabase.co";
export const SUPA_KEY = "sb_publishable__IvqVXXzRKDmT3LnhfLmsw_71lABbUm";

export class NetError extends Error {
  status?: number;
  /** Combien de secondes attendre, quand Supabase Auth le dit. */
  wait?: number;
}

async function sb<T = unknown>(path: string, body?: unknown, token?: string): Promise<T> {
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 15000);
  try {
    const h: Record<string, string> = { apikey: SUPA_KEY };
    if (body) h["Content-Type"] = "application/json";
    if (token) h.Authorization = "Bearer " + token;
    // Un seul emoji coupé en deux ferait refuser toute la demande
    const r = await fetch(SUPA_URL + "/rest/v1/" + path, { method: body ? "POST" : "GET", headers: h, body: body ? JSON.stringify(cleanAll(body)) : undefined, signal: ctl.signal });
    const t = await r.text();
    let j: any = null;
    try { j = t ? JSON.parse(t) : null; } catch { /* réponse vide */ }
    if (!r.ok) { const er = new NetError((j && j.message) || "HTTP " + r.status); er.status = r.status; throw er; }
    return j as T;
  } finally {
    clearTimeout(tm);
  }
}

/** Vraiment aucun réseau (le défi « Zone blanche ») ? Dès que le serveur répond, même mal ou trop lentement, il y en a. */
export async function noNetwork(): Promise<boolean> {
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 4000);
  try { await fetch(SUPA_URL + "/auth/v1/health", { headers: { apikey: SUPA_KEY }, signal: ctl.signal }); return false; } catch { return !ctl.signal.aborted; } finally { clearTimeout(tm); }
}

export const rpc = <T = any>(fn: string, args: Record<string, unknown> = {}, token?: string) => sb<T>("rpc/" + fn, args, token);

/** Supabase Auth (e-mail avec un code à 6 chiffres) : sert seulement à relier le compte, puis la session est refermée. */
export async function auth<T = any>(path: string, body: Record<string, unknown> = {}, token?: string): Promise<T> {
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 15000);
  try {
    const h: Record<string, string> = { apikey: SUPA_KEY, "Content-Type": "application/json" };
    if (token) h.Authorization = "Bearer " + token;
    const r = await fetch(SUPA_URL + "/auth/v1/" + path, { method: "POST", headers: h, body: JSON.stringify(body), signal: ctl.signal });
    const t = await r.text();
    let j: any = null;
    try { j = t ? JSON.parse(t) : null; } catch { /* réponse vide */ }
    if (!r.ok) {
      const er = new NetError(String((j && (j.error_code || j.error)) || "")), left = /after (\d+) second/.exec(String((j && (j.msg || j.message)) || ""));
      er.status = r.status;
      if (left) er.wait = Math.max(1, +left[1]);
      throw er;
    }
    return j as T;
  } finally {
    clearTimeout(tm);
  }
}

/** Appelle une fonction serveur (Edge), comme youtube. Elle répond toujours en JSON : { error } quand elle refuse. */
export async function edge<T = any>(name: string, body: Record<string, unknown>): Promise<T> {
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(SUPA_URL + "/functions/v1/" + name, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ctl.signal });
    const t = await r.text();
    let j: any = null;
    try { j = t ? JSON.parse(t) : null; } catch { /* pas du JSON */ }
    if (!j || typeof j !== "object") { const er = new NetError("HTTP " + r.status); er.status = r.status; throw er; }
    return j as T;
  } finally {
    clearTimeout(tm);
  }
}

export const select = <T = any>(path: string) => sb<T>(path);

/** Une ligne du classement public. */
export interface BoardRow {
  id: string; pseudo: string; avatar: string; color: string; title: string; bio: string; plus: boolean;
  showcase: { t: string; icon: string; pts: number; col: string }[]; points: number; count: number; since: string | null;
  /** Le rang (0 Touriste à 4 Légende), qui compte tous les points. points, lui, ne compte que les hauts faits prouvés. */
  rank: number | null;
}

const BOARD_KEY = "dehors_classement";
/** Le dernier classement vu, gardé sur le téléphone. */
export async function keptBoard(): Promise<BoardRow[] | null> {
  try { const r = JSON.parse((await AsyncStorage.getItem(BOARD_KEY)) || "null"); return Array.isArray(r) && r.length ? r : null; } catch { return null; }
}

export async function loadBoard(): Promise<BoardRow[]> {
  const rows = await select<any[]>("players?select=id,pseudo,avatar,color,title,bio,showcase,points,got,last_unlock,since,plus,rank&order=points.desc,points_at.asc&limit=50");
  const out = (rows || []).map((r): BoardRow => ({
    id: r.id, pseudo: r.pseudo, avatar: r.avatar, color: r.color, title: r.title, bio: r.bio, plus: !!r.plus,
    showcase: Array.isArray(r.showcase) ? r.showcase : [], points: r.points || 0, count: r.got || 0, since: r.since || null,
    rank: typeof r.rank === "number" ? r.rank : null,
  }));
  AsyncStorage.setItem(BOARD_KEY, JSON.stringify(out)).catch(() => {});
  return out;
}

export async function loadVenues() {
  const rows = await select<any[]>("venues?select=code,name,city,cat,lat,lng,created_at&order=created_at.desc");
  return (rows || []).map((v) => ({ code: v.code, name: v.name, city: v.city || "", cat: v.cat, lat: v.lat, lng: v.lng }));
}
