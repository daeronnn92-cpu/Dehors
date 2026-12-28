/* eslint-disable react-hooks/refs --
   La progression vit dans des refs (comme la variable S de la PWA) et un compteur « version » relance l'affichage
   à chaque changement : c'est voulu, et plus rapide que de recopier tout l'état à chaque haut fait. */
// La mémoire du jeu : la progression (sur le téléphone et sur le serveur), le compte sans mot de passe,
// et les actions du joueur. Toutes les règles viennent de @dehors/core, comme dans la PWA.
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import * as Haptics from "expo-haptics";
import { createContext, useCallback, useContext, useEffect, useEffectEvent, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import {
  HONOR_PER_DAY, LIST_PACKS, NO_PLUS, STORAGE_KEY, boardPoints, byIdOf, cascade, catalog, dayKey, checkin as coreCheckin, cityAt, cityByName, cityCollection, earnLegend,
  facts, firstWins, fresh, hashStr, honorToday, isKey, lastCity, lateSpots, lifetimeTotals, listAdd, listAddText, listDrop, listPutBack, listRename, listTick, loadState, merge, missOf, newKey, packIds, plusFromMe, pointsBreakdown, publicProfile, rankInfo, replayArrivals, reportNote, roomy,
  seasonPlusOK, serverState, setLook, spotAch, spotFrom, spotsSearchArgs, streakNow, themeMedalsWon, totals, unlock, vagueMiss, ytEarned, ytNeed, type Achievement, type Ctx,
  type Facts, type GameEvent, type GoneItem, type ListItem, type MedalLevel, type Miss, type PlusStatus, type PointsBreakdown, type RankInfo, type Spot, type State, type Streak, type Totals, type Venue,
} from "@dehors/core";
import { edge, loadVenues, noNetwork, rpc, type NetError } from "./api";
import { tellNotif } from "./ask";
import { inTime } from "./async";
import { autoAvailable, clearArrivals, disableAuto, enableAuto, loadAuto, onArrival, takeArrivals, watchAround, type AutoPref } from "./auto";
import { forgetAll } from "./forget";
import { forgetAsk } from "./offer";
import { clearSouvenirs } from "./photo";
import { clearReminders, enableReminder, disableReminder, loadRemindPref, syncReminder, type RemindPref } from "./reminder";
import { clearReports, flushReports, sendReport } from "./report";
import { spotsAround, spotsHere, spotsOfCity } from "./spots";
import { clearWaiting, keepWaiting, takeWaiting } from "./waiting";
import { allow, findMe, noPlace, readAccess, useAccess } from "./where";

const ACCT_KEY = "dehors_acct";
const REMIND_ON = "C'est noté : à 19 h, je te proposerai une sortie pour garder ta série.";

/** La chaîne YouTube reliée au compte, vérifiée par le serveur. best : le record d'abonnés vérifié (un palier atteint reste acquis). */
export interface YtInfo { title: string; subs: number; best: number; at: string; checked: string | null }
/** Une chaîne en cours de vérification : le code à mettre dans sa description. */
export interface YtPending { title: string; code: string; at: string }
/** google : l'adresse de Google pour se connecter ; google_finish : le jeton rendu par le serveur au retour de Google. */
export type YtAction = "state" | "start" | "check" | "refresh" | "unlink" | "google" | "google_finish";
export interface YtReply { ok: boolean; error?: string; yt?: YtInfo | null; pending?: YtPending | null; subs?: number; url?: string }
/** « 850 abonnés », « 12 k abonnés », « 1,2 M d'abonnés » */
export function subsLabel(n: number): string {
  if (n >= 1e6) return (Math.floor(n / 1e5) / 10).toLocaleString("fr-FR") + " M d'abonnés";
  if (n >= 1e4) return Math.floor(n / 1000) + " k abonnés";
  return n.toLocaleString("fr-FR") + (n > 1 ? " abonnés" : " abonné");
}
const ytOf = (y: any): YtInfo | null =>
  y && typeof y === "object" && y.at ? { title: String(y.title || ""), subs: +y.subs || 0, best: +y.best || +y.subs || 0, at: String(y.at), checked: y.checked ? String(y.checked) : null } : null;

interface Acct {
  k: string | null; ok: boolean; rev: number | null; id: string | null; h: string; e: string | null; admin: boolean; plus: PlusStatus; yt: YtInfo | null;
  /** La clé de l'ancien compte de ce téléphone, quand on en a rejoint un autre : à supprimer une fois tout enregistré. */
  old?: string | null;
  /** L'heure du dernier enregistrement en ligne réussi. */
  at?: number;
}
const noAcct = (): Acct => ({ k: null, ok: false, rev: null, id: null, h: "", e: null, admin: false, plus: NO_PLUS, yt: null });
/** Ce qui empêche d'enregistrer en ligne : pas de réseau, le serveur ne répond pas, ou il refuse ce qu'on lui envoie. */
export type SaveTrouble = "net" | "server" | "refused";
const troubleOf = (e: unknown): SaveTrouble => {
  const s = (e as NetError).status;
  return !s ? "net" : s >= 500 || s === 408 || s === 429 ? "server" : "refused";
};
/** Les abonnés vérifiés de la chaîne reliée (0 sans chaîne). */
const ytBest = (a: Acct) => (a.yt ? a.yt.best : 0);

/** Une notification à montrer : haut fait débloqué, récompense en attente, nouveau rang ou simple message. */
export type Toast =
  | { kind: "unlock"; a: Achievement }
  | { kind: "rank"; title: string }
  /** Nouvelle médaille d'une collection (title : l'album, ou la ville pour toute sa collection). */
  | { kind: "medal"; level: MedalLevel; title: string; icon: string; city: string; k: string }
  /** Nouvelle médaille d'une collection par thème (Stades de légende, Saveurs de France…). */
  | { kind: "theme"; level: MedalLevel; title: string; icon: string; k: string }
  /** Ville faite à 100 % : le titre « Légende de… ». */
  | { kind: "legend"; city: string }
  | { kind: "info"; text: string; error?: boolean };

export interface Game {
  ready: boolean;
  /** La progression à afficher : une copie, refaite à chaque changement. Pour la relire juste après un geste : latest(). */
  S: State;
  latest: () => State;
  L: Achievement[];
  byId: Record<string, Achievement>;
  F: Facts;
  T: Totals;
  R: RankInfo;
  /** Les points du classement : seulement les hauts faits prouvés (GPS, téléphone, lieux partenaires, chaîne YouTube). */
  boardPts: number;
  /** D'où viennent les points : prouvés (classement), sur l'honneur (dont les défis du jour) et bonus. */
  points: PointsBreakdown;
  /** Validations sur l'honneur qui restent aujourd'hui (3 par jour). */
  honorLeft: number;
  ctx: Ctx;
  venues: Venue[];
  plus: PlusStatus;
  /** lost : le serveur ne retrouve plus ce compte (supprimé depuis un autre appareil, sans doute).
   *  trouble : quelque chose attend d'être enregistré en ligne, et deux essais de suite ont échoué. */
  account: { key: string | null; ok: boolean; seen: boolean; email: string | null; admin: boolean; lost: boolean; trouble: SaveTrouble | null };
  /** L'heure du dernier enregistrement en ligne (0 : inconnue). */
  savedAt: () => number;
  /** Le serveur répond : aucun échec depuis le dernier enregistrement. */
  reachable: () => boolean;
  /** « Réessayer » : envoie tout de suite ce qui attend. true : tout est enregistré. */
  saveNow: () => Promise<boolean>;
  /** Incontournables autour de la dernière position validée. */
  nearSpots: Spot[];
  /** Les incontournables autour de toi sont chargés (ou le réseau ne répond pas) : on peut choisir le défi du jour. */
  nearReady: boolean;
  /** La série en cours : jours de suite avec une position validée. */
  streak: Streak;
  /** Le rappel du soir : "on", "off", ou null tant que le joueur n'a pas choisi. */
  remind: RemindPref;
  /** Active (avec l'autorisation de l'iPhone) ou coupe le rappel du soir. */
  setReminder: (on: boolean) => Promise<boolean>;
  /** La validation automatique (localisation « Toujours ») : "on", "off", ou null tant qu'elle n'a pas été proposée. */
  auto: AutoPref;
  /** Active (avec l'autorisation de l'iPhone) ou coupe la validation automatique. false : refusée par l'iPhone. */
  setAuto: (on: boolean) => Promise<boolean>;
  locating: boolean;
  toasts: Toast[];
  dropToast: () => void;
  /** Les tout premiers hauts faits, gagnés à l'instant : la fête (components/first.tsx) les montre ensemble. Vide sinon. */
  first: Achievement[];
  endFirst: () => void;
  say: (text: string, error?: boolean) => void;
  /** « Je suis là » : lit la position (après avoir expliqué pourquoi, la première fois) et valide tout ce qui est à portée.
   *  Renvoie ce qui a manqué et quoi faire, à dire sur place ; null si tout va bien. */
  checkinNow: () => Promise<Miss | null>;
  /** Valide un haut fait sur l'honneur (appui long), 3 par jour au plus. */
  honor: (id: string) => void;
  /** Signale un problème sur un lieu. later : pas de réseau, il partira tout seul. limit : trop pour aujourd'hui. */
  report: (id: string, why: string, note: string) => Promise<"ok" | "later" | "limit">;
  /** Relève le défi du jour (photo prise et vérifiée) : valide le haut fait s'il ne l'est pas, note le jour dans S.daily,
   *  et le signale au serveur. n : combien de joueurs l'ont relevé aujourd'hui, quand le serveur répond. */
  relever: (id: string) => Promise<{ ok: boolean; error?: "limit" | "old" | "bad"; n?: number }>;
  /** La chaîne YouTube reliée, ou null. */
  youtube: YtInfo | null;
  /** Relier (avec Google ou avec un code), vérifier, relire ou délier sa chaîne YouTube (fonction serveur youtube).
   *  extra : channel pour start, back pour google, token pour google_finish. */
  ytAction: (action: YtAction, extra?: Record<string, string>) => Promise<YtReply>;
  toggleList: (a: Achievement) => boolean;
  addIdea: (text: string) => boolean;
  /** Le premier lancement : ajoute les rêves choisis (des hauts faits) et le rêve écrit à Ma liste de rêves. */
  addDreams: (ids: string[], text?: string) => number;
  /** Coche ou décoche une idée perso de Ma liste (« Ma liste de rêves » dans l'app). */
  toggleIdea: (t: string) => void;
  /** Supprime une ligne de Ma liste ; renvoie de quoi la remettre. */
  dropLine: (x: ListItem) => GoneItem | null;
  /** Remet une ligne qu'on vient de supprimer, à sa place (« Annuler »). */
  putBack: (gone: GoneItem) => void;
  /** Ajoute tout un pack (100 choses à faire…) ; renvoie le nombre de hauts faits ajoutés. */
  addPack: (k: string) => number;
  setListName: (name: string) => void;
  setProfile: (patch: Partial<State["profile"]>) => void;
  /** later : sans réseau, on commence quand même, et le compte se crée dès qu'il revient (resync). La réponse dit si c'est le cas. */
  choosePseudo: (pseudo: string, later?: boolean) => Promise<{ ok: boolean; error?: string; later?: boolean }>;
  /** Le pseudo d'ici, pris par quelqu'un d'autre avant que son compte n'existe en ligne : l'écran d'accueil en demande un autre. */
  taken: string;
  /** Ouvre un compte avec son code de récupération (le secours). La progression d'ici s'y ajoute. */
  restore: (code: string) => Promise<{ ok: boolean; error?: string }>;
  /** Ouvre le compte relié à l'adresse de la session Auth (jeton) ; la progression d'ici s'y ajoute. join : l'ancien compte
   *  de ce téléphone disparaît ensuite. "none" : aucun compte n'est relié à cette adresse ; "auth" : session expirée. */
  loginEmail: (token: string, join?: boolean) => Promise<{ ok: boolean; error?: string }>;
  /** Se déconnecte de ce téléphone : enregistre la progression en ligne, puis vide l'app. Refuse (SaveTrouble) si tout n'est pas
   *  enregistré. onLeave : appelé juste avant de vider, pour fermer l'écran. Le code de récupération reste valable. */
  signOut: (onLeave?: () => void) => Promise<{ ok: boolean; error?: SaveTrouble }>;
  /** Supprime le compte pour toujours : en ligne d'abord, puis tout ce que Dehors gardait sur ce téléphone. Rien n'est effacé
   *  ici tant que le serveur n'a pas dit oui ("net" : pas de réponse ; "subscription" : abonnement Dehors+ en cours ;
   *  "lost" : il ne retrouve plus ce compte). onLeave : pour fermer l'écran. */
  deleteAccount: (onLeave?: () => void) => Promise<{ ok: boolean; error?: "net" | "subscription" | "lost" }>;
  /** Le compte n'existe plus en ligne, mais le joueur garde sa progression : un nouveau compte. "taken" : son pseudo a été
   *  pris, l'écran d'accueil en demande un autre. quiet : sans annonce, quand l'écran s'en charge. */
  reopen: (quiet?: boolean) => Promise<{ ok: boolean; error?: string }>;
  /** Le compte vient d'être supprimé : ce que l'écran de fin en dit (components/welcome.tsx). */
  bye: string;
  /** Relie le compte à l'adresse de la session Auth (jeton). "other" : elle est déjà reliée au compte de `pseudo`. */
  linkEmail: (token: string) => Promise<{ ok: boolean; error?: string; email?: string; pseudo?: string }>;
  /** sure à false : pas de réseau, et une ville jamais vue. Il manque des lieux. */
  spotsCity: (city: string) => Promise<{ list: Spot[]; sure: boolean }>;
  /** null : pas de réponse. */
  spotsSearch: (q: string) => Promise<Spot[] | null>;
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

/** La progression change sur place, et React Compiler ne redessine que ce dont la référence a changé : les écrans reçoivent une copie. */
function shown(s: State): State {
  const copy = Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Array.isArray(v) ? v.slice() : v && typeof v === "object" ? { ...v } : v]));
  return { ...(copy as unknown as State), list: s.list.map((x) => ({ ...x })) };
}

export function GameProvider({ children }: { children: ReactNode }) {
  const S = useRef<State>(fresh());
  const acct = useRef<Acct>(noAcct());
  const [version, bump] = useReducer((x: number) => x + 1, 0);
  const [ready, setReady] = useState(false);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [nearSpots, setNearSpots] = useState<Spot[]>([]);
  const [nearReady, setNearReady] = useState(false);
  const [locating, setLocating] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [seen, setSeen] = useState<Record<string, Spot>>({});
  const [remind, setRemind] = useState<RemindPref>(null);
  const [auto, setAutoPref] = useState<AutoPref>(null);
  const [lost, setLost] = useState(false);
  const [trouble, setTrouble] = useState<SaveTrouble | null>(null);
  const [bye, setBye] = useState("");
  const [first, setFirst] = useState<Achievement[]>([]);
  const [taken, setTaken] = useState("");
  const lostRef = useRef(false);
  lostRef.current = lost;
  /** Suppression en cours : plus rien ne part au serveur, un envoi en retard ne doit pas la brouiller. */
  const deleting = useRef(false);
  /** La clé dont on a demandé la suppression sans recevoir de réponse. */
  const asked = useRef("");
  /** Les incontournables des villes déjà ouvertes (spots_city), pour suivre leurs collections. */
  const cityMem = useRef<Record<string, Spot[]>>({});
  /** La dernière médaille vue de chaque album (« Marseille|parcs »), pour annoncer les nouvelles. */
  const medals = useRef<Record<string, MedalLevel>>({});
  const venuesRef = useRef<Venue[]>([]);
  venuesRef.current = venues;
  const sync = useRef({ timer: null as ReturnType<typeof setTimeout> | null, retry: null as ReturnType<typeof setTimeout> | null, wait: 0, busy: false, again: false, boardJSON: "", conflicts: 0, lastUnlock: null as null | { t: string; at: number },
    /** Les échecs de suite, et la raison du dernier. */
    fails: 0, why: null as SaveTrouble | null,
    /** Le compte a répondu depuis l'ouverture de l'app : on sait s'il est relié à un e-mail, même ajouté sur un autre téléphone. */
    seen: false });

  const makeCtx = useCallback((): Ctx => {
    const now = Date.now(), p = acct.current.plus;
    return { state: S.current, now, venues: venuesRef.current, plusOn: true, authOn: true, seasonPlusOK: seasonPlusOK(p, now), secured: !!acct.current.e };
  }, []);

  const saveLocal = useCallback(() => {
    AsyncStorage.setItem(ACCT_KEY, JSON.stringify(acct.current)).catch(() => {});
    return AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(S.current)).catch(() => {});
  }, []);

  const push = useCallback((t: Toast | Toast[]) => setToasts((q) => q.concat(t)), []);
  /** Une phrase en haut de l'écran. error : la réponse à un geste qui n'a pas marché. Elle passe tout de suite devant les
   *  annonces qui attendent (elles reprennent après), une seule fois même si on insiste. */
  const say = useCallback((text: string, error = false) => setToasts((q) => {
    const t: Toast = { kind: "info", text, error };
    return error ? [t, ...q.filter((x) => x.kind !== "info" || x.text !== text)] : q.concat(t);
  }), []);

  const scheduleRef = useRef<() => void>(() => {});
  const commitRef = useRef<() => void>(() => {});
  const resyncRef = useRef<() => void>(() => {});
  const waitingRef = useRef<() => void>(() => {});

  /** Le serveur ne répond pas : l'app réessaie toute seule, dans 10 s puis de moins en moins souvent (une fois par minute au plus).
   *  Sinon, ce qu'on gagne hors ligne resterait sur ce téléphone jusqu'au geste suivant, et l'autre ne le verrait pas. */
  const later = useCallback(() => {
    const st = sync.current;
    if (st.retry) clearTimeout(st.retry);
    st.wait = Math.min(st.wait * 2 || 10000, 60000);
    st.retry = setTimeout(() => { st.retry = null; if (AppState.currentState === "active") resyncRef.current(); }, st.wait);
  }, []);
  /** Le serveur répond : plus d'essai à venir. */
  const reached = useCallback(() => {
    const st = sync.current;
    if (st.retry) clearTimeout(st.retry);
    st.retry = null;
  }, []);
  /** Tout est enregistré en ligne. Le réseau est là : les lieux visités sans lui peuvent se débloquer, et ce qu'on a signalé
   *  sans lui peut partir. */
  const settled = useCallback(() => {
    Object.assign(sync.current, { wait: 0, fails: 0, why: null });
    setTrouble(null);
    waitingRef.current();
    if (acct.current.ok) flushReports(acct.current.k);
  }, []);
  /** Ce téléphone a quelque chose que le serveur n'a pas encore (ou le compte n'est pas encore créé, faute de réseau). */
  const unsaved = useCallback(() => (acct.current.ok ? acct.current.h !== hashStr(JSON.stringify(S.current)) : !!S.current.pseudo), []);
  const reachable = useCallback(() => !sync.current.fails, []);
  /** Un envoi a échoué. Le premier échec ne se dit pas (un tunnel, un ascenseur) : on réessaie. Le deuxième se dit, si quelque
   *  chose attend. Un refus ne se renvoie qu'une fois : la même chose serait encore refusée. Ensuite, ce sera au geste suivant
   *  ou au retour dans l'app. */
  const failed = useCallback((why: SaveTrouble) => {
    const st = sync.current;
    st.fails++;
    st.why = why;
    if (st.fails > 1 && unsaved()) setTrouble(why);
    if (why !== "refused" || st.fails < 2) later();
  }, [later, unsaved]);

  /* ---------- Envoi au serveur (fonction save), avec fusion en cas de conflit ---------- */
  const doSync = useCallback(async (): Promise<void> => {
    const a = acct.current, st = sync.current;
    if (!a.ok || !a.k || deleting.current) return;
    if (st.busy) { st.again = true; return; }
    st.busy = true;
    let merged = false;
    try {
      const ctx = makeCtx(), L = catalog(ctx), T = lifetimeTotals(L, ctx), pp = publicProfile(S.current, T, byIdOf(L), a.plus, ctx.now);
      // Au classement, seulement les hauts faits prouvés ; le rang, lui, compte tous les points
      const player: Record<string, unknown> = { avatar: pp.avatar, color: pp.color, title: pp.title, bio: pp.bio, showcase: pp.showcase,
        points: boardPoints(L, S.current, ytBest(a)), rank: rankInfo(T.pts).i, count: T.got, since: pp.since };
      if (st.lastUnlock) player.last = st.lastUnlock;
      const pj = JSON.stringify(player), sh = hashStr(JSON.stringify(S.current)), args: Record<string, unknown> = { p_key: a.k };
      if (pj !== st.boardJSON) args.p_player = player;
      if (sh !== a.h) { args.p_state = serverState(S.current); args.p_rev = a.rev; }
      if (!args.p_player && !args.p_state) { setTrouble(null); return; }
      const r = await rpc("save", args);
      if (a !== acct.current || deleting.current) return; // déconnecté, autre compte ou suppression entre-temps
      reached();
      if (r && r.ok) {
        st.conflicts = 0;
        if (args.p_state) { a.rev = r.rev; a.h = sh; a.at = Date.now(); }
        if (args.p_player) st.boardJSON = pj;
        saveLocal();
        settled();
        // Sa progression est maintenant dans ce compte : l'ancien peut disparaître (loginEmail). Sans réseau, au prochain envoi.
        if (a.old && a.h) rpc("delete_account", { p_key: a.old }).then(() => { a.old = null; saveLocal(); }).catch(() => {});
      } else if (r && r.error === "conflict") {
        // Un autre téléphone a enregistré entre-temps : on réunit les deux, et on renvoie
        st.conflicts++; merge(S.current, r.state); a.rev = r.rev; merged = true;
      } else if (r && r.error === "key") setLost(true);
      else failed(r && r.error ? "refused" : "server"); // « state » : une progression trop lourde (400 Ko au plus)
    } catch (e) { if (a === acct.current) failed(troubleOf(e)); } finally {
      st.busy = false;
      const again = st.again;
      st.again = false;
      if (merged) commitRef.current(); else if (again) scheduleRef.current();
    }
  }, [makeCtx, saveLocal, reached, settled, failed]);

  const schedule = useCallback(() => {
    const st = sync.current;
    if (st.timer) clearTimeout(st.timer);
    // Deux téléphones qui enregistrent en même temps : on laisse passer l'autre, un peu plus longtemps à chaque fois
    st.timer = setTimeout(() => { st.timer = null; doSync(); }, 900 * 2 ** Math.min(st.conflicts, 6));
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
    const unlocked = events.filter((e) => e.type === "unlock");
    // Les tout premiers : une seule fête pour tous, au lieu d'une annonce chacun
    const debut = firstWins(S.current, events);
    if (debut.length) setFirst(debut);
    // Dehors+ n'est pas encore dans l'app : un défi premium réussi est gardé (S.earned) sans rien annoncer
    const out: Toast[] = events.filter((e) => e.type === "unlock" && !debut.includes(e.a)).map((e) => ({ kind: "unlock", a: e.a }));
    if (unlocked.length) sync.current.lastUnlock = { t: unlocked[unlocked.length - 1].a.title, at: ctx.now };
    const L = catalog(ctx), rk = rankInfo(totals(L, ctx).pts);
    if (S.current.rankSeen != null && rk.i > S.current.rankSeen && events.length) out.push({ kind: "rank", title: rk.cur[1] });
    S.current.rankSeen = rk.i;
    out.push(...medalNews(Object.keys(cityMem.current), true));
    // Les collections par thème qui passent une médaille grâce à ce qui vient d'être débloqué
    themeMedalsWon(unlocked.map((e) => e.a.id), byIdOf(L), S.current)
      .forEach((al) => out.push({ kind: "theme", level: al.medal, title: al.title, icon: al.icon, k: al.k }));
    if (out.length) { push(out); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }
    saveLocal();
    bump();
    schedule();
  }, [makeCtx, medalNews, push, saveLocal, schedule]);
  commitRef.current = commit;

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

  /* ---------- Chaîne YouTube ---------- */
  /** Les paliers d'abonnés atteints par la chaîne reliée : débloqués s'ils ne le sont pas encore. */
  const ytUnlock = useCallback((): GameEvent[] => {
    const events: GameEvent[] = [];
    const ids = ytEarned(ytBest(acct.current)).filter((id) => !S.current.unlocked[id]);
    if (ids.length) { const ctx = makeCtx(), L = catalog(ctx); ids.forEach((id) => unlock(id, L, ctx, events)); }
    return events;
  }, [makeCtx]);

  const ytAction = useCallback(async (action: YtAction, extra: Record<string, string> = {}): Promise<YtReply> => {
    const a = acct.current;
    if (!a.ok || !a.k) return { ok: false, error: "account" };
    let r: YtReply;
    try { r = await edge<YtReply>("youtube", { ...extra, key: a.k, action }); } catch { return { ok: false, error: "net" }; }
    if (r && r.ok && "yt" in r && a === acct.current) {
      const before = JSON.stringify(a.yt);
      a.yt = ytOf(r.yt);
      if (JSON.stringify(a.yt) !== before) commit(ytUnlock());
    }
    return r && typeof r === "object" ? r : { ok: false, error: "server" };
  }, [commit, ytUnlock]);

  /* ---------- Compte : création, ouverture, récupération ---------- */
  const register = useCallback(async (pseudo: string): Promise<{ ok: boolean; error?: string; why?: SaveTrouble; pseudo?: string }> => {
    const a = acct.current;
    if (!a.k || a.ok) acct.current = { ...noAcct(), k: newKey(Crypto.getRandomValues(new Uint8Array(16))) };
    saveLocal();
    let r: any = null;
    try { r = await rpc("register", { p_key: acct.current.k, p_pseudo: pseudo }); } catch (e) { return { ok: false, error: "net", why: troubleOf(e) }; }
    if (r && r.ok) { Object.assign(acct.current, { ok: true, id: r.id, rev: typeof r.rev === "number" ? r.rev : null }); sync.current.seen = true; saveLocal(); return { ok: true, pseudo: r.pseudo }; }
    if (r && r.error === "taken") {
      // Peut-être notre propre demande, arrivée sans que la réponse revienne
      try { const me = await rpc("me", { p_key: acct.current.k }); if (me) { Object.assign(acct.current, { ok: true, id: me.id, rev: null }); saveLocal(); return { ok: true, pseudo: me.pseudo }; } } catch { /* rien */ }
    }
    return { ok: false, error: (r && r.error) || "net" };
  }, [saveLocal]);

  const openAccount = useCallback(async (): Promise<boolean> => {
    const a = acct.current;
    let me: any;
    try { me = await rpc("me", { p_key: a.k, p_rev: a.rev }); } catch (e) { if (a === acct.current) failed(troubleOf(e)); return false; }
    if (a !== acct.current || deleting.current) return false; // déconnecté entre-temps : ne rien mélanger
    reached();
    // Compte introuvable : sans doute supprimé depuis un autre appareil. Le recréer en cachette annulerait cette suppression,
    // effacer la progression serait pire : on demande (LostAccount, dans _layout.tsx). La clé reste, au cas où il revienne.
    if (!me) { setLost(true); return false; }
    setLost(false);
    Object.assign(a, { id: me.id, admin: !!me.admin, e: me.email || null, plus: plusFromMe(me) });
    sync.current.seen = true;
    if ("yt" in me) a.yt = ytOf(me.yt);
    if (me.state) { merge(S.current, me.state); a.h = ""; }
    a.rev = me.rev;
    if (me.pseudo) S.current.pseudo = me.pseudo;
    saveLocal();
    flushReports(a.k);
    // Les abonnés de la chaîne reliée sont relus une fois par jour
    if (a.yt && Date.now() - Date.parse(a.yt.checked || a.yt.at) > 864e5) ytAction("refresh").catch(() => {});
    return true;
  }, [saveLocal, ytAction, reached, failed]);

  /** Relit le compte en ligne, le réunit avec ce téléphone et renvoie le tout : au démarrage, au retour dans l'app, ou quand le
   *  réseau revient. Un compte qui n'a pas pu être créé, faute de réseau, l'est aussi à ce moment-là. */
  const resync = useCallback(async () => {
    if (acct.current.ok) { if (await openAccount()) commit(ytUnlock()); return; }
    if (!S.current.pseudo || lostRef.current || deleting.current) return;
    const r = await register(S.current.pseudo);
    if (r.ok) { reached(); commit(); }
    else if (r.error === "taken") { setTaken(S.current.pseudo); S.current.pseudo = ""; saveLocal(); bump(); } // pris entre-temps : l'écran d'accueil en demande un autre
    else failed(r.why || "server");
  }, [openAccount, register, commit, ytUnlock, reached, failed, saveLocal]);
  resyncRef.current = resync;

  const choosePseudo = useCallback(async (pseudo: string, later = false) => {
    const r = await register(pseudo), wait = !r.ok && r.error === "net" && later;
    if (!r.ok && !wait) return { ok: false, error: r.error };
    S.current.pseudo = r.pseudo || pseudo;
    sync.current.boardJSON = "";
    acct.current.h = "";
    setLost(false);
    setBye("");
    setTaken("");
    commit();
    if (wait) failed(r.why || "net"); // resync s'en charge, dans 10 s puis de moins en moins souvent
    return { ok: true, later: wait };
  }, [register, commit, failed]);

  /** Ce téléphone ouvre le compte `me` avec la clé k. La progression d'ici s'y ajoute. old : l'ancien compte, à supprimer. */
  const enter = useCallback((k: string, me: any, old: string | null = null) => {
    // Un autre compte que celui d'ici : ce qu'on a supprimé de notre liste n'a rien à retirer de la sienne
    if (acct.current.id !== me.id) delete S.current.gone;
    acct.current = { k, ok: true, id: me.id, rev: me.rev, h: "", e: me.email || null, admin: !!me.admin, plus: plusFromMe(me), yt: ytOf(me.yt), old };
    if (me.state) merge(S.current, me.state);
    S.current.pseudo = me.pseudo;
    Object.assign(sync.current, { boardJSON: "", seen: true });
    reached();
    settled();
    setLost(false);
    setBye("");
    commit(ytUnlock());
    say("Bon retour, " + me.pseudo + " !");
  }, [commit, say, reached, settled, ytUnlock]);

  const restore = useCallback(async (code: string) => {
    let me: any = null;
    try { me = await rpc("me", { p_key: code }); } catch { return { ok: false, error: "net" }; }
    if (!me) return { ok: false, error: "unknown" };
    enter(code, me);
    return { ok: true };
  }, [enter]);

  /** Attend que toute la progression soit enregistrée en ligne (false : hors ligne, ou compte introuvable). */
  const flush = useCallback(async (): Promise<boolean> => {
    const a = acct.current, end = Date.now() + 20000;
    for (let i = 0; i < 100 && Date.now() < end; i++) {
      if (a !== acct.current || !a.ok || !a.k) return false;
      if (sync.current.busy) { await new Promise((r) => setTimeout(r, 200)); continue; }
      if (!unsaved()) return true;
      const conflicts = sync.current.conflicts;
      await doSync();
      // Ni enregistré, ni fusionné avec un autre appareil : le réseau ou le serveur ne suit pas
      if (unsaved() && sync.current.conflicts === conflicts) return false;
    }
    return false;
  }, [doSync, unsaved]);
  const saveNow = useCallback(async () => {
    sync.current.wait = 0;
    if (!acct.current.ok) await resync();
    return flush();
  }, [flush, resync]);

  /** Se connecter : le compte relié à cette adresse s'ouvre ici, avec une clé propre à ce téléphone (login_device). */
  const loginEmail = useCallback(async (token: string, join = false) => {
    const old = acct.current, k = newKey(Crypto.getRandomValues(new Uint8Array(16)));
    let me: any = null;
    try { me = await rpc("login_device", { p_new_key: k }, token); } catch (e) { return { ok: false, error: (e as NetError).status === 401 ? "auth" : "net" }; }
    if (old !== acct.current || deleting.current) return { ok: false, error: "net" };
    if (!me || !me.ok) return { ok: false, error: (me && me.error) || "server" };
    // Un compte administrateur ne se supprime jamais ainsi : on perdrait la gestion de Dehors
    enter(k, me, join && old.ok && !old.admin && old.id !== me.id ? old.k : null);
    return { ok: true };
  }, [enter]);

  /** L'app comme à la première ouverture, en mémoire et sur le téléphone. */
  const empty = useCallback(() => {
    const st = sync.current;
    if (st.timer) clearTimeout(st.timer);
    // Pas settled() : il enverrait ce qui attend, avec la clé du compte qu'on quitte
    Object.assign(st, { timer: null, again: false, boardJSON: "", conflicts: 0, lastUnlock: null, wait: 0, fails: 0, why: null, seen: false });
    setTrouble(null);
    reached();
    acct.current = noAcct();
    S.current = fresh();
    cityMem.current = {};
    medals.current = {};
    setNearSpots([]);
    setNearReady(false);
    setSeen({});
    setToasts([]);
    setFirst([]);
    setTaken("");
    setLost(false);
    setBye("");
    forgetAsk();
    saveLocal();
    bump();
  }, [saveLocal, reached]);

  // La clé n'est pas annulée sur le serveur (pas de logout_device) : le même code peut servir sur un autre téléphone,
  // et sans e-mail relié, c'est lui qui permet de revenir.
  const signOut = useCallback(async (onLeave?: () => void) => {
    const no = () => ({ ok: false, error: sync.current.why || "net" as const });
    if (!(await flush())) return no();
    await flushReports(acct.current.k);
    await Promise.all([clearArrivals(), clearWaiting(), clearReports()]).catch(() => {});
    onLeave?.();
    await new Promise((r) => setTimeout(r, 500)); // le temps que l'écran se ferme
    if (!(await flush())) return no();
    empty();
    return { ok: true };
  }, [flush, empty]);

  const deleteAccount = useCallback(async (onLeave?: () => void) => {
    const a = acct.current;
    deleting.current = true;
    let r: { ok?: boolean; error?: string } | null = { ok: true }; // jamais inscrit en ligne : il n'y a que ce téléphone à vider
    if (a.k) { try { r = await rpc("delete_account", { p_key: a.k }); } catch { r = null; asked.current = a.k; } }
    // Clé inconnue : c'est déjà fait si on le savait, ou si notre première demande était passée sans que la réponse revienne
    const done = !!r && (!!r.ok || (r.error === "key" && (lostRef.current || !a.ok || asked.current === a.k)));
    if (!done) {
      deleting.current = false;
      if (r && r.error === "key") { setLost(true); return { ok: false, error: "lost" as const }; }
      schedule();
      return { ok: false, error: r && r.error === "subscription" ? "subscription" as const : "net" as const };
    }
    const end = a.ok && !lostRef.current ? "Ton compte et ta progression sont effacés, en ligne et sur ce téléphone." : "Ta progression est effacée de ce téléphone.";
    setBye(end); // l'écran de fin attend déjà derrière celui qui se ferme
    onLeave?.();
    await Promise.all([clearSouvenirs(), clearReminders(), new Promise((f) => setTimeout(f, 500))]).catch(() => {});
    empty();
    setBye(end);
    setRemind(null);
    setAutoPref(null);
    await Promise.all([clearArrivals(), clearWaiting(), clearReports()]).catch(() => {});
    await forgetAll().catch(() => {});
    deleting.current = false;
    return { ok: true };
  }, [empty, schedule]);

  const reopen = useCallback(async (quiet = false) => {
    const old = acct.current, pseudo = S.current.pseudo, r = await register(pseudo);
    setLost(false);
    if (r.ok) {
      S.current.pseudo = r.pseudo || pseudo; sync.current.boardJSON = ""; acct.current.h = "";
      commit();
      if (!quiet) say("Ta progression est gardée. Pour la retrouver partout, ajoute ton e-mail dans Profil, puis Ton compte.");
      return { ok: true };
    }
    if (r.error === "net") {
      if (quiet) setLost(true);
      else { failed(r.why || "net"); say("Pas de réseau. Ta progression est gardée ici, et partira toute seule quand il reviendra.", true); }
      return { ok: false, error: "net" };
    }
    // Le pseudo a été pris entre-temps : l'écran d'accueil en demande un autre, sans rien perdre
    setTaken(pseudo);
    acct.current = old; S.current.pseudo = ""; saveLocal(); bump();
    return { ok: false, error: "taken" };
  }, [register, commit, say, saveLocal, failed]);

  const report = useCallback(async (id: string, why: string, note: string) => {
    const a = acct.current, r = await sendReport({ id, why, note: reportNote(note), at: Date.now() }, a.ok ? a.k : null);
    if (r === "later") later();
    return r;
  }, [later]);

  /** Relie le compte à l'adresse de la session Auth (link_account). L'écran referme la session quand il a fini. */
  const linkEmail = useCallback(async (token: string): Promise<{ ok: boolean; error?: string; email?: string; pseudo?: string }> => {
    const a = acct.current;
    if (!a.ok || !a.k) return { ok: false, error: "key" };
    let r: any = null;
    try { r = await rpc("link_account", { p_key: a.k }, token); } catch (e) { return { ok: false, error: (e as NetError).status === 401 ? "auth" : "net" }; }
    if (a !== acct.current) return { ok: false, error: "net" };
    if (r && r.ok) {
      a.e = r.email || a.e; saveLocal(); commit();
      rpc("track", { p_step: "secured" }).catch(() => {});
      return { ok: true, email: a.e || undefined };
    }
    if (r && r.error === "key") setLost(true); // le compte n'existe plus en ligne : LostAccount demande quoi faire
    return { ok: false, error: (r && r.error) || "server", email: r && r.email, pseudo: r && r.pseudo };
  }, [commit, saveLocal]);

  /* ---------- Démarrage ---------- */
  useEffect(() => {
    (async () => {
      try {
        const [s, a] = await Promise.all([AsyncStorage.getItem(STORAGE_KEY), AsyncStorage.getItem(ACCT_KEY)]);
        S.current = loadState(s);
        try { const o = JSON.parse(a || "null"); if (o && isKey(o.k)) acct.current = { ...noAcct(), ...o, plus: { ...NO_PLUS, ...(o.plus || {}) } }; } catch { /* compte illisible */ }
      } finally {
        setReady(true);
      }
      loadVenues().then(setVenues).catch(() => {});
      resyncRef.current();
    })();
    const sub = AppState.addEventListener("change", (st) => {
      if (st === "active") resyncRef.current();
      // On quitte l'app : ce qui attendait son envoi part tout de suite, pour que l'autre téléphone le trouve déjà
      else if (st === "background" && sync.current.timer) { clearTimeout(sync.current.timer); sync.current.timer = null; doSync(); }
    });
    loadRemindPref().then(setRemind).catch(() => {});
    return () => sub.remove();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Les incontournables autour de la dernière position connue, et ceux de sa ville pour suivre sa collection
  // (le cache renvoie la même liste tant que la position ne change pas : pas d'affichage en trop)
  useEffect(() => {
    const last = S.current.checkins[S.current.checkins.length - 1];
    if (!ready || !last) return;
    let live = true;
    const show = (r: Spot[]) => { if (live) { setNearSpots(r); setNearReady(true); } };
    // Le serveur traîne ou le réseau manque : ce que le téléphone connaît déjà, puis la vraie liste si elle arrive
    spotsHere(last.lat, last.lng, 4000).then(({ list, sure }) => { show(list); if (!sure) spotsAround(last.lat, last.lng).then((r) => { if (r.length) show(r); }); });
    const lc = lastCity(S.current);
    if (lc && !cityMem.current[lc]) spotsOfCity(lc).then((r) => rememberCity(lc, r.list));
    return () => { live = false; };
  }, [ready, version]); // eslint-disable-line react-hooks/exhaustive-deps

  // Le rappel du soir suit la série : reprogrammé à chaque changement
  useEffect(() => {
    if (ready) syncReminder(S.current, Date.now(), remind);
  }, [ready, version, remind]);

  /* ---------- Validé sans réseau : les lieux se débloquent quand il revient ---------- */
  const playWaiting = useCallback(() => takeWaiting(async (w, spots) => {
    if (!S.current.pseudo) return;
    commit(lateSpots(makeCtx(), w, spots));
    await saveLocal();
  }), [makeCtx, commit, saveLocal]);
  waitingRef.current = playWaiting;
  useEffect(() => {
    if (!ready) return;
    playWaiting();
    const sub = AppState.addEventListener("change", (st) => { if (st === "active") playWaiting(); });
    return () => sub.remove();
  }, [ready, playWaiting]);

  /* ---------- Validation automatique (localisation « Toujours ») ---------- */
  // Les arrivées notées pendant que l'app était fermée entrent dans la progression, à l'heure où elles ont eu lieu
  const playArrivals = useCallback(() => takeArrivals(async (list) => {
    if (!S.current.pseudo) return;
    const ctx = makeCtx();
    commit(replayArrivals(ctx, list));
    await saveLocal();
  }).catch(() => {}), [makeCtx, commit, saveLocal]);
  // L'iPhone surveille les lieux les plus proches encore à débloquer : revus à chaque changement
  useEffect(() => {
    if (ready && auto === "on") watchAround(S.current);
  }, [ready, version, auto, nearSpots]);

  /* ---------- Actions ---------- */
  // La vérification en cours. loud : quelqu'un a appuyé sur « Je suis là » et attend une réponse. Sinon, elle est toute seule (au
  // démarrage, au retour dans l'app, toutes les 10 minutes) : jamais de demande, ni de message si rien n'est nouveau.
  const run = useRef<{ loud: boolean; p: Promise<Miss | null> } | null>(null), lastAuto = useRef(0);
  const doCheckin = useCallback((auto: boolean): Promise<Miss | null> => {
    const cur = run.current;
    if (cur) {
      // Une vérification silencieuse tourne déjà : l'appui la rejoint, au lieu de tomber dans le vide
      if (!auto && !cur.loud) { cur.loud = true; setLocating(true); }
      return cur.p;
    }
    if (auto && (!S.current.pseudo || Date.now() - lastAuto.current < 5 * 60000)) return Promise.resolve(null);
    const r = { loud: !auto, p: Promise.resolve<Miss | null>(null) }, who = S.current;
    const go = async (): Promise<Miss | null> => {
      if (!r.loud && ["ask", "denied", "off"].includes(await readAccess()) && !r.loud) return null;
      const why = await allow();
      if (why) return missOf(why);
      if (auto) lastAuto.current = Date.now();
      if (r.loud) setLocating(true);
      const c = await findMe();
      if (!c) return missOf("none");
      if (r.loud) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      // La ville où tu es : sa collection est notée avant la validation, pour annoncer les médailles gagnées
      const here = cityAt(c.latitude, c.longitude);
      const [{ list, sure }, cs, blank, access] = await Promise.all([
        spotsHere(c.latitude, c.longitude),
        here ? inTime(spotsOfCity(here[0]), 5000) : null,
        S.current.unlocked["tel:zoneblanche"] ? false : noNetwork(),
        readAccess(),
      ]);
      if (S.current !== who) return null; // déconnecté pendant la recherche de position
      if (here && cs) rememberCity(here[0], cs.list);
      const ctx = makeCtx(), wide = roomy(c), coarse = noPlace(access);
      const res = coreCheckin(ctx, wide, { nearSpots: list, online: !blank });
      setNearSpots(list);
      setNearReady(true);
      if (!sure && !coarse) await keepWaiting(ctx.now, wide);
      const won = res.events.some((e) => /^(site|spot):/.test(e.a.id));
      const miss = vagueMiss(S.current, c, list, res.events, coarse) || (sure || won ? null : missOf("offline"));
      commit(res.events);
      if (res.nothingNew && r.loud && !miss) say(res.city ? "Tu es à " + res.city[0] + ", déjà dans ta collection. Va voir plus loin !" : "C'est noté ! Rien à débloquer juste ici : regarde « Autour de toi ».");
      return miss;
    };
    run.current = r;
    r.p = go().catch(() => missOf("none")).finally(() => { run.current = null; setLocating(false); });
    return r.p;
  }, [makeCtx, commit, rememberCity, say]);
  const checkinNow = useCallback(() => doCheckin(false), [doCheckin]);

  // Vérification toute seule : au démarrage, au retour dans l'app, puis toutes les 10 minutes tant qu'elle est ouverte
  const autoRef = useRef(doCheckin);
  autoRef.current = doCheckin;
  useEffect(() => {
    if (!ready) return;
    const go = () => { if (AppState.currentState === "active") autoRef.current(true).catch(() => {}); };
    const t0 = setTimeout(go, 1500), iv = setInterval(go, 10 * 60000);
    const sub = AppState.addEventListener("change", (st) => { if (st === "active") go(); });
    return () => { clearTimeout(t0); clearInterval(iv); sub.remove(); };
  }, [ready]);
  // La position vient d'être autorisée, depuis la carte ou dans les Réglages : on valide où l'on est, sans attendre
  const access = useAccess(), had = useRef(access);
  useEffect(() => {
    const was = had.current;
    had.current = access;
    if (!ready || !was || was === access || (access !== "ok" && (access !== "coarse" || was === "ok"))) return;
    lastAuto.current = 0;
    autoRef.current(true).catch(() => {});
  }, [ready, access]);

  // turning : la fenêtre « Toujours » est peut-être ouverte. seen : ce que l'iPhone permettait la dernière fois qu'on a regardé
  const autoIs = useRef<{ turning: boolean; seen?: AutoPref }>({ turning: false });
  const setAuto = useCallback(async (on: boolean) => {
    if (!on) { await disableAuto(); setAutoPref("off"); return false; }
    autoIs.current.turning = true;
    const ok = await enableAuto().finally(() => { autoIs.current.turning = false; });
    autoIs.current.seen = ok ? "on" : "off";
    setAutoPref(ok ? "on" : "off");
    if (ok) { say("C'est parti : tes hauts faits se débloquent tout seuls quand tu arrives."); autoRef.current(true).catch(() => {}); }
    return ok;
  }, [say]);
  // Au démarrage et au retour dans l'app : les arrivées de l'app fermée, et ce que les Réglages permettent maintenant
  useEffect(() => {
    if (!ready || !autoAvailable) return;
    const look = async () => {
      playArrivals();
      const a = await loadAuto(), is = autoIs.current, was = is.seen;
      if (is.turning) return; // setAuto s'en occupe
      is.seen = a;
      // « Toujours » vient d'être choisi dans les Réglages : on confirme, et on demande pour les notifications, comme avec l'interrupteur
      if (a === "on" && was !== undefined && was !== "on") await setAuto(true);
      else setAutoPref(a);
    };
    const go = () => { look().catch(() => {}); };
    go();
    const off = onArrival(playArrivals);
    const sub = AppState.addEventListener("change", (st) => { if (st === "active") go(); });
    return () => { off(); sub.remove(); };
  }, [ready, playArrivals, setAuto]);

  const honor = useCallback((id: string) => {
    const ctx = makeCtx(), L = catalog(ctx), a = L.find((x) => x.id === id);
    if (!a || !a.honor || S.current.unlocked[id]) return;
    // Les paliers d'abonnés se prouvent : ils se débloquent quand la chaîne YouTube est reliée
    if (ytNeed(id)) { say("Ce palier se débloque tout seul quand tu relies ta chaîne YouTube, depuis ton profil.", true); return; }
    if (honorToday(L, S.current, ctx.now, ytBest(acct.current)) >= HONOR_PER_DAY) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      say("Tu as déjà validé " + HONOR_PER_DAY + " hauts faits sur l'honneur aujourd'hui. Reviens demain !", true);
      return;
    }
    const events: GameEvent[] = [];
    unlock(id, L, ctx, events);
    commit(events);
  }, [makeCtx, commit, say]);

  const relever = useCallback(async (id: string) => {
    const ctx = makeCtx(), L = catalog(ctx), a = L.find((x) => x.id === id), day = dayKey(ctx.now), s = S.current;
    if (!a || !a.honor || ytNeed(id)) return { ok: false, error: "bad" as const };
    if (s.daily && s.daily[day]) return { ok: true };
    const u = s.unlocked[id];
    // Un haut fait gagné un autre jour ne peut pas être le défi du jour ; validé tout à l'heure sur sa fiche, si
    if (u && dayKey(u.at) !== day) return { ok: false, error: "old" as const };
    if (!u && honorToday(L, s, ctx.now, ytBest(acct.current)) >= HONOR_PER_DAY) return { ok: false, error: "limit" as const };
    const events: GameEvent[] = [];
    if (!u) unlock(id, L, ctx, events);
    s.daily = { ...(s.daily || {}), [day]: { id, at: ctx.now } };
    commit(events);
    // Le défi du jour à plusieurs : le serveur compte qui l'a relevé (sans la photo, qui reste sur le téléphone)
    const k = acct.current.k;
    const n = k ? await rpc<number>("daily_done", { p_key: k, p_day: day, p_id: id }).catch(() => undefined) : undefined;
    return { ok: true, n: typeof n === "number" ? n : undefined };
  }, [makeCtx, commit]);

  const toggleList = useCallback((a: Achievement) => {
    const inL = S.current.list.some((x) => x.id === a.id);
    if (inL) listDrop(S.current, { id: a.id, at: 0 }, Date.now()); else if (!listAdd(S.current, a, Date.now())) { say("Ta liste de rêves est pleine (300 lignes).", true); return false; }
    Haptics.selectionAsync().catch(() => {});
    commit();
    return !inL;
  }, [commit, say]);

  const addIdea = useCallback((t: string) => { const ok = listAddText(S.current, t, Date.now()); if (ok) commit(); return ok; }, [commit]);
  const addDreams = useCallback((ids: string[], text = "") => {
    const ctx = makeCtx(), byId = byIdOf(catalog(ctx));
    let n = 0;
    ids.forEach((id) => { if (byId[id] && listAdd(S.current, byId[id], ctx.now)) n++; });
    if (text.trim() && listAddText(S.current, text.trim(), ctx.now)) n++;
    if (n) commit();
    return n;
  }, [makeCtx, commit]);
  const toggleIdea = useCallback((t: string) => {
    // La fête est dans la liste (moment « Rêve réalisé », components/dream.tsx) : ici, seulement la vibration
    if (listTick(S.current, t, Date.now())) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    commit();
  }, [commit]);
  const dropLine = useCallback((x: ListItem) => { const gone = listDrop(S.current, x, Date.now()); if (gone) commit(); return gone; }, [commit]);
  const putBack = useCallback((gone: GoneItem) => { if (listPutBack(S.current, gone, Date.now())) commit(); }, [commit]);
  const addPack = useCallback((k: string) => {
    const ctx = makeCtx(), byId = byIdOf(catalog(ctx)), pack = LIST_PACKS.find((p) => p.k === k);
    if (!pack) return 0;
    let n = 0;
    packIds(pack).forEach((id) => { if (byId[id] && listAdd(S.current, byId[id], ctx.now)) n++; });
    if (n) commit();
    return n;
  }, [makeCtx, commit]);
  const setListName = useCallback((n: string) => { listRename(S.current, n, Date.now()); commit(); }, [commit]);
  const setProfile = useCallback((patch: Partial<State["profile"]>) => { setLook(S.current, patch, Date.now()); commit(); }, [commit]);
  const spotsCity = useCallback(
    (city: string) => spotsOfCity(city).then((r) => { rememberCity(city, r.list); return r; }),
    [rememberCity]
  );
  const asking = useRef(false);
  const setReminder = useCallback(async (on: boolean) => {
    if (!on) { await disableReminder(); setRemind("off"); return false; }
    asking.current = true;
    const r = await enableReminder().finally(() => { asking.current = false; });
    setRemind(r === "on" ? "on" : "off");
    if (r === "blocked") tellNotif(); else say(r === "on" ? REMIND_ON : "Pas de souci. Tu peux l'activer plus tard, dans ton profil.");
    return r === "on";
  }, [say]);
  // Les notifications s'autorisent ou se coupent dans les Réglages de l'iPhone : au retour, le rappel suit
  const seeRemind = useEffectEvent(async () => {
    const p = await loadRemindPref();
    if (asking.current || p === remind) return;
    setRemind(p);
    if (p === "on") say(REMIND_ON);
  });
  useEffect(() => {
    if (!ready) return;
    const sub = AppState.addEventListener("change", (st) => { if (st === "active") seeRemind(); });
    return () => sub.remove();
  }, [ready]);
  const spotsSearch = useCallback(async (q: string) => {
    const last = S.current.checkins[S.current.checkins.length - 1];
    const args = spotsSearchArgs(q, last);
    if (!args) return [];
    try { const rows = await rpc<unknown[]>("spots_search", args); return (Array.isArray(rows) ? rows : []).map(spotFrom).filter(Boolean) as Spot[]; } catch { return null; }
  }, []);

  const showSpots = useCallback((list: Spot[]) => {
    setSeen((m) => (list.every((x) => m[x.qid]) ? m : { ...m, ...Object.fromEntries(list.map((x) => [x.qid, x])) }));
  }, []);

  const view = useMemo(() => shown(S.current), [version, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const value = useMemo<Game>(() => {
    const ctx = makeCtx(), L = catalog(ctx), F = facts(L, ctx), T = lifetimeTotals(L, ctx);
    // Les incontournables proches sont consultables (fiche, carte) sans entrer dans le pourcentage, comme dans la PWA
    const byId = byIdOf(L);
    nearSpots.concat(Object.values(seen)).forEach((sp) => { byId["spot:" + sp.qid] = byId["spot:" + sp.qid] || spotAch(sp); });
    const yb = ytBest(acct.current), points = pointsBreakdown(L, S.current, yb);
    return {
      ready, S: view, latest: () => S.current, L, byId, F, T, R: rankInfo(T.pts), boardPts: points.proven, points,
      honorLeft: Math.max(0, HONOR_PER_DAY - honorToday(L, S.current, ctx.now, yb)), ctx, venues, plus: acct.current.plus,
      account: { key: acct.current.k, ok: acct.current.ok, seen: sync.current.seen, email: acct.current.e, admin: acct.current.admin, lost, trouble: lost ? null : trouble }, savedAt: () => acct.current.at || 0, reachable, saveNow,
      nearSpots, nearReady, streak: streakNow(S.current, ctx.now), remind, setReminder, auto, setAuto, locating, toasts, dropToast: () => setToasts((q) => q.slice(1)), first, endFirst: () => setFirst([]), say,
      checkinNow, honor, report, relever, youtube: acct.current.yt, ytAction,
      toggleList, addIdea, addDreams, toggleIdea, dropLine, putBack, addPack, setListName, setProfile, choosePseudo, restore, loginEmail, signOut, deleteAccount, reopen, bye, taken, linkEmail, spotsCity, spotsSearch, showSpots,
      publicMe: () => publicProfile(S.current, T, byId, acct.current.plus, ctx.now),
    };
  }, [view, version, ready, venues, nearSpots, nearReady, seen, locating, toasts, first, taken, remind, auto, lost, trouble, bye]); // eslint-disable-line react-hooks/exhaustive-deps

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}
