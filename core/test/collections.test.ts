// Collections d'une ville : albums par thème, médailles, et Légende quand tout est fait.
import { describe, expect, it } from "vitest";
import {
  ALBUM_MIN, CITIES, allTitles, byIdOf, catalog, cityByName, cityCollection, cityLocal, citySites, earnLegend, fresh, legends,
  atCity, legendTitle, medalOf, merge, nextMedal, NO_PLUS, themeOf, type Spot, type State,
} from "../src";

const ctxOf = (S: State) => ({ state: S, now: Date.UTC(2026, 11, 4, 12), venues: [], plusOn: true, authOn: true, seasonPlusOK: false, secured: false });
const spot = (q: number, cat: string, kind: string, city = "Marseille"): Spot => ({
  qid: "Q" + q, name: kind + " " + q, lat: 43.3 + q / 1000, lng: 5.37, cat, tier: 1, r: 200, kind, city, fr: "", en: "", img: "", descr: "", com: "",
});
const SPOTS = [
  spot(1, "nature", "parc"), spot(2, "nature", "jardin botanique"), spot(3, "nature", "parc zoologique"),
  spot(4, "nature", "plage"), spot(5, "culture", "musée"), spot(6, "culture", "musée d'art"), spot(7, "culture", "basilique mineure"),
];
const marseille = cityByName("Marseille")!;

describe("médailles", () => {
  it("bronze au quart, argent à la moitié, or quand tout est fait", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map((g) => medalOf(g, 8))).toEqual([0, 0, 1, 1, 2, 2, 2, 2, 3]);
    expect([0, 1, 2, 3].map((g) => medalOf(g, 3))).toEqual([0, 1, 2, 3]);
    expect(medalOf(0, 0)).toBe(0);
  });

  it("dit ce qu'il reste pour la médaille suivante", () => {
    expect(nextMedal(0, 8)).toEqual({ level: 1, need: 2 });
    expect(nextMedal(2, 8)).toEqual({ level: 2, need: 2 });
    expect(nextMedal(5, 8)).toEqual({ level: 3, need: 3 });
    expect(nextMedal(8, 8)).toBeNull();
    expect(nextMedal(0, 45)).toEqual({ level: 1, need: 12 });
  });
});

describe("collection d'une ville", () => {
  it("range la ville, ses lieux mythiques, ses incontournables et ses expériences locales", () => {
    const S = fresh(), byId = byIdOf(catalog(ctxOf(S)));
    const col = cityCollection(marseille, SPOTS, byId, S);
    const ids = col.all.items.map((a) => a.id);
    expect(ids[0]).toBe("ville:Marseille");
    expect(new Set(ids).size).toBe(ids.length);
    citySites(marseille).forEach((id) => expect(ids).toContain(id));
    cityLocal(marseille).forEach((id) => expect(ids).toContain(id));
    expect(cityLocal(marseille)).toContain("honneur:food:bouillabaisse");
    // Pas les exploits qu'on peut faire partout (finir un marathon est proposé à Paris, mais pas dans sa collection)
    const paris = cityCollection(cityByName("Paris")!, [], byId, S).all.items.map((a) => a.id);
    expect(paris).not.toContain("honneur:sport:marathon");
    expect(paris).toContain("ville:Paris");
    expect(ids).toHaveLength(1 + citySites(marseille).length + SPOTS.length + cityLocal(marseille).length);
    // Les albums ont au moins 3 hauts faits : les parcs oui, les musées (2) et la plage (1) non
    const keys = col.albums.map((a) => a.k);
    expect(keys).toContain("parcs");
    expect(keys).not.toContain("musees");
    expect(keys).not.toContain("eau");
    col.albums.forEach((a) => expect(a.items.length).toBeGreaterThanOrEqual(ALBUM_MIN));
    expect(col.albums.find((a) => a.k === "parcs")!.items.map((a) => a.id)).toEqual(["spot:Q1", "spot:Q2", "spot:Q3"]);
  });

  it("compte ce qui est fait et donne la médaille", () => {
    const S = fresh();
    S.unlocked["spot:Q1"] = { at: 1 };
    S.unlocked["spot:Q2"] = { at: 2 };
    S.unlocked["ville:Marseille"] = { at: 3 };
    const col = cityCollection(marseille, SPOTS, byIdOf(catalog(ctxOf(S))), S);
    const parcs = col.albums.find((a) => a.k === "parcs")!;
    expect([parcs.got, parcs.medal]).toEqual([2, 2]);
    expect(col.all.got).toBe(3);
  });
});

describe("albums des incontournables", () => {
  it("range un musée mal typé avec les musées, et le reste d'après son icône", () => {
    expect(themeOf({ ...spot(10, "culture", "site touristique"), name: "Musée Cantini" })).toBe("musees");
    expect(themeOf({ ...spot(11, "culture", "musée"), name: "Château Borély" })).toBe("musees");
    expect(themeOf({ ...spot(12, "culture", "site touristique"), name: "Muséum d'histoire naturelle" })).toBe("musees");
    expect(themeOf(spot(13, "culture", "basilique mineure"))).toBe("monuments");
    expect(themeOf(spot(14, "nature", "plage"))).toBe("eau");
    expect(themeOf(spot(15, "nature", "grotte ornée"))).toBe("reliefs");
    expect(themeOf(spot(16, "culture", "quartier"))).toBe("quartiers");
    expect(themeOf(spot(17, "food", "marché"))).toBe("local");
  });
});

describe("Légendes", () => {
  it("une ville finie donne un titre, gardé même si de nouveaux lieux arrivent", () => {
    const S = fresh(), now = Date.UTC(2026, 11, 4);
    const col = () => cityCollection(marseille, SPOTS, byIdOf(catalog(ctxOf(S))), S);
    expect(earnLegend(S, col(), now)).toBe(false);
    col().all.items.forEach((a) => (S.unlocked[a.id] = { at: 1 }));
    expect(earnLegend(S, col(), now)).toBe(true);
    expect(earnLegend(S, col(), now + 1)).toBe(false);
    expect(legends(S)).toEqual([{ city: "Marseille", at: now }]);
    const t = allTitles(S, NO_PLUS, now).find((x) => x[0] === "legende:Marseille");
    expect(t).toEqual(["legende:Marseille", "Légende de Marseille", true]);
    // Un nouveau lieu dans la ville : la collection n'est plus complète, la Légende reste
    const more = cityCollection(marseille, SPOTS.concat(spot(99, "nature", "parc")), byIdOf(catalog(ctxOf(S))), S);
    expect(more.all.got).toBeLessThan(more.all.items.length);
    expect(legends(S)).toHaveLength(1);
  });

  it("accorde le titre au nom de la ville", () => {
    expect(legendTitle("Marseille")).toBe("Légende de Marseille");
    expect(legendTitle("Étretat")).toBe("Légende d'Étretat");
    expect(legendTitle("Amsterdam")).toBe("Légende d'Amsterdam");
    expect(legendTitle("Le Caire")).toBe("Légende du Caire");
    expect(atCity("Le Caire")).toBe("au Caire");
    expect(atCity("Nice")).toBe("à Nice");
    // Les titres tiennent dans les 40 caractères du classement
    CITIES.forEach((c) => expect(legendTitle(c[0]).length, c[0]).toBeLessThanOrEqual(40));
  });

  it("ignore les villes inconnues et fusionne entre appareils (la date la plus ancienne gagne)", () => {
    const S = fresh();
    S.legends = { Marseille: { at: 50 }, Atlantide: { at: 1 } };
    expect(legends(S).map((x) => x.city)).toEqual(["Marseille"]);
    merge(S, { legends: { Marseille: { at: 10 }, Paris: { at: 99 }, Lyon: "abîmé" } });
    expect(S.legends).toEqual({ Marseille: { at: 10 }, Atlantide: { at: 1 }, Paris: { at: 99 } });
    expect(legends(S).map((x) => x.city)).toEqual(["Marseille", "Paris"]);
    const T = fresh();
    merge(T, {});
    expect(T.legends).toBeUndefined();
    expect(CITIES.some((c) => c[0] === "Atlantide")).toBe(false);
  });
});
