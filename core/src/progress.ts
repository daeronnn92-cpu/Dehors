// Déblocage des hauts faits. Rien n'est affiché ici : chaque fonction renvoie des événements
// (haut fait débloqué, récompense Dehors+ en attente) que l'app transforme en notification.
import { catalog } from "./catalog";
import { facts } from "./facts";
import { seasonInfo } from "./seasons";
import type { Achievement, Ctx, GameEvent } from "./types";
import { dayKey } from "./util";

/** Débloque un haut fait (s'il existe et n'est pas déjà débloqué). Renvoie true s'il vient d'être débloqué. */
export function unlock(id: string, L: Achievement[], ctx: Ctx, events: GameEvent[]): boolean {
  const S = ctx.state;
  if (S.unlocked[id]) return false;
  const a = L.find((x) => x.id === id);
  if (!a) return false;
  S.unlocked[id] = { at: ctx.now };
  const k = dayKey(ctx.now);
  if (!S.days.includes(k)) S.days.push(k);
  events.push({ type: "unlock", a });
  return true;
}

/**
 * Les récompenses premium gagnées sans Dehors+ attendent jusqu'à la fin de leur saison, puis disparaissent.
 * Si le parcours premium est ouvert, elles sont débloquées à leur date d'origine.
 */
export function settleEarned(L: Achievement[], ctx: Ctx, events: GameEvent[]): void {
  const S = ctx.state;
  if (!S.earned || typeof S.earned !== "object") S.earned = {};
  const cur = seasonInfo(ctx.now).key, ok = ctx.seasonPlusOK;
  Object.keys(S.earned).forEach((id) => {
    const a = L.find((x) => x.id === id), e = S.earned[id];
    if (!a || !a.plus || a.season !== cur || S.unlocked[id] || !e || typeof e.at !== "number") { delete S.earned[id]; return; }
    if (ok) { S.unlocked[id] = { at: e.at }; delete S.earned[id]; events.push({ type: "unlock", a }); }
  });
}

/**
 * Débloque en chaîne tout ce que la progression permet (jalons, séries, saisons, secrets…),
 * jusqu'à ce que plus rien ne bouge. À appeler après chaque changement de la progression.
 */
export function cascade(ctx: Ctx, events: GameEvent[] = []): GameEvent[] {
  const S = ctx.state, L = catalog(ctx);
  if (ctx.plusOn) settleEarned(L, ctx, events);
  let changed = true, guard = 0;
  while (changed && guard++ < 10) {
    changed = false;
    const f = facts(L, ctx);
    L.forEach((a) => {
      if (a.test && !S.unlocked[a.id] && a.test(f)) {
        if (a.plus && !ctx.seasonPlusOK) {
          if (!S.earned[a.id]) { S.earned[a.id] = { at: ctx.now }; events.push({ type: "earned", a }); }
        } else {
          unlock(a.id, L, ctx, events);
          changed = true;
        }
      }
    });
  }
  return events;
}

/** Les récompenses Dehors+ de la saison en cours qui attendent l'abonnement. */
export function earnedNow(L: Achievement[], ctx: Ctx): Achievement[] {
  const S = ctx.state;
  if (!ctx.plusOn || !S.earned) return [];
  const cur = seasonInfo(ctx.now).key;
  return L.filter((a) => a.plus && a.season === cur && S.earned[a.id] && !S.unlocked[a.id]);
}

/** Nombre de secrets encore cachés. */
export function secretsLeft(L: Achievement[], ctx: Ctx): number {
  return L.filter((a) => a.hidden && !ctx.state.unlocked[a.id]).length;
}
