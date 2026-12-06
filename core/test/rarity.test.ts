// Ce que raconte un haut fait gagné : sa rareté, comment il a été validé, et quand.
import { describe, expect, it } from "vitest";
import * as core from "../src";

const NOW = new Date(2026, 11, 7, 10, 0).getTime();

describe("rareté", () => {
  it("toi seul : personne d'autre ne l'a", () => {
    expect(core.rarity(1, 3, true).line).toBe("Personne d'autre ne l'a encore.");
    // Le serveur ne sait pas encore que tu l'as : on te compte quand même
    const r = core.rarity(0, 0, true);
    expect([r.n, r.total, r.line]).toEqual([1, 1, "Personne d'autre ne l'a encore."]);
  });

  it("personne : à toi d'ouvrir la voie", () => {
    expect(core.rarity(0, 10, false).line).toBe("Personne ne l'a encore : à toi d'ouvrir la voie !");
    expect(core.rarity(0, 10, false).detail).toBe("");
  });

  it("un pourcentage, et le détail tant qu'il y a peu de joueurs", () => {
    const r = core.rarity(1, 3, false);
    expect(r.line).toBe("33 % des joueurs l'ont.");
    expect(r.detail).toBe("1 joueur sur 3");
    expect(core.rarity(2, 3, true).detail).toBe("2 joueurs sur 3");
    expect(core.rarity(3, 3, true).line).toBe("Tous les joueurs l'ont.");
    expect(core.rarity(30, 500, true).detail).toBe("");
  });

  it("jamais 100 % tant que quelqu'un ne l'a pas, et moins de 1 % pour les plus rares", () => {
    expect(core.rarity(499, 500, true).line).toBe("99 % des joueurs l'ont.");
    expect(core.rarity(2, 500, true).line).toBe("Moins de 1 % des joueurs l'ont.");
  });

  it("une étiquette seulement pour les plus rares, et à partir de 20 joueurs", () => {
    expect(core.rarity(2, 500, true).tag).toBe("Rarissime");
    expect(core.rarity(30, 500, true).tag).toBe("Très rare");
    expect(core.rarity(100, 500, true).tag).toBe("Rare");
    expect(core.rarity(300, 500, true).tag).toBeNull();
    expect(core.rarity(1, 19, false).tag).toBeNull();
    expect(core.rarity(1, core.RARITY_MIN_PLAYERS, false).tag).toBe("Très rare");
  });
});

describe("comment il a été gagné", () => {
  const state = core.fresh();
  const ctx: core.Ctx = { state, now: NOW, venues: [], plusOn: true, authOn: true, seasonPlusOK: true, secured: false };
  const L = core.catalog(ctx);
  const byId = Object.fromEntries(L.map((a) => [a.id, a]));
  const how = (id: string, S: core.State = state, yt = 0) => core.howWon(byId[id], S, byId, yt).text;

  it("par GPS, par le téléphone, sur l'honneur", () => {
    expect(how("ville:Paris")).toBe("Validé sur place, par GPS");
    expect(how("site:louvre")).toBe("Validé sur place, par GPS");
    expect(how("tel:lever")).toBe("Détecté par ton téléphone");
    expect(how("honneur:sport:bowling")).toBe("Validé sur l'honneur");
    expect(how("liste:n10")).toBe("Grâce à ta liste de rêves");
    expect(how("meta:tdf")).toBe("Toutes les étapes sont faites");
    expect(how("levetot")).toBe("Secret découvert");
    expect(how("long:serie30")).toBe("Gagné grâce à ta régularité");
    expect(how("villes:1")).toBe("Gagné grâce à tes sorties");
  });

  it("un défi du jour relevé en photo, un palier YouTube vérifié", () => {
    const S = { ...state, daily: { "2026-12-06": { id: "honneur:sport:bowling", at: NOW - 864e5 } } };
    expect(how("honneur:sport:bowling", S)).toBe("Défi du jour, relevé en photo");
    expect(how("honneur:createurs:ytor", state, 2_000_000)).toBe("Vérifié sur ta chaîne YouTube");
    expect(how("honneur:createurs:ytor")).toBe("Validé sur l'honneur");
  });
});

describe("quand", () => {
  it("aujourd'hui, hier, puis la date", () => {
    expect(core.wonWhen(new Date(2026, 11, 7, 8, 5).getTime(), NOW)).toBe("Aujourd'hui à 8 h 05");
    expect(core.wonWhen(new Date(2026, 11, 6, 23, 59).getTime(), NOW)).toBe("Hier à 23 h 59");
    expect(core.wonWhen(new Date(2026, 11, 5, 14, 32).getTime(), NOW)).toBe("Le samedi 5 décembre à 14 h 32");
    expect(core.wonWhen(new Date(2026, 11, 1, 9, 0).getTime(), NOW)).toBe("Le mardi 1er décembre à 9 h 00");
    expect(core.wonWhen(new Date(2025, 6, 14, 22, 10).getTime(), NOW)).toBe("Le lundi 14 juillet 2025 à 22 h 10");
  });

  it("hier, même le lendemain d'un changement d'heure", () => {
    const after = new Date(2026, 2, 30, 0, 30).getTime(); // la nuit du 28 au 29 mars 2026 passe à l'heure d'été
    expect(core.wonWhen(new Date(2026, 2, 29, 12, 0).getTime(), after)).toBe("Hier à 12 h 00");
  });
});
