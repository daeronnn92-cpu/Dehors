// Le défi du jour : le même pour tout le monde (dailyPick dans @dehors/core), deux « un autre » par jour, relevé en
// photo (voir photo.ts), et compté à plusieurs : le serveur dit combien de joueurs l'ont relevé aujourd'hui.
import { dailyPick, dayKey, HONOR_PER_DAY, type Achievement } from "@dehors/core";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useState } from "react";
import { rpc } from "./api";
import { useGame } from "./game";
import { dropSouvenir, keepSouvenir, SHOT_FAIL, takePhoto } from "./photo";

/** Combien de fois on peut demander un autre défi du jour. */
export const REROLLS = 2;
const DEFI_KEY = "dehors_defi";

/** « Un autre défi » : combien de fois aujourd'hui, gardé sur le téléphone jusqu'au lendemain. */
function useDailySkip(day: string): [number, () => void] {
  const [skip, setSkip] = useState(0);
  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(DEFI_KEY).then((v) => {
      let n = 0;
      try { const o = JSON.parse(v || "null"); if (o && o.d === day) n = Math.max(0, Math.min(REROLLS, o.n | 0)); } catch { /* valeur abîmée */ }
      if (live) setSkip(n);
    }).catch(() => {});
    return () => { live = false; };
  }, [day]);
  const next = useCallback(() => setSkip((n) => {
    const v = Math.min(REROLLS, n + 1);
    AsyncStorage.setItem(DEFI_KEY, JSON.stringify({ d: day, n: v })).catch(() => {});
    return v;
  }), [day]);
  return [skip, next];
}

export interface Daily {
  day: string;
  /** Le défi du jour, ou celui qui a été relevé aujourd'hui. */
  a: Achievement | null;
  /** Relevé aujourd'hui (en photo) ? */
  done: boolean;
  /** Gagné tout à l'heure sur sa fiche, sans la photo : il reste à le relever. */
  wonToday: boolean;
  skip: number;
  nextSkip: () => void;
}

export function useDaily(): Daily {
  const { L, S, ctx, byId } = useGame();
  const day = dayKey(ctx.now);
  const [skip, nextSkip] = useDailySkip(day);
  const rec = S.daily && S.daily[day];
  const a = rec ? byId[rec.id] || null : dailyPick(L, S, ctx.now, skip);
  const u = a && S.unlocked[a.id];
  return { day, a, done: !!rec, wonToday: !rec && !!u && dayKey(u.at) === day, skip, nextSkip };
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

/** « 12 personnes l'ont relevé aujourd'hui », écrit pour toi selon que tu l'as relevé ou pas. */
export function countLine(c: DailyCount | null, done: boolean): string {
  if (!c) return "";
  const others = done ? c.n - 1 : c.n;
  if (done) return others <= 0 ? "Tu es la première personne à le relever aujourd'hui !" : "Relevé avec " + others + (others > 1 ? " autres personnes" : " autre personne") + " aujourd'hui.";
  return others <= 0 ? "Personne ne l'a encore relevé aujourd'hui : lance le mouvement !" : others + (others > 1 ? " personnes l'ont déjà relevé" : " personne l'a déjà relevé") + " aujourd'hui.";
}

/**
 * La photo du défi : appareil photo, vérification, souvenir, puis le haut fait. step dit où on en est,
 * fail donne la phrase à afficher si ça ne passe pas.
 */
export function useRelever(day: string, onWin?: (n?: number) => void) {
  const { relever } = useGame();
  const [step, setStep] = useState<"" | "photo" | "check">("");
  const [fail, setFail] = useState("");
  const go = async (a: Achievement) => {
    if (step) return;
    setFail("");
    setStep("photo");
    try {
      const shot = await takePhoto(() => setStep("check"));
      if (!shot.ok) {
        if (shot.why !== "cancel") { setFail(SHOT_FAIL[shot.why]); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); }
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
  return { go, step, fail };
}
