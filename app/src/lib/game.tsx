/* eslint-disable react-hooks/refs --
   La progression vit dans des refs (comme la variable S de la PWA) et un compteur « version » relance l'affichage
   à chaque changement : c'est voulu, et plus rapide que de recopier tout l'état à chaque haut fait. */
// La mémoire du jeu : la progression (sur le téléphone et sur le serveur), le compte sans mot de passe,
// et les actions du joueur. Toutes les règles viennent de @dehors/core, comme dans la PWA.
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import {
  LIST_PACKS, NO_PLUS, STORAGE_KEY, byIdOf, cascade, catalog, checkin as coreCheckin, cityAt, cityByName, cityCollection, earnLegend, facts, fresh, hashStr,
  isKey, lastCity, listAdd, listAddText, listRemove, loadState, merge, nearKey, newKey, plusFromMe, publicProfile, rankInfo, seasonPlusOK, serverState,
  spotAch, spotFrom, spotsNearArgs, spotsSearchArgs, streakNow, totals, unlock, type Achievement, type Ctx, type Facts, type GameEvent, type MedalLevel,
  type PlusStatus, type RankInfo, type Spot, type State, type Streak, type Totals, type Venue,
} from "@dehors/core";
import { loadVenues, rpc } from "./api";
import { enableReminder, disableReminder, loadRemindPref, syncReminder, type RemindPref } from "./reminder";

const ACCT_KEY = "dehors_acct";
const SPOTS_KEY = "dehors_spots";

interface Acct { k: string | null; ok: boolean; rev: number | null; id: string | null; h: string; e: string | null; admin: boolean; plus: PlusStatus }
const noAcct = (): Acct => ({ k: null, ok: false, rev: null, id: null, h: "", e: null, admin: false, plus: NO_PLUS });

/** Une notification à montrer : haut fait débloqué, récompense en attente, nouveau rang ou simple message. */
export type Toast =
  | { kind: "unlock"; a: Achievement }
  | { kind: "earned"; a: Achievement }
  | { kind: "rank"; title: string }
  /** Nouvelle médaille d'une collection (title : l'album, ou la ville pour toute sa collection). */
  | { kind: "medal"; level: MedalLevel; title: string; icon: string; city: string; k: string }
  /** Ville faite à 100 % : le titre « Légende de… ». */
  | { kind: "legend"; city: string }
  | { kind: "info"; text: string; error?: boolean };

export interface Game {
  ready: boolean;
  S: State;
  L: Achievement[];
  byId: Record<string, Achievement>;
  F: Facts;
  T: Totals;
  R: RankInfo;
  ctx: Ctx;
  venues: Venue[];
  plus: PlusStatus;
  account: { key: string | null; ok: boolean; email: string | null };
  /** Incontournables autour de la dernière position validée. */
  nearSpots: Spot[];
  /** La série en cours : jours de suite avec une position validée. */
  streak: Streak;
  /** Le rappel du soir : "on", "off", ou null tant que le joueur n'a pas choisi. */
  remind: RemindPref;
  /** Active (avec l'autorisation de l'iPhone) ou coupe le rappel du soir. */
  setReminder: (on: boolean) => Promise<boolean>;
  locating: boolean;
  toasts: Toast[];
  dropToast: () => void;
  say: (text: string, error?: boolean) => void;
  /** « Je suis là » : lit le GPS et valide tout ce qui est à portée. */
  checkinNow: () => Promise<void>;
  /** Valide un haut fait sur l'honneur (appui long). */
  honor: (id: string) => void;
  toggleList: (a: Achievement) => boolean;
  addIdea: (text: string) => boolean;
  removeFromList: (id: string) => void;
  /** Coche ou décoche une idée perso de Ma liste. */
  toggleIdea: (t: string) => void;
  removeIdea: (t: string) => void;
  /** Ajoute tout un pack (100 choses à faire…) ; renvoie le nombre de hauts faits ajoutés. */
  addPack: (k: string) => number;
  setListName: (name: string) => void;
  setProfile: (patch: Partial<State["profile"]>) => void;
  choosePseudo: (pseudo: string) => Promise<{ ok: boolean; error?: string }>;
  restore: (code: string) => Promise<{ ok: boolean; error?: string }>;
  spotsCity: (city: string) => Promise<Spot[]>;
  spotsSearch: (q: string) => Promise<Spot[]>;
  /** Rend des incontournables consultables (fiche, carte) sans les compter dans le pourcentage. */
  showSpots: (list: Spot[]) => void;
  publicMe: () => ReturnType<typeof publicProfile>;
}

const GameContext = createContext<Game | null>(null);
export function useGame(): Game {
  const g = useContext(GameContext);
  if (!g) throw new Error("useGame hors de GameProvider");
  return g;
}

/* ---------- Incontournables (cache sur le téléphone, 7 jours ; une liste vide, 6 heures) ---------- */
type SpotCache = Record<string, { at: number; rows: unknown[] }>;
let spotCache: SpotCache = {};
const spotMem: Record<string, Spot[]> = {};
/** Ce qui a été gardé avant cette date est redemandé : le serveur a changé (parcs et nature dans les 149 villes, langues retirées, le 4/12/2026). */
const SPOTS_SINCE = Date.UTC(2026, 11, 4, 22, 20);
async function spotsLoad(k: string, fn: string, args: Record<string, unknown>): Promise<Spot[]> {
  const c = spotCache[k], ttl = c && c.rows.length ? 7 * 864e5 : 6 * 36e5, fresh1 = c && c.at > SPOTS_SINCE && Date.now() - c.at < ttl;
  if (c && !spotMem[k]) spotMem[k] = c.rows.map(spotFrom).filter(Boolean) as Spot[];
  if (spotMem[k] && fresh1) return spotMem[k];
  try {
    const rows = await rpc<unknown[]>(fn, args);
    if (Array.isArray(rows)) {
      spotCache[k] = { at: Date.now(), rows };
      const keep = Object.keys(spotCache).sort((a, b) => spotCache[b].at - spotCache[a].at).slice(0, 30);
      spotCache = Object.fromEntries(keep.map((x) => [x, spotCache[x]]));
      AsyncStorage.setItem(SPOTS_KEY, JSON.stringify(spotCache)).catch(() => {});
      spotMem[k] = rows.map(spotFrom).filter(Boolean) as Spot[];
    }
  } catch { /* hors ligne : on garde ce qu'on a */ }
  return spotMem[k] || [];
}

export function GameProvider({ children }: { children: ReactNode }) {
  const S = useRef<State>(fresh());
  const acct = useRef<Acct>(noAcct());
  const [version, bump] = useReducer((x: number) => x + 1, 0);
  const [ready, setReady] = useState(false);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [nearSpots, setNearSpots] = useState<Spot[]>([]);
  const [locating, setLocating] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [seen, setSeen] = useState<Record<string, Spot>>({});
  const [remind, setRemind] = useState<RemindPref>(null);
  /** Les incontournables des villes déjà ouvertes (spots_city), pour suivre leurs collections. */
  const cityMem = useRef<Record<string, Spot[]>>({});
  /** La dernière médaille vue de chaque album (« Marseille|parcs »), pour annoncer les nouvelles. */
  const medals = useRef<Record<string, MedalLevel>>({});
  const venuesRef = useRef<Venue[]>([]);
  venuesRef.current = venues;
  const sync = useRef({ timer: null as ReturnType<typeof setTimeout> | null, busy: false, again: false, boardJSON: "", conflicts: 0, lastUnlock: null as null | { t: string; at: number } });

  const makeCtx = useCallback((): Ctx => {
    const now = Date.now(), p = acct.current.plus;
    return { state: S.current, now, venues: venuesRef.current, plusOn: true, authOn: true, seasonPlusOK: seasonPlusOK(p, now), secured: !!acct.current.e };
  }, []);

  const saveLocal = useCallback(() => {
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(S.current)).catch(() => {});
    AsyncStorage.setItem(ACCT_KEY, JSON.stringify(acct.current)).catch(() => {});
  }, []);

  const push = useCallback((t: Toast | Toast[]) => setToasts((q) => q.concat(t)), []);
  const say = useCallback((text: string, error = false) => push({ kind: "info", text, error }), [push]);

  const scheduleRef = useRef<() => void>(() => {});

  /* ---------- Envoi au serveur (fonction save), avec fusion en cas de conflit ---------- */
  const doSync = useCallback(async (): Promise<void> => {
    const a = acct.current, st = sync.current;
    if (!a.ok || !a.k) return;
    if (st.busy) { st.again = true; return; }
    st.busy = true;
    let merged = false;
    try {
      const ctx = makeCtx(), L = catalog(ctx), T = totals(L, ctx), pp = publicProfile(S.current, T, byIdOf(L), a.plus, ctx.now);
      const player: Record<string, unknown> = { avatar: pp.avatar, color: pp.color, title: pp.title, bio: pp.bio, showcase: pp.showcase, points: T.pts, count: T.got, since: pp.since };
      if (st.lastUnlock) player.last = st.lastUnlock;
      const pj = JSON.stringify(player), sh = hashStr(JSON.stringify(S.current)), args: Record<string, unknown> = { p_key: a.k };
      if (pj !== st.boardJSON) args.p_player = player;
      if (sh !== a.h) { args.p_state = serverState(S.current); args.p_rev = a.rev; }
      if (!args.p_player && !args.p_state) return;
      const r = await rpc("save", args);
      if (r && r.ok) {
        st.conflicts = 0;
        if (args.p_state) { a.rev = r.rev; a.h = sh; }
        if (args.p_player) st.boardJSON = pj;
        saveLocal();
      } else if (r && r.error === "conflict" && st.conflicts < 4) {
        st.conflicts++; merge(S.current, r.state); a.rev = r.rev; merged = true; st.again = true;
      } else if (r && r.error === "key") {
        acct.current = noAcct(); saveLocal(); st.again = true;
      }
    } catch { /* hors ligne : on réessaiera */ } finally {
      st.busy = false;
      if (st.again) { st.again = false; if (merged) { cascade(makeCtx()); saveLocal(); bump(); } scheduleRef.current(); }
    }
  }, [makeCtx, saveLocal]);

  const schedule = useCallback(() => {
    const st = sync.current;
    if (st.timer) clearTimeout(st.timer);
    st.timer = setTimeout(() => { doSync(); }, 900);
  }, [doSync]);
  scheduleRef.current = schedule;

  /**
   * Les médailles gagnées dans les collections des villes suivies, et les villes finies (Légendes).
   * Sans `announce`, on note seulement où en sont les albums ; une Légende, elle, s'annonce toujours.
   */
  const medalNews = useCallback((cities: string[], announce: boolean): Toast[] => {
    const out: Toast[] = [];
    const ctx = makeCtx(), byId = byIdOf(catalog(ctx));
    cities.forEach((city) => {
      const c = cityByName(city), spots = cityMem.current[city];
      if (!c || !spots) return;
      const col = cityCollection(c, spots, byId, S.current);
      [col.all, ...col.albums].forEach((al) => {
        const key = city + "|" + al.k, prev = medals.current[key];
        medals.current[key] = al.medal;
        // L'or de toute la ville, c'est la Légende : annoncée à part
        if (announce && prev != null && al.medal > prev && !(al.k === "tout" && al.medal === 3))
          out.push({ kind: "medal", level: al.medal, title: al.k === "tout" ? city : al.title, icon: al.icon, city, k: al.k });
      });
      if (earnLegend(S.current, col, ctx.now)) out.push({ kind: "legend", city });
    });
    return out;
  }, [makeCtx]);

  /** Après chaque changement : déblocages en chaîne, notifications, sauvegarde, envoi. */
  const commit = useCallback((events: GameEvent[] = []) => {
    const ctx = makeCtx();
    cascade(ctx, events);
    const out: Toast[] = events.map((e) => (e.type === "earned" ? { kind: "earned", a: e.a } : { kind: "unlock", a: e.a }));
    const unlocked = events.filter((e) => e.type === "unlock");
    if (unlocked.length) sync.current.lastUnlock = { t: unlocked[unlocked.length - 1].a.title, at: ctx.now };
    const rk = rankInfo(totals(catalog(ctx), ctx).pts);
    if (S.current.rankSeen != null && rk.i > S.current.rankSeen && out.length) out.push({ kind: "rank", title: rk.cur[1] });
    S.current.rankSeen = rk.i;
    out.push(...medalNews(Object.keys(cityMem.current), true));
    if (out.length) { push(out); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }
    saveLocal();
    bump();
    schedule();
  }, [makeCtx, medalNews, push, saveLocal, schedule]);

  /** Garde les incontournables d'une ville pour suivre sa collection. Une ville déjà finie donne tout de suite sa Légende. */
  const rememberCity = useCallback((city: string, spots: Spot[]) => {
    // Liste vide : hors ligne, ou rien de connu. On ne juge pas une collection sur une liste incomplète.
    if (!spots.length) return;
    cityMem.current[city] = spots;
    const news = medalNews([city], false);
    if (news.length) {
      push(news);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      saveLocal();
      bump();
      schedule();
    }
  }, [medalNews, push, saveLocal, schedule]);

  /* ---------- Compte : création, ouverture, récupération ---------- */
  const register = useCallback(async (pseudo: string): Promise<{ ok: boolean; error?: string; pseudo?: string }> => {
    const a = acct.current;
    if (!a.k || a.ok) acct.current = { ...noAcct(), k: newKey(Crypto.getRandomValues(new Uint8Array(16))) };
    saveLocal();
    let r: any = null;
    try { r = await rpc("register", { p_key: acct.current.k, p_pseudo: pseudo }); } catch { return { ok: false, error: "net" }; }
    if (r && r.ok) { Object.assign(acct.current, { ok: true, id: r.id, rev: typeof r.rev === "number" ? r.rev : null }); saveLocal(); return { ok: true, pseudo: r.pseudo }; }
    if (r && r.error === "taken") {
      // Peut-être notre propre demande, arrivée sans que la réponse revienne
      try { const me = await rpc("me", { p_key: acct.current.k }); if (me) { Object.assign(acct.current, { ok: true, id: me.id, rev: null }); saveLocal(); return { ok: true, pseudo: me.pseudo }; } } catch { /* rien */ }
    }
    return { ok: false, error: (r && r.error) || "net" };
  }, [saveLocal]);

  const openAccount = useCallback(async (): Promise<boolean> => {
    const a = acct.current;
    let me: any;
    try { me = await rpc("me", { p_key: a.k, p_rev: a.rev }); } catch { return false; }
    if (!me) { acct.current = noAcct(); saveLocal(); if (S.current.pseudo) { const r = await register(S.current.pseudo); if (r.ok && r.pseudo) S.current.pseudo = r.pseudo; } return false; }
    Object.assign(a, { id: me.id, admin: !!me.admin, e: me.email || null, plus: plusFromMe(me) });
    if (me.state) { merge(S.current, me.state); a.h = ""; }
    a.rev = me.rev;
    if (me.pseudo) S.current.pseudo = me.pseudo;
    saveLocal();
    return true;
  }, [register, saveLocal]);

  const choosePseudo = useCallback(async (pseudo: string) => {
    const r = await register(pseudo);
    if (r.ok) { S.current.pseudo = r.pseudo || pseudo; sync.current.boardJSON = ""; acct.current.h = ""; commit(); return { ok: true }; }
    return { ok: false, error: r.error };
  }, [register, commit]);

  const restore = useCallback(async (code: string) => {
    let me: any = null;
    try { me = await rpc("me", { p_key: code }); } catch { return { ok: false, error: "net" }; }
    if (!me) return { ok: false, error: "unknown" };
    acct.current = { k: code, ok: true, id: me.id, rev: me.rev, h: "", e: me.email || null, admin: !!me.admin, plus: plusFromMe(me) };
    if (me.state) merge(S.current, me.state);
    S.current.pseudo = me.pseudo;
    sync.current.boardJSON = "";
    commit();
    say("Bon retour, " + me.pseudo + " !");
    return { ok: true };
  }, [commit, say]);

  /* ---------- Démarrage ---------- */
  useEffect(() => {
    (async () => {
      try {
        const [s, a, sp] = await Promise.all([AsyncStorage.getItem(STORAGE_KEY), AsyncStorage.getItem(ACCT_KEY), AsyncStorage.getItem(SPOTS_KEY)]);
        S.current = loadState(s);
        try { const o = JSON.parse(a || "null"); if (o && isKey(o.k)) acct.current = { ...noAcct(), ...o, plus: { ...NO_PLUS, ...(o.plus || {}) } }; } catch { /* compte illisible */ }
        try { spotCache = JSON.parse(sp || "{}") || {}; } catch { spotCache = {}; }
      } finally {
        setReady(true);
      }
      loadVenues().then(setVenues).catch(() => {});
      if (acct.current.k && acct.current.ok) { if (await openAccount()) commit(); }
      else if (S.current.pseudo) { const r = await register(S.current.pseudo); if (r.ok) commit(); }
    })();
    const sub = AppState.addEventListener("change", (st) => { if (st === "active" && acct.current.ok) openAccount().then((ok) => ok && commit()); });
    loadRemindPref().then(setRemind).catch(() => {});
    return () => sub.remove();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Les incontournables autour de la dernière position connue, et ceux de sa ville pour suivre sa collection
  // (le cache renvoie la même liste tant que la position ne change pas : pas d'affichage en trop)
  useEffect(() => {
    const last = S.current.checkins[S.current.checkins.length - 1];
    if (!ready || !last) return;
    spotsLoad(nearKey(last.lat, last.lng), "spots_near", spotsNearArgs(last.lat, last.lng)).then(setNearSpots);
    const lc = lastCity(S.current);
    if (lc && !cityMem.current[lc]) spotsLoad("c:" + lc, "spots_city", { p_city: lc }).then((r) => rememberCity(lc, r));
  }, [ready, version]); // eslint-disable-line react-hooks/exhaustive-deps

  // Le rappel du soir suit la série : reprogrammé à chaque changement
  useEffect(() => {
    if (ready) syncReminder(S.current, Date.now(), remind);
  }, [ready, version, remind]);

  /* ---------- Actions ---------- */
  const checkinNow = useCallback(async () => {
    if (locating) return;
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") { say("Autorise la localisation dans les réglages pour valider tes découvertes.", true); return; }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const c = pos.coords;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      // La ville où tu es : sa collection est notée avant la validation, pour annoncer les médailles gagnées
      const here = cityAt(c.latitude, c.longitude);
      let near: Spot[] = [], online = true;
      try {
        const [n, cs] = await Promise.all([
          spotsLoad(nearKey(c.latitude, c.longitude), "spots_near", spotsNearArgs(c.latitude, c.longitude)),
          here ? spotsLoad("c:" + here[0], "spots_city", { p_city: here[0] }) : Promise.resolve(null),
        ]);
        near = n;
        if (here && cs) rememberCity(here[0], cs);
      } catch { online = false; }
      const ctx = makeCtx();
      const res = coreCheckin(ctx, c, { nearSpots: near, online });
      setNearSpots(near);
      commit(res.events);
      if (res.nothingNew) say(res.city ? "Tu es à " + res.city[0] + ", déjà dans ta collection. Va voir plus loin !" : "Position enregistrée. Aucune ville connue ici, mais l'aventure continue.");
    } catch {
      say("Position introuvable. Réessaie dehors, loin des murs épais.", true);
    } finally {
      setLocating(false);
    }
  }, [locating, makeCtx, commit, rememberCity, say]);

  const honor = useCallback((id: string) => {
    const ctx = makeCtx(), L = catalog(ctx), a = L.find((x) => x.id === id);
    if (!a || !a.honor) return;
    const events: GameEvent[] = [];
    unlock(id, L, ctx, events);
    commit(events);
  }, [makeCtx, commit]);

  const toggleList = useCallback((a: Achievement) => {
    const inL = S.current.list.some((x) => x.id === a.id);
    if (inL) listRemove(S.current, a.id); else if (!listAdd(S.current, a, Date.now())) { say("Ta liste est pleine (300 idées).", true); return false; }
    Haptics.selectionAsync().catch(() => {});
    commit();
    return !inL;
  }, [commit, say]);

  const addIdea = useCallback((t: string) => { const ok = listAddText(S.current, t, Date.now()); if (ok) commit(); return ok; }, [commit]);
  const removeFromList = useCallback((id: string) => { listRemove(S.current, id); commit(); }, [commit]);
  const toggleIdea = useCallback((t: string) => {
    const x = S.current.list.find((i) => !i.id && i.t === t);
    if (!x) return;
    x.done = x.done ? 0 : Date.now();
    if (x.done) { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); say("Bravo, une chose de plus de faite !"); }
    commit();
  }, [commit, say]);
  const removeIdea = useCallback((t: string) => { S.current.list = S.current.list.filter((i) => i.id || i.t !== t); commit(); }, [commit]);
  const addPack = useCallback((k: string) => {
    const ctx = makeCtx(), byId = byIdOf(catalog(ctx)), pack = LIST_PACKS.find((p) => p.k === k);
    if (!pack) return 0;
    let n = 0;
    pack.ids.forEach((id) => { if (byId[id] && listAdd(S.current, byId[id], ctx.now)) n++; });
    if (n) commit();
    return n;
  }, [makeCtx, commit]);
  const setListName = useCallback((n: string) => { S.current.listName = n.slice(0, 60); commit(); }, [commit]);
  const setProfile = useCallback((patch: Partial<State["profile"]>) => { S.current.profile = { ...S.current.profile, ...patch, _t: Date.now() }; commit(); }, [commit]);
  const spotsCity = useCallback(
    (city: string) => spotsLoad("c:" + city, "spots_city", { p_city: city }).then((r) => { rememberCity(city, r); return r; }),
    [rememberCity]
  );
  const setReminder = useCallback(async (on: boolean) => {
    if (!on) { await disableReminder(); setRemind("off"); return false; }
    const ok = await enableReminder();
    setRemind(ok ? "on" : "off");
    say(ok ? "C'est noté : à 19 h, je te préviens si ta série est en danger." : "Autorise les notifications dans les Réglages de ton iPhone pour recevoir le rappel.", !ok);
    return ok;
  }, [say]);
  const spotsSearch = useCallback(async (q: string) => {
    const last = S.current.checkins[S.current.checkins.length - 1];
    const args = spotsSearchArgs(q, last);
    if (!args) return [];
    try { const rows = await rpc<unknown[]>("spots_search", args); return (Array.isArray(rows) ? rows : []).map(spotFrom).filter(Boolean) as Spot[]; } catch { return []; }
  }, []);

  const showSpots = useCallback((list: Spot[]) => {
    setSeen((m) => (list.every((x) => m[x.qid]) ? m : { ...m, ...Object.fromEntries(list.map((x) => [x.qid, x])) }));
  }, []);

  const value = useMemo<Game>(() => {
    const ctx = makeCtx(), L = catalog(ctx), F = facts(L, ctx), T = totals(L, ctx);
    // Les incontournables proches sont consultables (fiche, carte) sans entrer dans le pourcentage, comme dans la PWA
    const byId = byIdOf(L);
    nearSpots.concat(Object.values(seen)).forEach((sp) => { byId["spot:" + sp.qid] = byId["spot:" + sp.qid] || spotAch(sp); });
    return {
      ready, S: S.current, L, byId, F, T, R: rankInfo(T.pts), ctx, venues, plus: acct.current.plus,
      account: { key: acct.current.k, ok: acct.current.ok, email: acct.current.e },
      nearSpots, streak: streakNow(S.current, ctx.now), remind, setReminder, locating, toasts, dropToast: () => setToasts((q) => q.slice(1)), say,
      checkinNow, honor, toggleList, addIdea, removeFromList, toggleIdea, removeIdea, addPack, setListName, setProfile, choosePseudo, restore, spotsCity, spotsSearch, showSpots,
      publicMe: () => publicProfile(S.current, T, byId, acct.current.plus, ctx.now),
    };
  }, [version, ready, venues, nearSpots, seen, locating, toasts, remind]); // eslint-disable-line react-hooks/exhaustive-deps

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}
