// Le défi du jour. D'abord un lieu tout près de toi, prouvé par GPS (dailyPlace dans @dehors/core) : ses points comptent
// au classement, et rien n'en est dit au serveur (ce serait dire où tu es). Sinon, un défi en photo (voir photo.ts), le
// même pour tout le monde (dailyPick), compté à plusieurs. Deux « un autre » par jour.
import { dailyPick, dailyPlace, dayKey, HONOR_PER_DAY, spotAch, type Achievement, type Spot } from "@dehors/core";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useMemo, useState } from "react";
import { rpc } from "./api";
import { onForget } from "./forget";
import { useGame } from "./game";
import { dropSouvenir, keepSouvenir, SHOT_FAIL, takePhoto } from "./photo";
import { noPlace, useAccess } from "./where";

/** Combien de fois on peut demander un autre défi du jour. */
export const REROLLS = 2;
const DEFI_KEY = "dehors_defi";

/** Le défi du jour gardé sur le téléphone jusqu'au lendemain : n, combien d'« un autre » ; p et s, le lieu choisi. */
interface Kept { d: string; n: number; p?: string; s?: Spot }
let kept: Kept | null = null;
let loading: Promise<void> | null = null;
const subs = new Set<() => void>();
onForget(() => { kept = { d: "", n: 0 }; subs.forEach((f) => f()); });
function keep(k: Kept) {
  kept = k;
  AsyncStorage.setItem(DEFI_KEY, JSON.stringify(k)).catch(() => {});
  subs.forEach((f) => f());
}
function load(): Promise<void> {
  loading = loading || AsyncStorage.getItem(DEFI_KEY).then((v) => {
    const o = JSON.parse(v || "null");
    if (!kept && o && typeof o.d === "string") kept = { d: o.d, n: Math.max(0, Math.min(REROLLS, o.n | 0)), p: typeof o.p === "string" ? o.p : undefined, s: o.s && o.s.qid ? o.s : undefined };
  }).catch(() => { /* valeur abîmée */ }).then(() => { kept = kept || { d: "", n: 0 }; });
  return loading;
}
/** Le même pour l'accueil et les fiches ; null tant qu'il n'est pas relu. */
function useKept(day: string): Kept | null {
  const [k, setK] = useState<Kept | null>(() => kept);
  useEffect(() => {
    const f = () => setK(kept);
    subs.add(f);
    load().then(f);
    return () => { subs.delete(f); };
  }, []);
  return useMemo(() => (k ? (k.d === day ? k : { d: day, n: 0 }) : null), [k, day]);
}

export interface Daily {
  day: string;
  /** Le défi du jour, ou celui qui a été relevé aujourd'hui. */
  a: Achievement | null;
  /** « place » : aller dans un lieu tout près, prouvé par GPS. « photo » : un défi sur l'honneur, relevé en photo. */
  kind: "place" | "photo";
  /** La distance du lieu depuis ta dernière position, en km. */
  dist: number | null;
  /** On attend de savoir ce qu'il y a autour de toi. */
  looking: boolean;
  /** Relevé aujourd'hui (au lieu dit, ou en photo) ? */
  done: boolean;
  /** Gagné tout à l'heure sur sa fiche, sans la photo : il reste à le relever. */
  wonToday: boolean;
  skip: number;
  nextSkip: () => void;
}

/**
 * Le défi du jour : d'abord un lieu tout près, prouvé par GPS (dailyPlace). Sans lieu à portée, ou après « un autre »,
 * le défi en photo, le même pour tout le monde (dailyPick). Le lieu choisi est gardé pour la journée.
 */
export function useDaily(): Daily {
  const { L, S, ctx, byId, nearSpots, nearReady, showSpots } = useGame();
  const day = dayKey(ctx.now);
  const k = useKept(day);
  const rec = S.daily && S.daily[day];
  const around = useMemo(() => nearSpots.map((s) => ({ a: byId["spot:" + s.qid] || spotAch(s), lat: s.lat, lng: s.lng })), [byId, nearSpots]);
  // Sans la position, on ne pourrait pas prouver qu'on y est : le défi se relève alors en photo (sauf s'il est déjà gagné)
  const access = useAccess(), won = k?.p ? S.unlocked[k.p] : undefined;
  const wantPlace = !rec && !!k && k.n === 0 && (!noPlace(access) || (!!won && dayKey(won.at) === day));
  // Un lieu gardé s'affiche tout de suite ; pour en choisir un, on attend les lieux autour de toi
  const known = !!k && !!k.p && !!byId[k.p];
  const place = useMemo(() => (wantPlace && (known || nearReady) ? dailyPlace(S, byId, ctx.now, around, k?.p) : null),
    [wantPlace, known, nearReady, S, byId, ctx.now, around, k?.p]);

  const saved = k?.s, pid = place?.a.id, spot = place?.a.spot;
  // Le lieu gardé a pu sortir des lieux proches (on a marché, ou relancé l'app) : on le rend consultable
  useEffect(() => { if (saved && !byId["spot:" + saved.qid]) showSpots([saved]); }, [saved, byId, showSpots]);
  useEffect(() => {
    if (pid && k && k.p !== pid && (nearReady || S.unlocked[pid])) keep({ d: day, n: k.n, p: pid, s: spot });
  }, [pid, spot, k, day, nearReady, S]);

  const nextSkip = useCallback(() => { if (k) keep({ ...k, n: Math.min(REROLLS, k.n + 1) }); }, [k]);
  const skip = k ? k.n : 0;
  if (place) return { day, a: place.a, kind: "place", dist: place.d, looking: false, done: !!S.unlocked[place.a.id], wonToday: false, skip, nextSkip };
  const looking = !rec && (!k || !access || (wantPlace && !nearReady && S.checkins.length > 0));
  // Après un lieu refusé, le premier défi en photo est celui de tout le monde
  const a = rec ? byId[rec.id] || null : dailyPick(L, S, ctx.now, k && k.p ? Math.max(0, skip - 1) : skip);
  const u = a && S.unlocked[a.id];
  return { day, a, kind: "photo", dist: null, looking, done: !!rec, wonToday: !rec && !!u && dayKey(u.at) === day, skip, nextSkip };
}

/** Qui a relevé le défi aujourd'hui : le nombre et quelques avatars (jamais les pseudos). */
export interface DailyCount { n: number; who: { avatar: string; color: string }[] }

export function useDailyCount(day: string, id: string | undefined): [DailyCount | null, (n: number) => void] {
  // Gardé avec le jour et le défi : un autre défi (« un autre ») n'affiche pas le compte du précédent
  const key = day + "|" + (id || "");
  const [c, setC] = useState<{ k: string; v: DailyCount } | null>(null);
  useEffect(() => {
    let live = true;
    if (id) rpc<DailyCount>("daily_count", { p_day: day, p_id: id })
      .then((r) => { if (live && r && typeof r.n === "number") setC({ k: key, v: { n: r.n, who: Array.isArray(r.who) ? r.who.slice(0, 5) : [] } }); })
      .catch(() => {});
    return () => { live = false; };
  }, [day, id, key]);
  // Après ta photo, le serveur renvoie le nouveau total : on l'affiche sans attendre
  const bump = useCallback((n: number) => setC((o) => ({ k: key, v: { n, who: o && o.k === key ? o.v.who : [] } })), [key]);
  return [c && c.k === key ? c.v : null, bump];
}

/** « 12 personnes l'ont déjà relevé », écrit pour toi selon que tu l'as relevé ou pas. Rien tant que personne ne l'a fait. */
export function countLine(c: DailyCount | null, done: boolean): string {
  if (!c) return "";
  const others = done ? c.n - 1 : c.n;
  if (done) return others <= 0 ? "Tu es la première personne à le relever !" : "Relevé avec " + others + (others > 1 ? " autres personnes" : " autre personne");
  return others <= 0 ? "" : others + (others > 1 ? " personnes l'ont déjà relevé" : " personne l'a déjà relevé");
}

/**
 * La photo du défi : appareil photo, vérification, souvenir, puis le haut fait. step dit où on en est,
 * fail donne la phrase à afficher si ça ne passe pas ; blocked : ça se règle dans les Réglages de l'iPhone.
 */
export function useRelever(day: string, onWin?: (n?: number) => void) {
  const { relever } = useGame();
  const [step, setStep] = useState<"" | "photo" | "check">("");
  const [fail, setFail] = useState("");
  const [blocked, setBlocked] = useState(false);
  const go = async (a: Achievement) => {
    if (step) return;
    setFail("");
    setBlocked(false);
    setStep("photo");
    try {
      const shot = await takePhoto(() => setStep("check"));
      if (!shot.ok) {
        if (shot.why !== "cancel") { setFail(SHOT_FAIL[shot.why]); setBlocked(shot.why === "denied"); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); }
        return;
      }
      await keepSouvenir(day, a.id, shot);
      const r = await relever(a.id);
      if (!r.ok) {
        await dropSouvenir(day);
        setFail(r.error === "limit" ? "Tu as déjà validé " + HONOR_PER_DAY + " hauts faits sur l'honneur aujourd'hui. Reviens demain !" : "Ce défi ne peut plus être relevé aujourd'hui.");
        return;
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onWin?.(r.n);
    } finally {
      setStep("");
    }
  };
  return { go, step, fail, blocked };
}
