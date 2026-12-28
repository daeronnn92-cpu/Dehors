// Les textes des hauts faits, tels que l'app les montre : ceux de la PWA, relus dans words.ts.
import { describe, expect, it } from "vitest";
import * as core from "../src";

/** Les quatre saisons, l'une après l'autre : chacune a ses défis. */
const DAYS = [Date.UTC(2026, 11, 28, 12), Date.UTC(2027, 3, 15, 12), Date.UTC(2027, 6, 15, 12), Date.UTC(2027, 9, 15, 12)];
const ctxAt = (now: number): core.Ctx => ({ state: core.fresh(), now, venues: [{ code: "abc", name: "Café du Port", city: "Marseille", cat: "food", lat: 43.3, lng: 5.37 } as core.Venue],
  plusOn: true, authOn: true, seasonPlusOK: true, secured: false });
const all = DAYS.map((d) => ({ pwa: core.pwaCatalog(ctxAt(d)), app: core.catalog(ctxAt(d)) }));
/** Chaque haut fait une fois, sans les villes ni les pays (leur texte, c'est leur nom). */
const each = new Map<string, core.Achievement>();
all.forEach(({ app }) => app.forEach((a) => { if (!/^(ville|pays):/.test(a.id)) each.set(core.wordKey(a.id), a); }));
const list = [...each.values()];

describe("textes de l'app", () => {
  it("rien d'autre que les mots ne change : identifiants, points, paliers, ordre (sans les défis retirés, voir safe.test.ts)", () => {
    all.forEach(({ pwa, app }) => {
      const bare = (L: core.Achievement[]) => L.map((a) => [a.id, a.cat, a.sub, a.pts, a.tier, a.icon, !!a.honor, !!a.hidden, a.crit]);
      expect(bare(app)).toEqual(bare(pwa.filter((a) => !core.GONE.has(core.wordKey(a.id)))));
    });
  });

  it("chaque ligne de words.ts sert à quelque chose", () => {
    const pwa = new Map(all.flatMap(({ pwa: L }) => L).map((a) => [core.wordKey(a.id), a]));
    Object.entries(core.WORDS).forEach(([k, [t, d]]) => {
      const a = pwa.get(k);
      expect(a, "haut fait inconnu : " + k).toBeTruthy();
      expect(!!(t || d), "ligne vide : " + k).toBe(true);
      expect(t, "titre déjà le même : " + k).not.toBe(a!.title);
      expect(d, "description déjà la même : " + k).not.toBe(a!.desc);
    });
  });

  it("une description commence par un verbe, tient en une phrase, et finit sans point", () => {
    const VERB = /^(?:(?:Te |T'|S')[a-zà-ÿ]|[A-ZÉÊ])[a-zà-ÿœ-]*(?:er|ir|re)(?=[\s,]|$)/;
    const odd = list.filter((a) => !/^(lieu|spot):/.test(a.id)).filter((a) => !VERB.test(a.desc) || /[.!]$|\s\s|’/.test(a.desc) || a.desc.length > 70 || a.title.length > 32);
    expect(odd.map((a) => a.id + " : " + a.title + " | " + a.desc)).toEqual([]);
  });

  it("deux hauts faits n'ont pas le même nom", () => {
    all.forEach(({ app }) => {
      const seen = new Map<string, string>(), twice: string[] = [];
      app.filter((a) => !/^(ville|pays):/.test(a.id)).forEach((a) => { if (seen.has(a.title)) twice.push(a.title + " : " + seen.get(a.title) + ", " + a.id); seen.set(a.title, a.id); });
      expect(twice).toEqual([]);
    });
  });

  it("une phrase dite au joueur va à tout le monde : rien d'accordé au masculin", () => {
    const odd = list.filter((a) => /(^|[^a-zà-ÿ])(seul|allé|né|prêt|inconnu|payé|être (?:invité|payé|rémunéré|actif))(?![a-zà-ÿ])/i.test(a.desc));
    expect(odd.map((a) => a.id + " : " + a.desc)).toEqual([]);
  });

  it("un grand accomplissement dit le bon nombre d'étapes", () => {
    const N: Record<string, number> = { six: 6, sept: 7, dix: 10 };
    list.filter((a) => a.crit).forEach((a) => {
      const n = /\b(\d+|six|sept|dix)\b/i.exec(a.title + " " + a.desc.replace("4 000 m", ""))?.[1].toLowerCase();
      if (n) expect(N[n] || +n, a.id).toBe(a.crit!.length);
    });
  });

  it("aucune vitesse à dépasser sans dire dans quoi", () => {
    list.filter((a) => /km\/h/.test(a.desc)).forEach((a) => expect(a.desc, a.id).toMatch(/train|avion/));
  });

  it("la recherche comprend les nouveaux mots et les anciens", () => {
    const L = core.catalog(ctxAt(DAYS[0])), search = core.achSearch(L, (a) => !a.hidden);
    const find = (q: string) => search(q).map((a) => a.id);
    expect(find("cinéma en solo")[0]).toBe("honneur:culture:cinema");
    expect(find("aller seul au cinéma")[0]).toBe("honneur:culture:cinema");
    expect(find("inconnu")).toContain("honneur:social:compliment");
    expect(find("homme de fer")[0]).toBe("honneur:sport:triathlon");
    expect(find("golden hour")[0]).toBe("honneur:nature:coucher");
    expect(find("sept merveilles")).toContain("meta:merveilles");
    expect(find("bagel")[0]).toBe("honneur:food:bagel");
  });
});
