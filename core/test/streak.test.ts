// La série de jours dehors et le rappel du soir (heure de Paris, comme `npm test`).
import { describe, expect, it } from "vitest";
import { STREAK_GOALS, catalog, dayKey, fresh, streakGoal, streakNow, streakReminder, type State } from "../src";

const at = (s: string) => +new Date(s);
function withDays(...days: string[]): State {
  const S = fresh();
  S.days = days;
  return S;
}

describe("série en cours", () => {
  it("compte les jours de suite jusqu'à aujourd'hui", () => {
    const now = at("2026-12-04T10:00");
    expect(streakNow(fresh(), now)).toEqual({ n: 0, today: false });
    expect(streakNow(withDays("2026-12-02", "2026-12-03", "2026-12-04"), now)).toEqual({ n: 3, today: true });
    expect(streakNow(withDays("2026-12-04"), now)).toEqual({ n: 1, today: true });
  });

  it("garde la série d'hier tant que la journée n'est pas finie", () => {
    const now = at("2026-12-04T21:00");
    expect(streakNow(withDays("2026-12-01", "2026-12-02", "2026-12-03"), now)).toEqual({ n: 3, today: false });
    // Un jour manqué : la série est perdue
    expect(streakNow(withDays("2026-12-01", "2026-12-02"), now)).toEqual({ n: 0, today: false });
    // Un trou plus ancien ne compte pas
    expect(streakNow(withDays("2026-11-20", "2026-12-03", "2026-12-04"), now)).toEqual({ n: 2, today: true });
  });

  it("traverse le changement d'heure sans perdre de jour", () => {
    // Passage à l'heure d'été le 29 mars 2026, à l'heure d'hiver le 25 octobre 2026
    expect(streakNow(withDays("2026-03-28", "2026-03-29", "2026-03-30"), at("2026-03-30T00:30"))).toEqual({ n: 3, today: true });
    expect(streakNow(withDays("2026-10-24", "2026-10-25", "2026-10-26"), at("2026-10-26T23:50"))).toEqual({ n: 3, today: true });
  });

  it("donne le prochain palier, avec des hauts faits qui existent", () => {
    expect(streakGoal(0)).toEqual({ n: 7, id: "serie7" });
    expect(streakGoal(7)).toEqual({ n: 30, id: "long:serie30" });
    expect(streakGoal(364)).toEqual({ n: 365, id: "long:serie365" });
    expect(streakGoal(365)).toBeNull();
    const ids = new Set(catalog({ state: fresh(), now: Date.now(), venues: [], plusOn: true, authOn: true, seasonPlusOK: false, secured: false }).map((a) => a.id));
    STREAK_GOALS.forEach(([, id]) => expect(ids.has(id), id).toBe(true));
  });
});

describe("rappel du soir", () => {
  it("demain à 19 h quand aujourd'hui compte déjà", () => {
    const r = streakReminder(withDays("2026-12-03", "2026-12-04"), at("2026-12-04T10:00"))!;
    expect(new Date(r.at).toString()).toBe(new Date("2026-12-05T19:00").toString());
    expect(r.n).toBe(2);
    expect(r.title).toBe("Ta série de 2 jours 🔥");
  });

  it("ce soir à 19 h quand la série risque de s'arrêter, rien s'il est trop tard", () => {
    const S = withDays("2026-12-02", "2026-12-03");
    expect(streakReminder(S, at("2026-12-04T08:00"))!.at).toBe(at("2026-12-04T19:00"));
    expect(streakReminder(S, at("2026-12-04T19:30"))).toBeNull();
  });

  it("propose de lancer la série après un seul jour, et se tait sans série", () => {
    const r = streakReminder(withDays("2026-12-03"), at("2026-12-04T09:00"))!;
    expect(r.n).toBe(1);
    expect(r.title).toBe("Lance ta série 🔥");
    expect(streakReminder(fresh(), at("2026-12-04T09:00"))).toBeNull();
    expect(streakReminder(withDays("2026-11-30"), at("2026-12-04T09:00"))).toBeNull();
  });

  it("tombe le bon jour au changement d'heure", () => {
    const r = streakReminder(withDays("2026-10-24", "2026-10-25"), at("2026-10-25T08:00"))!;
    expect(dayKey(r.at)).toBe("2026-10-26");
    expect(new Date(r.at).getHours()).toBe(19);
  });
});
