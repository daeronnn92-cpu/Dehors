// Le pseudo du premier lancement : des messages précis, et des variantes qui passent chez le serveur.
import { describe, expect, it } from "vitest";
import * as core from "../src";

/** Ce que vérifie `register` (02_comptes_relies.sql) après avoir retiré les espaces en trop. */
const server = (p: string) => { const v = p.replace(/\s+/g, " ").trim(); return v.length >= 2 && v.length <= 20 && core.PSEUDO_RE.test(v); };
const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

describe("ce qui ne va pas dans un pseudo", () => {
  it("rien à dire quand tout va bien, ni tant qu'on n'a rien écrit", () => {
    ["", " ", "M", "Marco", "Zoé 13", "l'ami", "Jean-Luc_92", "É.T.", "Ørsted", "Žižka", "7 lieues"].forEach((v) => expect(core.pseudoIssue(v), v).toBe(""));
  });
  it("nomme ce qui gêne", () => {
    expect(core.pseudoIssue("Marco🧭")).toBe("Pas d'emoji dans le pseudo : tu en choisiras un dans ton profil.");
    ["❤️", "☀️ Marco", "1️⃣", "⌚ Zoé", "👨‍👩‍👧", "🏳️‍🌈"].forEach((v) => expect(core.pseudoIssue(v), v).toMatch(/^Pas d'emoji/));
    expect(core.pseudoIssue("marco@home")).toBe("« @ » n'est pas possible : lettres, chiffres, espaces et _ . ' - seulement.");
    expect(core.pseudoIssue("@marco")).toMatch(/^« @ »/);
    expect(core.pseudoIssue("Иван")).toMatch(/^« И »/);
    expect(core.pseudoIssue("Marco !")).toMatch(/^« ! »/);
    ["_marco", "-marco", ".marco", "'marco"].forEach((v) => expect(core.pseudoIssue(v), v).toBe("Commence par une lettre ou un chiffre."));
  });
  it("la longueur ne se dit qu'au moment de valider", () => {
    expect(core.pseudoCheck("  ")).toBe("Écris ton pseudo pour commencer.");
    expect(core.pseudoCheck("M")).toBe("Encore une lettre : il en faut au moins 2.");
    expect(core.pseudoCheck("a".repeat(21))).toBe("Un peu trop long : 20 caractères au plus.");
    expect(core.pseudoCheck("a".repeat(20))).toBe("");
    expect(core.pseudoCheck("M@")).toMatch(/^« @ »/);
  });
  it("le clavier de l'iPhone écrit ses propres apostrophes et tirets : ils passent", () => {
    expect(core.cleanPseudo("l\u2019ami")).toBe("l'ami");
    expect(core.cleanPseudo("Jean\u2013Luc")).toBe("Jean-Luc");
    expect(core.cleanPseudo("  Marco \u00a0 Polo ")).toBe("Marco Polo");
    expect(core.cleanPseudo("Zoe\u0301")).toBe("Zoé");
    expect(core.pseudoCheck("l\u2019ami")).toBe("");
    expect(server(core.cleanPseudo("l\u2019ami"))).toBe(true);
    expect(server("l\u2019ami")).toBe(false); // sans ça, le serveur refusait une apostrophe pourtant permise
  });
  it("ce qui passe ici passe au serveur, et le reste non", () => {
    const abc = [..."aéZ9 _.'-’–@!🧭ñИ"], r = dice(7);
    for (let i = 0; i < 4000; i++) {
      const raw = Array.from({ length: Math.floor(r() * 24) }, () => abc[Math.floor(r() * abc.length)]).join("");
      expect(core.pseudoCheck(raw) === "", JSON.stringify(raw)).toBe(server(core.cleanPseudo(raw)));
    }
  });
});

describe("des variantes quand il est pris", () => {
  it("trois variantes, toutes possibles, jamais le pseudo de départ", () => {
    ["Marco", "Zoé", "Jean-Christophe", "Jean-Christophe Dupo", "a".repeat(20), "l\u2019ami", "7 lieues"].forEach((p, i) => {
      const out = core.pseudoIdeas(p, [], dice(i + 1));
      expect(out, p).toHaveLength(3);
      expect(new Set(out.map((x) => x.toLowerCase())).size, p).toBe(3);
      out.forEach((x) => { expect(server(x), x).toBe(true); expect(x.toLowerCase()).not.toBe(core.cleanPseudo(p).toLowerCase()); });
    });
  });
  it("deux avec des mots, une avec trois chiffres", () => {
    const out = core.pseudoIdeas("Marco", [], dice(3));
    expect(out.filter((x) => / \d{3}$/.test(x))).toHaveLength(1);
    expect(out.every((x) => x.startsWith("Marco "))).toBe(true);
  });
  it("ne coupe pas un mot en deux : un pseudo trop long garde son premier mot", () => {
    for (let i = 1; i < 40; i++) {
      core.pseudoIdeas("Maximilienne Alexan", [], dice(i)).forEach((x) => expect(x).toMatch(/^Maximilienne ([a-zé']+( [a-z]+)*|\d{3})$/));
      core.pseudoIdeas("Lou des bois", [], dice(i)).forEach((x) => expect(x).toMatch(/^Lou( des bois)? ([a-zé']+( [a-z]+)*|\d{3})$/));
      // Un seul mot, trop long : seulement des nombres
      core.pseudoIdeas("Anticonstitutionnel", [], dice(i)).forEach((x) => expect(x).toMatch(/^Anticonstitution \d{3}$/));
    }
  });
  it("repart du pseudo de départ quand une variante est prise aussi, sans la reproposer", () => {
    let p = "Marco";
    const tried = [p], r = dice(5);
    for (let i = 0; i < 12; i++) {
      const out = core.pseudoIdeas(p, tried, r);
      expect(out).toHaveLength(3);
      out.forEach((x) => { expect(tried).not.toContain(x); expect(x).toMatch(/^Marco ([a-zé']+( [a-z]+)*|\d{3})$/); });
      p = out[i % 3];
      tried.push(p);
    }
  });
  it("ne propose rien autour des noms de l'équipe, ni d'un pseudo impossible", () => {
    ["Admin", "Dehors", "équipe dehors", "Modérateur", "support", "@@", ""].forEach((p) => expect(core.pseudoIdeas(p), p).toEqual([]));
  });
});
