// Personne ne se met en danger pour des points, mineurs compris : ce que l'app a retiré, et ce qu'elle ne doit plus jamais écrire.
import { describe, expect, it } from "vitest";
import * as core from "../src";

const DAYS = [Date.UTC(2026, 11, 28, 12), Date.UTC(2027, 3, 15, 12), Date.UTC(2027, 6, 15, 12), Date.UTC(2027, 9, 15, 12)];
const ctxAt = (now: number, state = core.fresh()): core.Ctx => ({ state, now, venues: [], plusOn: true, authOn: true, seasonPlusOK: true, secured: false });
const all = DAYS.flatMap((d) => core.catalog(ctxAt(d)));
const byKey = new Map(all.map((a) => [core.wordKey(a.id), a]));

describe("les défis retirés", () => {
  it("chacun existe dans la PWA, et l'app ne le montre plus, à aucune saison", () => {
    const pwa = new Set(DAYS.flatMap((d) => core.pwaCatalog(ctxAt(d))).map((a) => core.wordKey(a.id)));
    core.GONE.forEach((k) => { expect(pwa.has(k), k).toBe(true); expect(byKey.has(k), k).toBe(false); });
  });

  it("déjà gagné, un défi retiré reste, avec ses points", () => {
    const S = core.fresh(), now = DAYS[0], before = core.totals(core.pwaCatalog(ctxAt(now, S)), ctxAt(now, S)).pts;
    const bain = core.pwaCatalog(ctxAt(now)).find((a) => core.wordKey(a.id) === "saison:bain")!;
    S.unlocked["honneur:defis:autostop"] = { at: now - 864e5 };
    S.unlocked[bain.id] = { at: now - 864e5 };
    const ctx = ctxAt(now, S), L = core.catalog(ctx), ids = L.map((a) => a.id);
    expect(ids).toContain("honneur:defis:autostop");
    expect(ids).toContain(bain.id);
    expect(ids).not.toContain("honneur:defis:nuit");
    expect(core.lifetimeTotals(L, ctx).pts - before).toBe(50 + bain.pts);
    // La saison finie, il passe dans les archives, comme les autres
    expect(core.catalog(ctxAt(DAYS[1], S)).find((a) => a.id === bain.id)?.legacy).toBe(true);
  });

  it("rien ne compte sur eux : grands accomplissements, rêves proposés, défi du jour, couronnes", () => {
    all.filter((a) => a.crit).forEach((a) => a.crit!.forEach((id) => expect(core.GONE.has(core.wordKey(id)), a.id).toBe(false)));
    core.DREAMS.forEach((d) => expect(core.GONE.has(d.id)).toBe(false));
    core.ANYWHERE.forEach((id) => expect(byKey.has(id), id).toBe(true));
    // Une couronne demande 5 défis Dehors+ : il en faut plus que ça à chaque saison
    DAYS.forEach((d) => expect(core.catalog(ctxAt(d)).filter((a) => a.plus && !a.id.endsWith(":couronne")).length).toBeGreaterThanOrEqual(7));
  });

  it("« 100 choses à faire dans sa vie » en a toujours cent, toutes dans l'app", () => {
    core.LIST_PACKS.forEach((p) => {
      const ids = core.packIds(p);
      expect(new Set(ids).size, p.k).toBe(p.ids.length);
      ids.forEach((id) => expect(byKey.has(id), p.k + " : " + id).toBe(true));
    });
  });
});

describe("ce que l'app ne doit jamais demander", () => {
  const said = [...byKey.values()].map((a) => ({ id: core.wordKey(a.id), t: a.title + ". " + a.desc }));
  const odd = (bad: RegExp, but?: RegExp) => said.filter((x) => bad.test(x.t) && !(but && but.test(x.t))).map((x) => x.id + " : " + x.t);

  it("monter en voiture, dormir ou parler avec des inconnus", () => {
    expect(odd(/auto-?stop|faire du stop|chez l'habitant|inconnu|(?:quelqu'un|gens) que tu ne connais pas|joue à Dehors/i)).toEqual([]);
  });
  it("boire de l'alcool", () => {
    expect(odd(/alcool|bière|pinte|punch|trinquer|cocktail|whisky|dégustation de vin|boire un verre/i, /sans alcool/)).toEqual([]);
  });
  it("se baigner sans surveillance, dans l'eau froide ou la nuit", () => {
    expect(odd(/te baigner|baignade|nager|à la nage/i, /surveillé|piscine|course officielle|lagon|onsen|bains|Blue Lagoon/i)).toEqual([]);
    expect(odd(/°C|bain de minuit|eau froide|eau glacée/i)).toEqual([]);
  });
  it("aller sur l'eau, ou dans les vagues, sans surveillance ni gilet", () => {
    expect(odd(/surf|kayak|paddle|pagay/i, /surveillé|cours|gilet/i)).toEqual([]);
  });
  it("la haute montagne, le désert, l'air ou les câbles sans personne ni matériel", () => {
    expect(odd(/wingsuit|base.?jump/i)).toEqual([]);
    expect(odd(/4 000 m|Kilimandjaro|désert(?!iq)|GR20|parachute|parapente|élastique|via ferrata|rafting|plongée|escalade/i, /guide|moniteur|club|professionnels|casque|à plusieurs|Finir un marathon/)).toEqual([]);
  });
  it("passer la nuit dehors sans dire où ni avec qui", () => {
    expect(odd(/belle étoile|dormir dehors|nuit dehors|de nuit|loin des villes/i, /à plusieurs|marché de nuit/i)).toEqual([]);
    // La nuit, une position se valide aussi de chez soi
    expect(odd(/minuit|22 h|24 heures/i, /de chez toi|Aller sur le circuit/)).toEqual([]);
  });
  it("ce que l'app propose d'elle-même : ni l'eau, ni la nuit, ni partir en solo", () => {
    const L = core.catalog(ctxAt(DAYS[0])), S = core.fresh(), risky = /baign|kayak|paddle|surf|de nuit|minuit|voyage en solo/i;
    const own = [...core.dailyPool(L, S, DAYS[0]).map((a) => a.id), ...core.ANYWHERE, ...core.DREAMS.map((d) => d.id)];
    expect(own.map((id) => byKey.get(core.wordKey(id))!).filter((a) => risky.test(a.title + " " + a.desc)).map((a) => a.id)).toEqual([]);
  });
});
