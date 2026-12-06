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
