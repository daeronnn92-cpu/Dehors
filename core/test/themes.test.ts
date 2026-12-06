// Collections par thème (stades de légende, merveilles du monde, saveurs de France…) : une règle propre à l'app.
import { describe, expect, it } from "vitest";
import { ALBUM_MIN, LIST_PACKS, THEMES, byIdOf, catalog, fresh, localCities, themeCollection, themeCollections, themeMedalsWon, themesOf, type State } from "../src";

const ctxOf = (S: State) => ({ state: S, now: Date.UTC(2026, 11, 6, 12), venues: [], plusOn: true, authOn: true, seasonPlusOK: false, secured: false });
const setup = () => {
  const S = fresh();
  return { S, byId: byIdOf(catalog(ctxOf(S))) };
};
const idsOf = (k: string) => THEMES.find((t) => t.k === k)!.ids;

describe("collections par thème", () => {
  it("ne contiennent que des hauts faits du catalogue, sans doublon", () => {
    const { byId } = setup();
    expect(new Set(THEMES.map((t) => t.k)).size).toBe(THEMES.length);
    THEMES.forEach((t) => {
      expect(new Set(t.ids).size).toBe(t.ids.length);
      expect(t.ids.length).toBeGreaterThanOrEqual(ALBUM_MIN);
      t.ids.forEach((id) => expect(byId[id], t.k + " : " + id).toBeTruthy());
    });
  });

  it("Saveurs de France : les spécialités des villes de France, outre-mer compris", () => {
    const ids = idsOf("saveurs");
    for (const k of ["bouillabaisse", "socca", "cassoulet", "canele", "kouign", "fondue", "carry"]) expect(ids).toContain("honneur:food:" + k);
    // Pas les spécialités d'ailleurs, ni les expériences qui ne se mangent pas
    for (const k of ["gaufre", "tapas", "gelato", "bagel", "the_menthe"]) expect(ids).not.toContain("honneur:food:" + k);
    expect(ids).not.toContain("honneur:culture:marche_noel");
  });

  it("Stades de légende : les stades, pas les circuits ni les cols", () => {
    const ids = idsOf("stades");
    for (const k of ["velodrome", "parc", "campnou", "wembley"]) expect(ids).toContain("site:" + k);
    for (const k of ["lemans", "tourmalet", "alpedhuez"]) expect(ids).not.toContain("site:" + k);
  });

  it("Merveilles du monde : les mêmes que le pack de Ma liste", () => {
    expect(idsOf("merveilles")).toEqual(LIST_PACKS.find((p) => p.k === "merveilles")!.ids);
  });

  it("compte ce qui est fait et donne les mêmes médailles que les villes", () => {
    const { S, byId } = setup();
    ["site:velodrome", "site:parc"].forEach((id) => { S.unlocked[id] = { at: 1 }; });
    const st = themeCollection("stades", byId, S)!;
    expect([st.got, st.items.length, st.medal]).toEqual([2, 8, 1]);
    expect(st.title).toBe("Stades de légende");
    expect(themeCollection("inconnu", byId, S)).toBeNull();
    expect(themeCollections(byId, S).map((t) => t.k)).toEqual(THEMES.map((t) => t.k));
  });

  it("sait où goûter une spécialité, pour ranger les plus proches d'abord", () => {
    expect(localCities("honneur:food:socca")).toEqual(["Nice", "Menton"]);
    expect(localCities("honneur:food:carry")).toEqual(["Saint-Denis (La Réunion)"]);
    expect(localCities("site:velodrome")).toEqual([]);
  });

  it("dit dans quelles collections est un haut fait", () => {
    const { S, byId } = setup();
    expect(themesOf("site:grandcanyon", byId, S).map((t) => t.k)).toEqual(["merveilles", "nature"]);
    expect(themesOf("honneur:food:bouillabaisse", byId, S).map((t) => t.k)).toEqual(["saveurs"]);
    expect(themesOf("honneur:sport:marathon", byId, S)).toEqual([]);
  });

  it("annonce une médaille seulement quand un haut fait débloqué à l'instant la fait gagner", () => {
    const { S, byId } = setup();
    S.unlocked["site:velodrome"] = { at: 1 };
    expect(themeMedalsWon(["site:velodrome"], byId, S)).toEqual([]); // 1 stade sur 8 : pas encore le bronze
    S.unlocked["site:parc"] = { at: 2 };
    expect(themeMedalsWon(["site:parc"], byId, S).map((t) => [t.k, t.medal])).toEqual([["stades", 1]]);
    // Déjà en bronze : un troisième stade ne change rien
    S.unlocked["site:sdf"] = { at: 3 };
    expect(themeMedalsWon(["site:sdf"], byId, S)).toEqual([]);
    // Un haut fait hors des collections par thème, ou pas débloqué, ne fait rien
    expect(themeMedalsWon(["ville:Marseille", "site:wembley"], byId, S)).toEqual([]);
  });
});
