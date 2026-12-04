// Dehors+ et titres du profil.
import { AVATARS, COLORS, PLUS_AVATARS, PLUS_COLORS, TITLES } from "./data";
import { legendTitle, legends } from "./collections";
import { seasonAdj, seasonFromKey, seasonInfo } from "./seasons";
import type { State } from "./types";

/** L'état de l'abonnement, tel que la fonction `me` le renvoie. */
export interface PlusStatus {
  /** Le compte est connu du serveur. */
  ok: boolean;
  plus: boolean;
  plan: "free" | "plus" | "founder";
  until: string | null;
  passes: string[];
}

export const NO_PLUS: PlusStatus = { ok: false, plus: false, plan: "free", until: null, passes: [] };

/** Lit la réponse de `me` comme setPlus() dans la PWA. */
export function plusFromMe(me: Record<string, unknown> | null | undefined, ok = true): PlusStatus {
  if (!me) return { ...NO_PLUS, ok };
  return {
    ok,
    plus: !!me.plus,
    plan: me.plan === "plus" || me.plan === "founder" ? me.plan : "free",
    until: typeof me.plan_until === "string" ? me.plan_until : null,
    passes: Array.isArray(me.passes) ? me.passes.filter((x): x is string => typeof x === "string") : [],
  };
}

export function isPlus(p: PlusStatus, now: number, plusOn = true): boolean {
  if (!plusOn || !p.ok) return false;
  if (p.plan === "founder") return true;
  return p.plus && p.plan === "plus" && (!p.until || Date.parse(p.until) > now);
}

/** Le parcours premium de la saison en cours est ouvert : abonné, ou Pass Saison de cette saison. */
export function seasonPlusOK(p: PlusStatus, now: number, plusOn = true): boolean {
  return isPlus(p, now, plusOn) || (plusOn && p.ok && p.passes.includes(seasonInfo(now).key));
}

/** Tous les titres : [id, texte, obtenu]. */
export function allTitles(S: State, p: PlusStatus, now: number, plusOn = true): [string, string, boolean][] {
  const out: [string, string, boolean][] = TITLES.map(([id, t]) => [id, t, !!S.unlocked[id]]);
  legends(S).forEach((x) => out.push(["legende:" + x.city, legendTitle(x.city), true]));
  if (plusOn) {
    const plus = isPlus(p, now, plusOn);
    out.push(["plus:membre", "Membre Dehors+", plus], ["plus:fondateur", "Fondateur", plus && p.plan === "founder"]);
    Object.keys(S.unlocked).filter((id) => /^saison:[a-z]+-\d{4}:couronne$/.test(id)).sort().forEach((id) => {
      const si = seasonFromKey(id.split(":")[1]);
      out.push([id, "Couronne " + seasonAdj(si.type) + " " + si.label.split(" ").pop(), true]);
    });
  }
  return out;
}

/** Le texte du titre choisi, s'il est obtenu. */
export function titleOf(id: string, S: State, p: PlusStatus, now: number, plusOn = true): string {
  if (!id) return "";
  const t = allTitles(S, p, now, plusOn).find((x) => x[0] === id);
  return t && t[2] ? t[1] : "";
}

export const safeColor = (c: string, plus: boolean) => (COLORS.some((x) => x[1] === c) || (plus && PLUS_COLORS.some((x) => x[1] === c)) ? c : "#C8B8F6");
export const safeAvatar = (a: string, plus: boolean) => (AVATARS.includes(a) || (plus && PLUS_AVATARS.includes(a)) ? a : "🧭");
