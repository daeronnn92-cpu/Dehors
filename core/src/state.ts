// La progression : création, lecture d'une sauvegarde, fusion entre appareils, Ma liste.
import type { Achievement, ListItem, Profile, SpotRow, State } from "./types";
import { rememberSpot } from "./spots";
import { cleanAll, cutText } from "./util";

export const STORAGE_KEY = "dehors_v1";
export const LIST_MAX = 300;
export const CHECKINS_MAX = 300;
/** Lignes supprimées de la liste dont on garde la trace, les plus récentes. */
export const GONE_MAX = 300;

export function fresh(): State {
  return {
    pseudo: "", unlocked: {}, earned: {}, checkins: [], home: null, days: [], list: [], listName: "", spots: {}, hrs: 0,
    profile: { avatar: "🧭", color: "#C8B8F6", title: "", bio: "", showcase: [], _t: 0 },
  };
}

/** Relit une sauvegarde (texte JSON ou objet) en complétant ce qui manque, comme load() dans la PWA. Un texte abîmé est réparé. */
export function loadState(saved: unknown): State {
  try {
    const parsed = typeof saved === "string" ? JSON.parse(saved || "{}") : saved || {};
    const o = Object.assign(fresh(), cleanAll(parsed)) as State;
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

const num = (x: unknown) => (typeof x === "number" && x > 0 ? x : 0);
/** L'heure où une idée a été cochée ou décochée pour la dernière fois, et celle du dernier geste sur la ligne. */
const ticked = (x: ListItem) => Math.max(num(x.done), num(x.un));
const touched = (x: ListItem) => Math.max(num(x.at), num(x.up), ticked(x));

const look = (p: Profile) => [p.avatar, p.color, p.title, p.bio].concat(p.showcase || []).join("|");

/** Réunit les lignes supprimées sur deux téléphones : pour chacune, le dernier geste gagne (supprimée, ou remise). À la même
 *  milliseconde, la ligne reste. Ici comme pour le nom et le profil, une égalité se tranche pareil sur tous les téléphones. */
function mergeGone(...from: unknown[]): Record<string, number> {
  const all = new Map<string, number>();
  from.forEach((m) => {
    if (!m || typeof m !== "object") return;
    Object.entries(m).forEach(([k, t]) => {
      if (!/^[at]\|/.test(k) || typeof t !== "number") return;
      const d = Math.abs(t) - Math.abs(all.get(k) || 0);
      if (d > 0 || (!d && t < 0)) all.set(k, t);
    });
  });
  return Object.fromEntries([...all].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, GONE_MAX));
}

/**
 * Fusionne la progression d'un autre appareil (venue de `me`) dans S : union des hauts faits (date la plus ancienne),
 * des positions, des jours, de la liste, des incontournables, des Légendes et des défis du jour ; le profil le plus récent l'emporte.
 * Dans l'app, une ligne supprimée ou décochée et le nom de la liste suivent aussi le dernier geste (gone, un, up, nameAt) : la PWA
 * ne connaît pas ces traces, et sans elles le résultat est le même que le sien.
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
    const gone = mergeGone(S.gone, r.gone);
    // Supprimée sur un téléphone, une ligne ne revient de l'autre que s'il y a touché après
    const alive = (x: ListItem) => {
      const t = gone[listKey(x) || ""] || 0;
      if (t > 0 && touched(x) <= t) return false;
      if (t > 0 && x.done && ticked(x) <= t) x.done = 0; // notée de nouveau depuis : elle est à refaire, l'ancienne coche ne compte plus
      return true;
    };
    if (Object.keys(gone).length) { S.gone = gone; S.list = S.list.filter(alive); }
    (Array.isArray(r.list) ? r.list : []).forEach((x) => {
      const k = listKey(x);
      if (!k || !alive(x)) return;
      const m = S.list.find((y) => listKey(y) === k);
      if (!m) { if (S.list.length < LIST_MAX) S.list.push(x); return; }
      const last = Math.max(touched(m), touched(x));
      if (typeof x.at === "number" && x.at < m.at) m.at = x.at;
      // Cochée ici, décochée là-bas : le dernier geste gagne
      const d = ticked(x) - ticked(m);
      if (d > 0 || (!d && x.done && !m.done)) { m.done = x.done; if (x.un) m.un = x.un; else delete m.un; }
      // La première date reste, mais une suppression faite entre les deux ne doit pas l'emporter
      if (last > touched(m)) m.up = last;
    });
    if (!S.spots || typeof S.spots !== "object") S.spots = {};
    if (r.spots && typeof r.spots === "object")
      Object.entries(r.spots).forEach(([q, v]) => { if (/^Q\d{1,12}$/.test(q) && Array.isArray(v) && !S.spots[q]) S.spots[q] = v; });
    // Un incontournable retiré de la liste s'oublie ici aussi, sauf s'il est débloqué
    Object.keys(gone).forEach((k) => { const id = k.slice(2); if (gone[k] > 0 && id.startsWith("spot:") && !S.unlocked[id] && !inList(S, id)) delete S.spots[id.slice(5)]; });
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
    if (typeof r.listName === "string") {
      const d = num(r.nameAt) - num(S.nameAt), dated = num(r.nameAt) > 0;
      if (d > 0 || (!d && (dated ? r.listName > S.listName : !S.listName))) { S.listName = cutText(r.listName, 60); if (dated) S.nameAt = r.nameAt; }
    }
    if (!S.home && r.home) S.home = r.home;
    if (r.profile) {
      const t = r.profile._t || 0, d = t - ((S.profile && S.profile._t) || 0);
      if (d > 0 || (!d && t && look(r.profile) > look(S.profile))) S.profile = Object.assign(fresh().profile, r.profile);
    }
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

/** L'heure d'un geste sur une ligne : toujours après ce qu'on sait déjà d'elle, même si l'autre téléphone a une horloge en avance. */
const after = (S: State, k: string, now: number) => Math.max(now, Math.abs(S.gone?.[k] || 0) + 1);

/** Ajoute un haut fait à Ma liste. Renvoie false s'il y est déjà ou si la liste est pleine. */
export function listAdd(S: State, a: Achievement, now: number): boolean {
  if (!a || !a.id) return false;
  if (!Array.isArray(S.list)) S.list = [];
  if (inList(S, a.id) || S.list.length >= LIST_MAX) return false;
  if (a.spot) rememberSpot(S, a.spot);
  S.list.push({ id: a.id, at: after(S, "a|" + a.id, now) });
  return true;
}

export function listRemove(S: State, id: string): void {
  S.list = (S.list || []).filter((x) => x.id !== id);
  if (id.startsWith("spot:") && !S.unlocked[id] && S.spots) delete S.spots[id.slice(5)];
}

/** Ajoute une idée perso (80 caractères au plus). */
export function listAddText(S: State, text: string, now: number): boolean {
  const t = cutText(String(text || "").replace(/\s+/g, " ").trim(), 80);
  if (!t) return false;
  if (!Array.isArray(S.list)) S.list = [];
  if (S.list.length >= LIST_MAX || S.list.some((x) => listKey(x) === "t|" + t.toLowerCase())) return false;
  S.list.push({ t, at: after(S, "t|" + t.toLowerCase(), now) });
  return true;
}

/* Les gestes de l'app sur la liste. Chacun laisse son heure, pour que l'autre téléphone suive au lieu de l'annuler (merge). */

/** Une ligne supprimée, avec sa place et son incontournable, pour pouvoir la remettre (« Annuler »). */
export interface GoneItem { x: ListItem; i: number; spot?: SpotRow }

/** Supprime une ligne (haut fait ou idée). Renvoie de quoi la remettre, ou null si elle n'y est pas. */
export function listDrop(S: State, x: ListItem, now: number): GoneItem | null {
  const k = listKey(x), i = (S.list || []).findIndex((y) => listKey(y) === k);
  if (!k || i < 0) return null;
  const y = S.list[i], spot = y.id && y.id.startsWith("spot:") ? S.spots?.[y.id.slice(5)] : undefined;
  if (y.id) listRemove(S, y.id); else S.list = S.list.filter((z) => listKey(z) !== k);
  S.gone = mergeGone(S.gone, { [k]: Math.max(after(S, k, now), touched(y)) });
  return { x: y, i, spot };
}

/** Remet une ligne qu'on vient de supprimer, à sa place. */
export function listPutBack(S: State, { x, i, spot }: GoneItem, now: number): boolean {
  const k = listKey(x);
  if (!k || S.list.some((y) => listKey(y) === k)) return false;
  S.list.splice(Math.min(i, S.list.length), 0, x);
  if (x.id && spot) S.spots = { ...S.spots, [x.id.slice(5)]: spot };
  S.gone = mergeGone(S.gone, { [k]: -after(S, k, now) });
  return true;
}

/** Coche ou décoche une idée perso. Renvoie true si elle vient d'être cochée. */
export function listTick(S: State, t: string, now: number): boolean {
  const x = S.list.find((y) => !y.id && y.t === t);
  if (!x) return false;
  const at = Math.max(now, touched(x) + 1);
  if (x.done) { x.done = 0; x.un = at; return false; }
  x.done = at;
  delete x.un;
  return true;
}

/** Change le profil (avatar, couleur, titre, bio, vitrine) : le dernier changement gagne sur l'autre téléphone. */
export function setLook(S: State, patch: Partial<Profile>, now: number): void {
  S.profile = { ...S.profile, ...patch, _t: Math.max(now, num(S.profile._t) + 1) };
}

/** Donne un nom à la liste (vide : « Ma liste de rêves »). */
export function listRename(S: State, name: string, now: number): void {
  S.listName = cutText(name, 60);
  S.nameAt = Math.max(now, num(S.nameAt) + 1);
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
