// Recherche des hauts faits (onglet Hauts faits de l'app) : une règle propre à l'app, sans équivalent dans la PWA.
import { describe, expect, it } from "vitest";
import * as core from "../src";

const NOW = Date.UTC(2026, 11, 6, 12);

function setup(unlocked: string[] = []) {
  const state = core.fresh();
  unlocked.forEach((id) => { state.unlocked[id] = { at: NOW - 1000 }; });
  const ctx: core.Ctx = { state, now: NOW, venues: [], plusOn: true, authOn: true, seasonPlusOK: false, secured: false };
  const L = core.catalog(ctx);
  // Comme dans l'app : pas de secret caché tant qu'on ne l'a pas trouvé
  return { L, search: core.achSearch(L, (a) => !a.hidden || !!state.unlocked[a.id]) };
}
const ids = (r: core.Achievement[]) => r.map((a) => a.id);

describe("searchWords", () => {
  it("garde les mots utiles, sans accents ni mots vides", () => {
    expect(core.searchWords("Faire du VÉLO à Marseille")).toEqual(["velo", "marseille"]);
  });
  it("recolle les milliers et sépare les nombres des unités", () => {
    expect(core.searchWords("Courir 10 000 km")).toEqual(["courir", "10000", "km"]);
    expect(core.searchWords("10km")).toEqual(["10", "km"]);
    expect(core.searchWords("Gagner 1 000 €")).toEqual(["gagner", "1000", "euro"]);
  });
});

describe("achSearch", () => {
  const { search } = setup();

  it("« courir 10 kilomètres » : le 10 km d'abord, puis les autres courses", () => {
    const r = ids(search("courir 10 kilomètres"));
    expect(r[0]).toBe("honneur:sport:10km");
    for (const id of ["honneur:sport:5km", "honneur:sport:semi", "honneur:sport:marathon", "honneur:sport:trail"]) expect(r).toContain(id);
    // Pas les courses au marché, ni les cours de yoga, ni le vélo
    expect(r).not.toContain("honneur:food:marche");
    expect(r).not.toContain("honneur:sport:yoga");
    expect(r).not.toContain("honneur:sport:velo100");
  });

  it("compare les nombres en entier : 10 km ne trouve ni 5 km ni 100 km", () => {
    const r = ids(search("10 km"));
    expect(r).toContain("honneur:sport:10km");
    expect(r).toContain("honneur:sport:rando");
    expect(r).not.toContain("honneur:sport:5km");
    expect(r).not.toContain("honneur:sport:velo100");
  });

  it("10 000 pas s'écrit avec ou sans espace", () => {
    expect(ids(search("10000 pas"))[0]).toBe("honneur:sport:10000pas");
    expect(ids(search("10 000 pas"))[0]).toBe("honneur:sport:10000pas");
  });

  it("retrouve les mots de la même famille", () => {
    expect(ids(search("natation"))).toContain("honneur:sport:nage1k");
    expect(ids(search("grimper"))).toContain("honneur:sport:escalade");
    expect(ids(search("rando"))).toContain("honneur:sport:rando30");
  });

  it("trouve un mot en cours de frappe", () => {
    expect(ids(search("marat"))).toContain("honneur:sport:marathon");
  });

  it("une ville : la ville d'abord, puis ce qu'on y fait", () => {
    const r = ids(search("marseille"));
    expect(r[0]).toBe("ville:Marseille");
    expect(r).toContain("honneur:food:bouillabaisse");
  });

  it("ne dévoile pas les secrets cachés, sauf ceux déjà trouvés", () => {
    expect(ids(search("noctambule"))).not.toContain("noctambule");
    expect(ids(setup(["noctambule"]).search("noctambule"))).toContain("noctambule");
  });

  it("rien à chercher : rien à montrer", () => {
    expect(search("")).toEqual([]);
    expect(search("faire le")).toEqual([]);
  });

  it("le titre exact passe devant", () => {
    expect(search("france")[0].id).toBe("pays:France");
  });

  it("le titre compte plus que la description", () => {
    expect(search("tour eiffel")[0].id).toBe("site:eiffel");
  });

  it("aucun haut fait n'a tous les mots : garde ceux qui ont le mot rare", () => {
    const r = ids(search("admirer la tour eiffel"));
    expect(r[0]).toBe("site:eiffel");
    expect(r).toContain("honneur:culture:eiffel_nuit");
  });
});

describe("achSearch : un endroit donne tout ce qu'on peut y faire", () => {
  const { search } = setup();

  it("« Normandie » : le tour de la Normandie, puis ses villes, ses lieux et ses spécialités", () => {
    const r = ids(search("Normandie"));
    expect(r[0]).toBe("meta:normandie");
    for (const id of ["ville:Rouen", "ville:Étretat", "ville:Le Mont-Saint-Michel", "site:falaises", "site:msm", "site:cathrouen"]) expect(r).toContain(id);
  });
  it("« bretagne », « côte d'azur », « Pays basque » : les villes et les spécialités de la région", () => {
    const br = ids(search("bretagne"));
    for (const id of ["ville:Brest", "ville:Saint-Malo", "honneur:food:kouign"]) expect(br).toContain(id);
    const az = ids(search("côte d'azur"));
    for (const id of ["ville:Nice", "ville:Cannes", "honneur:food:socca", "site:promenade"]) expect(az).toContain(id);
    expect(ids(search("Pays basque"))).toContain("ville:Biarritz");
  });
  it("un pays tapé en entier : le pays d'abord, puis ses villes et leurs lieux", () => {
    const r = ids(search("italie"));
    expect(r[0]).toBe("pays:Italie");
    for (const id of ["ville:Rome", "site:colisee", "honneur:food:gelato"]) expect(r).toContain(id);
  });
  it("un mot qui n'est pas une région n'amène pas de villes en plus", () => {
    expect(ids(search("courir 10 kilomètres")).some((id) => id.startsWith("ville:"))).toBe(false);
  });
});

describe("achSearch : des défis pour tout et n'importe quoi", () => {
  const { search } = setup();
  it("« bowling » : le strike", () => {
    expect(ids(search("bowling"))[0]).toBe("honneur:sport:bowling");
  });
  it("« voiture » : le covoiturage, les belles mécaniques, le road trip", () => {
    const r = ids(search("voiture"));
    for (const id of ["honneur:social:covoiturage", "honneur:culture:auto", "honneur:defis:roadtrip"]) expect(r).toContain(id);
  });
});

describe("achSearch : les idées proposées quand rien ne sort donnent toujours quelque chose", () => {
  const { search } = setup();
  it.each(["bowling", "musée", "Normandie", "courir", "pique-nique", "karaoké", "Italie", "plage"])("« %s »", (q) => {
    expect(search(q).length).toBeGreaterThan(0);
  });
});

describe("achSearch : toutes les régions, les continents et les catégories", () => {
  const { search } = setup();
  it("« Île-de-France » : Paris, Versailles et leurs lieux d'abord, pas toutes les villes de France", () => {
    const r = ids(search("Île-de-France"));
    for (const id of ["meta:parisien", "ville:Paris", "ville:Versailles", "site:eiffel", "site:louvre", "site:versailles"]) expect(r).toContain(id);
    expect(r).not.toContain("ville:Lyon");
    expect(r.indexOf("ville:Paris")).toBeLessThan(5);
  });
  it("une région à l'étranger : « Toscane », « Écosse »", () => {
    expect(ids(search("Toscane"))).toEqual(expect.arrayContaining(["ville:Florence", "ville:Pise", "site:pise"]));
    expect(ids(search("écosse"))).toContain("ville:Édimbourg");
  });
  it("un continent ou un groupe de pays : ses pays et leurs villes", () => {
    const asie = ids(search("asie"));
    for (const id of ["pays:Japon", "ville:Tokyo", "pays:Thaïlande"]) expect(asie).toContain(id);
    const sc = ids(search("Scandinavie"));
    for (const id of ["meta:nordique", "pays:Norvège", "ville:Oslo", "ville:Bergen"]) expect(sc).toContain(id);
  });
  it("une catégorie : tous ses hauts faits, des plus faciles aux plus durs", () => {
    const sport = search("sport");
    expect(sport.length).toBeGreaterThan(60);
    expect(sport.slice(0, 20).every((a) => a.cat === "sport")).toBe(true);
    expect(search("bien-être")[0].cat).toBe("mental");
    expect(ids(search("rencontres"))).toContain("honneur:social:inconnu");
  });
});

describe("placeFit", () => {
  // Les villes et les lieux mythiques, rangés comme sur la carte
  const names = core.CITIES.map((c) => c[0] as string).concat(core.SITES.map((x) => x[1] as string));
  const find = (q: string) => { const fit = core.placeFit(q); return names.filter((x) => fit(x) >= 0).sort((a, b) => fit(a) - fit(b)); };

  it("met d'abord ce qui commence par ce qu'on tape", () => {
    expect(find("mar").slice(0, 3)).toEqual(["Marseille", "Marrakech", "Marbella"]);
    expect(find("mar").indexOf("Saint-Marin")).toBeLessThan(find("mar").indexOf("Butte Montmartre"));
    expect(find("ni")[0]).toBe("Nice");
  });
  it("se passe des tirets, des accents et des apostrophes, dans les deux sens", () => {
    expect(find("saint malo")).toEqual(["Saint-Malo"]);
    expect(find("Saint-Malo")).toEqual(["Saint-Malo"]);
    expect(find("aix en prov")).toEqual(["Aix-en-Provence"]);
    expect(find("mont saint")[0]).toBe("Le Mont-Saint-Michel");
    expect(find("nimes")).toEqual(["Nîmes"]);
    expect(find("tete d’or")).toEqual(["Parc de la Tête d'Or"]);
    expect(find("saint denis la reunion")).toEqual(["Saint-Denis (La Réunion)"]);
    expect(core.placeFit("sacre coeur")("Basilique du Sacré-Cœur")).toBe(1);
    expect(core.placeFit("tromso")("Tromsø")).toBe(0);
  });
  it("trouve chaque lieu par son nom, avec ou sans tiret", () => {
    for (const x of names) { expect(find(x)[0]).toBe(x); expect(core.placeFit(x.replace(/[^\p{L}\p{N}]+/gu, " "))(x), x).toBe(0); }
  });
  it("ne trouve rien pour rien", () => {
    expect(find("")).toEqual([]);
    expect(find("  ")).toEqual([]);
    expect(find("zzz")).toEqual([]);
  });
});
