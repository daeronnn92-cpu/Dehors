// La progression : création, lecture d'une sauvegarde, fusion entre appareils, Ma liste.
import type { Achievement, ListItem, State } from "./types";
import { rememberSpot } from "./spots";

export const STORAGE_KEY = "dehors_v1";
export const LIST_MAX = 300;
export const CHECKINS_MAX = 300;

export function fresh(): State {
  return {
    pseudo: "", unlocked: {}, earned: {}, checkins: [], home: null, days: [], list: [], listName: "", spots: {}, hrs: 0,
    profile: { avatar: "🧭", color: "#C8B8F6", title: "", bio: "", showcase: [], _t: 0 },
  };
}

/** Relit une sauvegarde (texte JSON ou objet) en complétant ce qui manque, comme load() dans la PWA. */
export function loadState(saved: unknown): State {
  try {
    const parsed = typeof saved === "string" ? JSON.parse(saved || "{}") : saved || {};
    const o = Object.assign(fresh(), parsed) as State;
    o.profile = Object.assign(fresh().profile, o.profile || {});
    if (!Array.isArray(o.list)) o.list = [];
    if (!o.spots || typeof o.spots !== "object" || Array.isArray(o.spots)) o.spots = {};
    if (typeof o.hrs !== "number") o.hrs = 0;
    if (typeof o.listName !== "string") o.listName = "";
    return o;
  } catch {
    return fresh();
  }
}

/** Clé d'une ligne de Ma liste, pour repérer les doublons entre appareils. */
export function listKey(x: unknown): string | null {
  if (!x || typeof x !== "object") return null;
  const o = x as ListItem;
  return typeof o.id === "string" && o.id ? "a|" + o.id : typeof o.t === "string" && o.t.trim() ? "t|" + o.t.trim().toLowerCase() : null;
}

/**
 * Fusionne la progression d'un autre appareil (venue de `me`) dans S : union des hauts faits (date la plus ancienne),
 * des positions, des jours, de la liste, des incontournables, des Légendes et des défis du jour ; le profil le plus récent l'emporte.
 */
export function merge(S: State, remote: unknown): void {
  try {
    const r = (typeof remote === "string" ? JSON.parse(remote) : remote || {}) as Partial<State> & Record<string, any>;
    Object.entries(r.unlocked || {}).forEach(([k, v]) => { if (!S.unlocked[k] || v.at < S.unlocked[k].at) S.unlocked[k] = v; });
    if (!S.earned || typeof S.earned !== "object") S.earned = {};
    Object.entries(r.earned || {}).forEach(([k, v]) => {
      if (v && typeof v.at === "number" && !S.unlocked[k] && (!S.earned[k] || v.at < S.earned[k].at)) S.earned[k] = v;
    });
    const seen = new Set(S.checkins.map((c) => c.at));
    (r.checkins || []).forEach((c) => { if (!seen.has(c.at)) S.checkins.push(c); });
    S.checkins.sort((a, b) => a.at - b.at);
    if (S.checkins.length > CHECKINS_MAX) S.checkins = S.checkins.slice(-CHECKINS_MAX);
    S.days = [...new Set([...(S.days || []), ...(r.days || [])])];
    if (!Array.isArray(S.list)) S.list = [];
    (Array.isArray(r.list) ? r.list : []).forEach((x) => {
      const k = listKey(x);
      if (!k) return;
      const m = S.list.find((y) => listKey(y) === k);
      if (!m) { if (S.list.length < LIST_MAX) S.list.push(x); }
      else { if (typeof x.at === "number" && x.at < m.at) m.at = x.at; if (x.done && !m.done) m.done = x.done; }
    });
    if (!S.spots || typeof S.spots !== "object") S.spots = {};
    if (r.spots && typeof r.spots === "object")
      Object.entries(r.spots).forEach(([q, v]) => { if (/^Q\d{1,12}$/.test(q) && Array.isArray(v) && !S.spots[q]) S.spots[q] = v; });
    if (typeof r.hrs === "number") S.hrs = (S.hrs | 0) | (r.hrs & 0xffffff);
    if (r.legends && typeof r.legends === "object") {
      const m = (S.legends && typeof S.legends === "object" ? S.legends : {}) as Record<string, { at: number }>;
      Object.entries(r.legends as Record<string, any>).forEach(([k, v]) => { if (v && typeof v.at === "number" && (!m[k] || v.at < m[k].at)) m[k] = { at: v.at }; });
      S.legends = m;
    }
    // Les défis du jour relevés : un par jour, le plus ancien l'emporte
    if (r.daily && typeof r.daily === "object") {
      const m = (S.daily && typeof S.daily === "object" ? S.daily : {}) as Record<string, { id: string; at: number }>;
      Object.entries(r.daily as Record<string, any>).forEach(([k, v]) => {
        if (/^\d{4}-\d\d-\d\d$/.test(k) && v && typeof v.id === "string" && typeof v.at === "number" && (!m[k] || v.at < m[k].at)) m[k] = { id: v.id.slice(0, 80), at: v.at };
      });
      S.daily = m;
    }
    if (!S.listName && typeof r.listName === "string") S.listName = r.listName.slice(0, 60);
    if (!S.home && r.home) S.home = r.home;
    if (r.profile && (r.profile._t || 0) > ((S.profile && S.profile._t) || 0)) S.profile = Object.assign(fresh().profile, r.profile);
    if (!S.pseudo && r.pseudo) S.pseudo = r.pseudo;
  } catch {
    /* sauvegarde illisible : on garde l'état local */
  }
}

/* ---------- Ma liste ---------- */

export const inList = (S: State, id: string) => (S.list || []).some((x) => x.id === id);
export const listTitle = (S: State) => (S.listName || "").trim() || "Ma liste";
/** Le nom de la liste dans l'app : « Ma liste de rêves » tant que le joueur ne l'a pas renommée (la PWA dit « Ma liste »). */
export const dreamsTitle = (S: State) => (S.listName || "").trim() || "Ma liste de rêves";

/** Ajoute un haut fait à Ma liste. Renvoie false s'il y est déjà ou si la liste est pleine. */
export function listAdd(S: State, a: Achievement, now: number): boolean {
  if (!a || !a.id) return false;
  if (!Array.isArray(S.list)) S.list = [];
  if (inList(S, a.id) || S.list.length >= LIST_MAX) return false;
  if (a.spot) rememberSpot(S, a.spot);
  S.list.push({ id: a.id, at: now });
  return true;
}

export function listRemove(S: State, id: string): void {
  S.list = (S.list || []).filter((x) => x.id !== id);
  if (id.startsWith("spot:") && !S.unlocked[id] && S.spots) delete S.spots[id.slice(5)];
}

/** Ajoute une idée perso (80 caractères au plus). */
export function listAddText(S: State, text: string, now: number): boolean {
  const t = String(text || "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!t) return false;
  if (!Array.isArray(S.list)) S.list = [];
  if (S.list.length >= LIST_MAX || S.list.some((x) => listKey(x) === "t|" + t.toLowerCase())) return false;
  S.list.push({ t, at: now });
  return true;
}

export const listItemDone = (S: State, x: ListItem) => (x.id ? !!S.unlocked[x.id] : !!x.done);

export function listStats(S: State, byId: Record<string, Achievement>): { total: number; done: number } {
  let total = 0, done = 0;
  (S.list || []).forEach((x) => {
    if (x.id && !byId[x.id]) return;
    if (!x.id && !x.t) return;
    total++;
    if (listItemDone(S, x)) done++;
  });
  return { total, done };
}
