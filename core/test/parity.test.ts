// Parité avec la PWA : pour des centaines de joueurs tirés au hasard, le portage TypeScript
// doit donner exactement les mêmes hauts faits, points, statistiques et déblocages que index.html.
import { beforeAll, describe, expect, it } from "vitest";
import * as core from "../src";
import { makeOracle, plain, type Oracle } from "./oracle";
import { clone, ctxOf, randomCoords, randomNow, randomScenario, randomSpot, rng, type Scenario } from "./gen";
// @ts-expect-error module JavaScript sans types
import { pwaScript } from "../scripts/pwa.mjs";

let o: Oracle;
beforeAll(() => { o = makeOracle(); });

/** Place le joueur dans la PWA. */
function load(sc: Scenario) {
  o.set({
    S: clone(sc.state), venues: clone(sc.venues), PLUS_ON: sc.plusOn, AUTH_ON: sc.authOn, acctEmail: sc.email,
    acctOk: sc.plus.ok, acctPlan: sc.plus.plan, acctPlus: sc.plus.plus, acctUntil: sc.plus.until, acctPasses: clone(sc.plus.passes),
    __now: sc.now, toastQ: [], lastUnlock: null, locating: false,
  });
}
function tsCtx(sc: Scenario) {
  const s = clone(sc);
  return core.seasonPlusOK(s.plus, s.now, s.plusOn) ? ctxOf(s, true) : ctxOf(s, false);
}
const SER = `(L, F) => L.map(a => Object.assign({}, a, { test: a.test ? a.test(F) : "none", prog: a.prog ? a.prog(F) : "none" }))`;
function tsSer(L: core.Achievement[], F: core.Facts) {
  return plain(L.map((a) => ({ ...a, test: a.test ? a.test(F) : "none", prog: a.prog ? a.prog(F) : "none" })));
}
const events = (q: any[]) => q.map((x) => (x._earned ? "earned:" + x.a.id : x._rank ? "rank" : "unlock:" + x.id));
const tsEvents = (ev: core.GameEvent[]) => ev.map((e) => e.type + ":" + e.a.id);

describe("données", () => {
  it("les données générées sont celles de la PWA, spécialités locales comprises", () => {
    for (const k of ["CITIES", "PWA_SITES", "HONOR", "CITY_HONOR", "METAS", "LONG", "PHONE", "LIST_PACKS", "TITLES", "RANKS", "TIER_PTS"]) {
      expect((core as any)[k], k).toEqual(plain(o.run(k)));
    }
    expect([...core.COAST]).toEqual(plain([...o.run<Set<string>>("COAST")]));
    expect(core.CITIES).toHaveLength(287);
    expect(core.SITES).toHaveLength(89);
    expect(core.LOCAL).toHaveLength(52);
    expect(core.PHONE).toHaveLength(22);
  });
});

describe("catalogue, statistiques et points", () => {
  it("le site montre les mêmes défis et les mêmes textes que l'app", () => {
    const g = rng(29);
    for (let i = 0; i < 60; i++) {
      const sc = randomScenario(g);
      load(sc);
      const row = (x: any[]) => (/^(liste|site|lieu):/.test(x[0]) ? [x[0], x[3]] : x);
      const site = plain(o.run(`catalog().map((a) => [a.id, a.title, a.desc, a.pts])`)) as any[];
      expect(site.map(row), "site " + i).toEqual(core.catalog(tsCtx(sc)).map((a) => row([a.id, a.title, a.desc, a.pts])));
    }
  });

  it("300 joueurs : mêmes hauts faits, mêmes statistiques, mêmes points, même rang", () => {
    const g = rng(1);
    for (let i = 0; i < 300; i++) {
      const sc = randomScenario(g);
      load(sc);
      const ctx = tsCtx(sc);
      const want = plain(o.run(`(() => { const L = catalogBrut(), F = facts(L); return { L: (${SER})(L, F), F, T: totals(L), R: rankInfo(totals(L).pts), sp: seasonPlusOK(), titles: allTitles() }; })()`)) as any;
      const L = core.pwaCatalog(ctx), F = core.facts(L, ctx), T = core.totals(L, ctx);
      expect(ctx.seasonPlusOK, "Dehors+ " + i).toBe(want.sp);
      expect(plain(F), "facts " + i).toEqual(want.F);
      expect(tsSer(L, F), "catalog " + i).toEqual(want.L);
      expect(T, "totals " + i).toEqual(want.T);
      expect(core.rankInfo(T.pts)).toEqual(want.R);
      expect(core.allTitles(ctx.state, sc.plus, sc.now, sc.plusOn)).toEqual(want.titles);
    }
  });

  it("300 joueurs : les mêmes « Presque débloqués », dans le même ordre", () => {
    // La règle est lue telle quelle dans l'accueil de la PWA.
    const rule = (pwaScript() as string).match(/const near=(L\.filter\(.+?\.slice\(0,6\));/)?.[1];
    expect(rule, "règle « Presque débloqués » introuvable dans index.html").toBeTruthy();
    const g = rng(12);
    let some = 0;
    for (let i = 0; i < 300; i++) {
      const sc = randomScenario(g);
      load(sc);
      const want = plain(o.run(`(() => { const L = catalog(), F = facts(L); return (${rule}).map(x => [x.a.id, x.c, x.m]); })()`));
      const ctx = tsCtx(sc), L = core.catalog(ctx), F = core.facts(L, ctx);
      const got = core.almostDone(L, ctx.state, F).map((x) => [x.a.id, x.c, x.m]);
      expect(got, "presque " + i).toEqual(want);
      if (got.length) some++;
    }
    expect(some).toBeGreaterThan(100);
  });

  it("300 joueurs : la cascade débloque les mêmes choses, dans le même ordre", () => {
    const g = rng(2);
    for (let i = 0; i < 300; i++) {
      const sc = randomScenario(g);
      load(sc);
      const want = plain(o.run(`(() => { cascade(); return { S, q: toastQ }; })()`)) as any;
      const ctx = tsCtx(sc);
      const ev = core.cascade(ctx);
      expect(plain(ctx.state), "état " + i).toEqual(want.S);
      expect(tsEvents(ev), "événements " + i).toEqual(events(want.q));
    }
  });
});

describe("classement des hauts faits prouvés et limite sur l'honneur", () => {
  it("300 joueurs : mêmes points au classement et mêmes validations sur l'honneur du jour", () => {
    const g = rng(13);
    let counted = 0, today = 0;
    for (let i = 0; i < 300; i++) {
      const sc = randomScenario(g);
      const yt = g.pick([0, 0, 150, 20000, 1500000, 20000000]);
      // Quelques hauts faits sur l'honneur validés aujourd'hui, dont parfois des paliers YouTube
      const honor = core.catalog(tsCtx(sc)).filter((a) => a.honor);
      for (let k = 0, n = g.pick([0, 1, 2, 3, 5]); k < n; k++) sc.state.unlocked[g.pick(honor).id] = { at: sc.now - g.int(3600e3) };
      if (g.chance(0.3)) ["ytor", "yt1k", "ytdiamant", "ytmonet"].forEach((k) => (sc.state.unlocked["honneur:createurs:" + k] = { at: sc.now - g.int(3600e3) }));
      load(sc);
      o.set({ acctYt: yt });
      const want = plain(o.run(`(() => { const L = catalog(); return { b: boardPts(L), h: honorToday(L), t: totals(L).pts }; })()`)) as any;
      const ctx = tsCtx(sc), L = core.catalog(ctx);
      const got = { b: core.boardPoints(L, ctx.state, yt), h: core.honorToday(L, ctx.state, sc.now, yt), t: core.totals(L, ctx).pts };
      expect(got, "classement " + i).toEqual(want);
      expect(got.b).toBeLessThanOrEqual(got.t);
      if (got.b < got.t) counted++;
      if (got.h) today++;
    }
    expect(counted).toBeGreaterThan(100);
    expect(today).toBeGreaterThan(100);
  });
});

describe("« Je suis là »", () => {
  it("400 positions : mêmes déblocages (villes, lieux, incontournables, téléphone, secrets)", async () => {
    const g = rng(3);
    for (let i = 0; i < 400; i++) {
      const sc = randomScenario(g);
      const c = randomCoords(g);
      const near = g.chance(0.5) ? [randomSpot(g, c.latitude, c.longitude), randomSpot(g, c.latitude + 0.01, c.longitude)] : [];
      const online = g.chance(0.85);
      load(sc);
      o.set({ __coords: clone(c), __near: clone(near), navigator: { onLine: online } });
      await o.run(`checkin(false)`);
      const want = plain(o.run(`({ S, q: toastQ })`)) as any;
      const ctx = tsCtx(sc);
      const res = core.checkin(ctx, c, { nearSpots: clone(near), online });
      expect(plain(ctx.state), "état " + i).toEqual(want.S);
      expect(tsEvents(res.events), "événements " + i).toEqual(events(want.q));
    }
  });

  it("soleil et lune : mêmes valeurs que SunCalc dans la PWA", () => {
    const g = rng(4);
    for (let i = 0; i < 500; i++) {
      const t = randomNow(g), lat = -80 + g.r() * 160, lng = -180 + g.r() * 360;
      expect(core.sunMoon(t, lat, lng)).toEqual(plain(o.run(`sunMoon(${t}, ${lat}, ${lng})`)));
    }
  });
});

describe("fusion entre appareils et Ma liste", () => {
  it("200 paires d'appareils : la fusion donne le même résultat", () => {
    const g = rng(5);
    for (let i = 0; i < 200; i++) {
      const a = randomScenario(g), b = randomScenario(g);
      load(a);
      const remote = g.chance(0.5) ? JSON.stringify(b.state) : clone(b.state);
      o.set({ __remote: remote });
      const want = plain(o.run(`merge(__remote), S`));
      const S = clone(a.state);
      core.merge(S, clone(remote));
      S.list.forEach((x) => delete x.up); // une trace propre à l'app : la PWA ne la connaît pas (phones.test.ts)
      expect(plain(S), "fusion " + i).toEqual(want);
    }
  });

  it("une sauvegarde abîmée ne casse rien", () => {
    for (const bad of ["{pas du json", "null", "[]", JSON.stringify({ list: "x", spots: [], hrs: "3", profile: null })]) {
      const S = core.fresh();
      core.merge(S, bad);
      o.set({ S: core.fresh(), __remote: bad });
      expect(plain(S)).toEqual(plain(o.run(`merge(__remote), S`)));
    }
    expect(core.loadState("{pas du json")).toEqual(core.fresh());
    expect(core.loadState(JSON.stringify({ list: "x", spots: [], hrs: "3" }))).toMatchObject({ list: [], spots: {}, hrs: 0 });
  });

  it("ajouter, retirer et compter dans Ma liste", () => {
    const g = rng(6);
    for (let i = 0; i < 100; i++) {
      const sc = randomScenario(g);
      load(sc);
      const ctx = tsCtx(sc), L = core.catalog(ctx), byId = core.byIdOf(L);
      const a = g.pick(L), txt = g.pick(["  Voir   une aurore ", "", "Idée 3", "x".repeat(120)]);
      o.set({ __id: a.id, __txt: txt });
      const want = plain(o.run(`(() => { const L = catalog(), b = {}; L.forEach(x => b[x.id] = x); const a = b[__id];
        const r = [listAdd(a), listAdd(a), listAddText(__txt), listAddText(__txt)]; const st = listStats(b); listRemove(__id);
        return { r, st, S, title: listTitle() }; })()`)) as any;
      const S = ctx.state;
      const r = [core.listAdd(S, a, sc.now), core.listAdd(S, a, sc.now), core.listAddText(S, txt, sc.now), core.listAddText(S, txt, sc.now)];
      const st = core.listStats(S, byId);
      core.listRemove(S, a.id);
      expect({ r, st, S: plain(S), title: core.listTitle(S) }, "liste " + i).toEqual(want);
    }
  });
});

describe("univers des villes et outils", () => {
  it("univers de chaque ville et de chaque pays", () => {
    const g = rng(7);
    const sc = randomScenario(g);
    load(sc);
    const ctx = tsCtx(sc), L = core.catalog(ctx), byId = core.byIdOf(L);
    for (const c of core.CITIES) {
      o.set({ __c: c });
      const want = plain(o.run(`(() => { const L = catalog(), b = {}; L.forEach(x => b[x.id] = x); return universe("city", __c, L, b).map(a => a.id); })()`));
      expect(core.universe("city", c, L, byId, ctx).map((a) => a.id), c[0]).toEqual(want);
    }
    for (const n of core.COUNTRIES) {
      o.set({ __n: n });
      const want = plain(o.run(`(() => { const L = catalog(), b = {}; L.forEach(x => b[x.id] = x); return universe("country", __n, L, b).map(a => a.id); })()`));
      expect(core.universe("country", n, L, byId, ctx).map((a) => a.id), n).toEqual(want);
    }
    for (const a of L) {
      o.set({ __id: a.id });
      const wp = plain(o.run(`(() => { const a = catalog().find(x => x.id === __id); const p = placeOf(a); return p && { p, g: gmapsUrl(p) }; })()`)) as any;
      const pl = core.placeOf(a, ctx.venues);
      if (pl) delete pl.go; // propre à l'app : où mène « Itinéraire »
      expect(pl && plain({ p: pl, g: core.gmapsUrl(pl) }), "fiche " + a.id).toEqual(wp);
      expect(core.universeFor(a, ctx.venues), a.id).toEqual(plain(o.run(`(() => { const a = catalog().find(x => x.id === __id); return universeFor(a); })()`)));
    }
  });

  it("à découvrir autour de toi", () => {
    const g = rng(8);
    for (let i = 0; i < 60; i++) {
      const sc = randomScenario(g);
      if (!sc.state.checkins.length) continue;
      const last = sc.state.checkins[sc.state.checkins.length - 1];
      const spots = [randomSpot(g, last.lat, last.lng), randomSpot(g, last.lat, last.lng)];
      load(sc);
      o.set({ __cached: clone(spots) });
      const want = plain(o.run(`(() => { const L = catalog(), b = {}; L.forEach(x => b[x.id] = x); return nearby(b, 5); })()`)) as any[];
      const ctx = tsCtx(sc), byId = core.byIdOf(core.catalog(ctx));
      const got = core.nearby(ctx.state, byId, 5, spots.map((s) => ({ a: core.spotAch(s), lat: s.lat, lng: s.lng })));
      expect(plain(got)!.map((x: any) => [x.a.id, x.d]), "autour " + i).toEqual(want.map((x) => [x.a.id, x.d]));
    }
  });

  it("saisons, nombres, distances, textes", () => {
    const g = rng(9);
    for (let i = 0; i < 2000; i++) {
      const t = randomNow(g);
      expect(core.seasonInfo(t)).toEqual(plain(o.run(`seasonInfo(${t})`)));
      expect(core.dayKey(t)).toBe(o.run(`dayKey(${t})`));
      const n = g.pick([0, 7, 999, 1000, 12345, 1e6, -2500, 3.5]);
      expect(core.fmt(n), "fmt " + n).toBe(o.run(`fmt(${n})`));
      const d = g.r() * g.pick([0.5, 5, 50, 5000]);
      expect(core.fmtDist(d)).toBe(o.run(`fmtDist(${d})`));
    }
    for (const k of ["hiver-2026", "printemps-2027", "ete-2025", "automne-2024"]) expect(core.seasonFromKey(k)).toEqual(plain(o.run(`seasonFromKey("${k}")`)));
    for (const s of ["Saint-Étienne", "L’Île d'Yeu", "  Aix   en Provence "]) {
      expect(core.normTxt(s)).toBe(o.run(`normTxt(${JSON.stringify(s)})`));
      expect(core.slug(s)).toBe(o.run(`slug(${JSON.stringify(s)})`));
    }
  });

  it("lecture des incontournables venus du serveur, même abîmés", () => {
    const g = rng(10);
    const rows: unknown[] = [null, [], ["Q1"], ["Q12", "Nom", "43.3", "5.4"], ["X1", "Nom", 1, 2], ["Q5", 42, 1, 2, "sport", 9, 99999, "stade", "Lyon", "", "", "bad img\"<"]];
    for (let i = 0; i < 200; i++) rows.push(core.spotRow(randomSpot(g, 43, 5)).concat(["descr", "Commons"]));
    for (const r of rows) {
      o.set({ __r: r });
      const want = plain(o.run(`(() => { const s = spotFrom(__r); return s && { s, row: spotRow(s), desc: spotDesc(s), ach: spotAch(s), icon: spotIcon(s) }; })()`));
      const s = core.spotFrom(r);
      expect(plain(s && { s, row: core.spotRow(s), desc: core.spotDesc(s), ach: core.spotAch(s), icon: core.spotIcon(s) })).toEqual(want);
    }
  });
});

describe("apparence, profil public et compte", () => {
  it("300 joueurs : mêmes icônes, couleurs, profil public et état envoyé au serveur", () => {
    const g = rng(11);
    for (let i = 0; i < 300; i++) {
      const sc = randomScenario(g);
      load(sc);
      const ctx = tsCtx(sc), L = core.pwaCatalog(ctx), byId = core.byIdOf(L), T = core.totals(L, ctx);
      ctx.state.profile.showcase = L.filter((a) => ctx.state.unlocked[a.id]).slice(0, 8).map((a) => a.id);
      o.set({ __sc: clone(ctx.state.profile.showcase) });
      const want = plain(o.run(`(() => { S.profile.showcase = __sc; const L = catalogBrut(), b = {}; L.forEach(x => b[x.id] = x);
        return { look: L.map(a => [a.id, iconKey(a), colOf(a)]), pp: myPublicProfile(L, totals(L), b), st: serverState() }; })()`)) as any;
      expect(L.map((a) => [a.id, core.iconKey(a), core.colOf(a)]), "icônes " + i).toEqual(want.look);
      expect(core.publicProfile(ctx.state, T, byId, sc.plus, sc.now, sc.plusOn), "profil " + i).toEqual(want.pp);
      expect(plain(core.serverState(ctx.state)), "état serveur " + i).toEqual(want.st);
    }
  });

  it("codes de récupération et pseudos", () => {
    for (const x of ["abcd-efgh-jkmn-pqrs", "O0IL uU", "", "ÉTÉ-2026", "1234 5678 9ABC DEFG"]) {
      expect(core.normKey(x)).toBe(o.run(`normKey(${JSON.stringify(x)})`));
      expect(core.fmtKey(core.normKey(x))).toBe(o.run(`fmtKey(normKey(${JSON.stringify(x)}))`));
      expect(core.hashStr(x)).toBe(o.run(`hashStr(${JSON.stringify(x)})`));
    }
    for (const [v, c] of [["Daeronnn", undefined], ["x", undefined], ["Jo🎮", undefined], ["Marie-Ève", "taken"], ["ok", "net"], ["ok", "autre"]] as const) {
      expect(core.pseudoError(v, c), v).toBe(o.run(`pseudoError(${JSON.stringify(v)}, ${JSON.stringify(c ?? null) === "null" ? "undefined" : JSON.stringify(c)})`));
    }
    expect(core.newKey(new Uint8Array(16).fill(255))).toBe("ZZZZZZZZZZZZZZZZ");
    expect(core.isKey(core.newKey(new Uint8Array([...Array(16).keys()].map((n) => n * 17))))).toBe(true);
  });
});
