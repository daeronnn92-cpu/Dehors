// Deux téléphones ou plus sur le même compte : rien de gagné ne se perd, et pour le reste, le dernier geste gagne partout.
import { beforeAll, describe, expect, it } from "vitest";
import * as core from "../src";
import { clone, rng, type Rng } from "./gen";
import { makeOracle, plain, type Oracle } from "./oracle";

type Merge = (S: core.State, remote: unknown) => void;

/** Le serveur, comme la fonction SQL `save` : il refuse un envoi qui ne part pas de sa dernière version, et rend la sienne. */
class Server {
  state: core.State = core.fresh();
  rev = 0;
  save(state: core.State, rev: number) {
    if (rev !== this.rev) return { ok: false, rev: this.rev, state: clone(this.state) };
    this.state = clone(state);
    return { ok: true, rev: ++this.rev, state: null };
  }
}

/** Un téléphone, comme game.tsx : il relit le compte en s'ouvrant, envoie après un geste, et réunit les deux en cas de conflit. */
class Phone {
  S = core.fresh();
  rev = -1;
  online = true;
  constructor(readonly sv: Server, readonly clock = 0, readonly merge: Merge = core.merge) {}
  open() {
    if (!this.online) return;
    if (this.rev !== this.sv.rev) this.merge(this.S, clone(this.sv.state));
    this.rev = this.sv.rev;
    this.send();
  }
  send() {
    while (this.online) {
      const r = this.sv.save(core.serverState(this.S), this.rev);
      this.rev = r.rev;
      if (r.ok) return;
      this.merge(this.S, r.state);
    }
  }
  line(key: string) { return this.S.list.find((x) => core.listKey(x) === key); }
}

const idea = (S: core.State, t: string) => S.list.find((x) => x.t === t);
/** Ce que le joueur voit de sa liste. */
const seen = (S: core.State) => S.list.map((x) => core.listKey(x) + (x.done ? " ✓" : "")).sort();

/** Deux téléphones déjà réunis, avec deux rêves et une liste qui a un nom. */
function two() {
  const sv = new Server(), a = new Phone(sv), b = new Phone(sv);
  core.listAddText(a.S, "Voir une aurore", 10);
  core.listAddText(a.S, "Sauter en parachute", 11);
  core.listRename(a.S, "Mes rêves", 12);
  a.open(); b.open();
  return { sv, a, b, both: () => { a.open(); b.open(); a.open(); } };
}

describe("ce qu'on change sur un téléphone suit sur l'autre", () => {
  it("un rêve supprimé ne revient pas", () => {
    const { a, b, both } = two();
    core.listDrop(a.S, idea(a.S, "Voir une aurore")!, 100);
    a.send(); both();
    for (const p of [a, b]) expect(seen(p.S)).toEqual(["t|sauter en parachute"]);
  });

  it("supprimé puis réécrit, il revient partout, à cocher", () => {
    const { a, b, both } = two();
    core.listTick(a.S, "Voir une aurore", 50);
    a.send(); b.open();
    core.listDrop(a.S, idea(a.S, "Voir une aurore")!, 100);
    expect(core.listAddText(a.S, "Voir une aurore", 200)).toBe(true);
    a.send(); both();
    for (const p of [a, b]) expect(seen(p.S)).toEqual(["t|sauter en parachute", "t|voir une aurore"]);
  });

  it("« Annuler » gagne, même si l'autre téléphone avait déjà suivi la suppression", () => {
    const { a, b, both } = two();
    const gone = core.listDrop(a.S, idea(a.S, "Voir une aurore")!, 100)!;
    a.send(); b.open();
    expect(b.S.list).toHaveLength(1);
    expect(core.listPutBack(a.S, gone, 105)).toBe(true);
    expect(a.S.list[0]).toEqual({ t: "Voir une aurore", at: 10 }); // à sa place, avec sa date
    expect(core.listPutBack(a.S, gone, 106)).toBe(false);
    a.send(); both();
    for (const p of [a, b]) expect(p.S.list).toHaveLength(2);
    // Et on peut encore la supprimer ensuite
    core.listDrop(b.S, idea(b.S, "Voir une aurore")!, 107);
    b.send(); both();
    for (const p of [a, b]) expect(p.S.list).toHaveLength(1);
  });

  it("un rêve coché ici après avoir été supprimé là-bas reste : il est réalisé", () => {
    const { a, b, both } = two();
    b.online = false;
    core.listDrop(a.S, idea(a.S, "Voir une aurore")!, 100);
    a.send();
    core.listTick(b.S, "Voir une aurore", 120);
    b.online = true; both();
    for (const p of [a, b]) expect(seen(p.S)).toEqual(["t|sauter en parachute", "t|voir une aurore ✓"]);
  });

  it("un rêve réécrit hors ligne n'est pas emporté par une suppression plus ancienne", () => {
    const { a, b, both } = two();
    core.listAddText(a.S, "Écrire un livre", 100);
    b.online = false; // B n'a pas encore ce rêve
    a.send(); a.online = false;
    core.listDrop(a.S, idea(a.S, "Écrire un livre")!, 200);
    core.listAddText(b.S, "Écrire un livre", 300);
    b.online = true; b.open(); // B le réunit d'abord avec l'ancien, de 100
    a.online = true; both();
    for (const p of [a, b]) expect(idea(p.S, "Écrire un livre")).toEqual({ t: "Écrire un livre", at: 100, up: 300 });
  });

  it("un rêve réécrit après sa suppression n'hérite pas de l'ancienne coche", () => {
    const { a, b, both } = two();
    core.listAddText(a.S, "Écrire un livre", 100);
    core.listTick(a.S, "Écrire un livre", 150);
    b.online = false;
    a.send(); a.online = false;
    core.listDrop(a.S, idea(a.S, "Écrire un livre")!, 200);
    core.listAddText(b.S, "Écrire un livre", 300);
    b.online = true; b.open();
    a.online = true; both();
    for (const p of [a, b]) expect(idea(p.S, "Écrire un livre")!.done).toBeFalsy();
  });

  it("un rêve décoché reste décoché, et peut être recoché", () => {
    const { a, b, both } = two();
    expect(core.listTick(a.S, "Voir une aurore", 50)).toBe(true);
    a.send(); both();
    expect(core.listTick(a.S, "Voir une aurore", 60)).toBe(false);
    a.send(); both();
    for (const p of [a, b]) expect(idea(p.S, "Voir une aurore")!.done).toBeFalsy();
    core.listTick(b.S, "Voir une aurore", 70);
    b.send(); both();
    for (const p of [a, b]) expect(idea(p.S, "Voir une aurore")!.done).toBe(70);
  });

  it("le nom de la liste suit, même effacé", () => {
    const { a, b, both } = two();
    core.listRename(b.S, "Avant mes 30 ans", 100);
    b.send(); both();
    for (const p of [a, b]) expect(core.dreamsTitle(p.S)).toBe("Avant mes 30 ans");
    core.listRename(a.S, "", 200);
    a.send(); both();
    for (const p of [a, b]) expect(core.dreamsTitle(p.S)).toBe("Ma liste de rêves");
  });

  it("un incontournable retiré de la liste s'oublie partout, sauf s'il est débloqué", () => {
    const { a, b, both } = two();
    const spot = (qid: string): core.Spot => ({ qid, name: qid, lat: 43.3, lng: 5.4, cat: "culture", tier: 1, r: 100, kind: "musée", city: "Marseille", fr: "", en: "", img: "", descr: "", com: "" });
    for (const q of ["Q1", "Q2"]) core.listAdd(a.S, { id: "spot:" + q, spot: spot(q) } as core.Achievement, 20);
    a.send(); both();
    b.S.unlocked["spot:Q2"] = { at: 30 };
    b.send(); both();
    for (const id of ["spot:Q1", "spot:Q2"]) core.listDrop(a.S, { id, at: 0 }, 100);
    a.send(); both();
    for (const p of [a, b]) { expect(p.S.list).toHaveLength(2); expect(Object.keys(p.S.spots)).toEqual(["Q2"]); }
  });

  it("une horloge en retard n'annule pas le dernier geste", () => {
    const { a, b, both } = two();
    core.listDrop(a.S, idea(a.S, "Voir une aurore")!, 300000);
    a.send(); b.open();
    core.listAddText(b.S, "Voir une aurore", 5000); // l'horloge de B a cinq minutes de retard
    b.send(); both();
    core.listTick(a.S, "Voir une aurore", 310000);
    a.send(); b.open();
    core.listTick(b.S, "Voir une aurore", 6000);
    core.listRename(b.S, "À deux", 5);
    b.send(); both();
    for (const p of [a, b]) { expect(seen(p.S)).toEqual(["t|sauter en parachute", "t|voir une aurore"]); expect(p.S.listName).toBe("À deux"); }
  });

  it("les traces restent peu nombreuses, et une trace abîmée ne casse rien", () => {
    const S = core.fresh();
    for (let i = 0; i < core.GONE_MAX + 50; i++) { core.listAddText(S, "Rêve " + i, 1000 + i); core.listDrop(S, { t: "Rêve " + i, at: 0 }, 5000 + i); }
    expect(Object.keys(S.gone!)).toHaveLength(core.GONE_MAX);
    expect(S.gone!["t|rêve 349"]).toBe(5349);
    expect(S.gone!["t|rêve 0"]).toBeUndefined();
    expect(core.listDrop(S, { t: "Inconnu", at: 0 }, 1)).toBeNull();
    for (const gone of ["x", 3, [1, 2], { "t|a": "hier", autre: 5, "t|b": null }, null]) {
      const T = core.fresh();
      core.listAddText(T, "a", 1);
      core.merge(T, { gone, nameAt: "hier", listName: "Mes rêves", list: [{ t: "b", at: 2 }] });
      expect(seen(T)).toEqual(["t|a", "t|b"]);
      expect(T.listName).toBe("Mes rêves");
    }
  });
});

/* ---------- Des semaines de jeu au hasard ---------- */

const IDEAS = ["Voir une aurore", "Sauter en parachute", "Apprendre le piano", "Dormir à la belle étoile", "Écrire un livre", "Nager avec des dauphins"];
const LINES = ["ville:Rome", "site:mucem", "honneur:sport:marathon", "spot:Q11", "spot:Q12"];
const WON = ["ville:Paris", "ville:Rome", "pays:France", "site:mucem", "honneur:food:croissant", "tel:aube", "spot:Q11", "spot:Q12", "spot:Q13"];
const spotOf = (id: string): core.Spot | undefined => (id.startsWith("spot:")
  ? { qid: id.slice(5), name: id, lat: 43.3, lng: 5.4, cat: "nature", tier: 2, r: 120, kind: "parc", city: "Marseille", fr: "", en: "", img: "", descr: "", com: "" } : undefined);

/** Ce que doit donner la partie : les mêmes gestes, dans l'ordre, comme sur un seul téléphone. */
class Truth {
  won: Record<string, number> = {}; days = new Set<string>(); hrs = 0; name = ""; color = "";
  /** Les lignes de la liste, et si elles sont cochées. null : « Annuler » sur une ligne que l'autre téléphone avait changée entre-temps,
   *  ou déjà supprimée puis réécrite avant ; elle doit être là, mais cochée ou non, les deux se défendent. */
  lines = new Map<string, boolean | null>();
  dropped = new Set<string>();
  add(k: string) { if (!this.lines.has(k)) this.lines.set(k, false); }
  /** La liste d'un téléphone est la bonne. */
  check(S: core.State, what: string) {
    const got = new Map(S.list.map((x) => [core.listKey(x)!, !!x.done]));
    expect([...got.keys()].sort(), what).toEqual([...this.lines.keys()].sort());
    this.lines.forEach((done, k) => { if (done !== null) expect(got.get(k), what + ", " + k).toBe(done); });
  }
}

/** Un geste au hasard sur un téléphone, noté dans la vérité. site : le site web, qui ne laisse pas de trace de ses suppressions. */
function play(g: Rng, p: Phone, T: Truth, t: number, others: Phone[], site = false) {
  const S = p.S, now = t + p.clock, r = g.int(site ? 5 : 11);
  if (r <= 1) {
    const id = g.pick(WON);
    if (!S.unlocked[id]) { S.unlocked[id] = { at: now }; const s = spotOf(id); if (s) core.rememberSpot(S, s); T.won[id] = Math.min(T.won[id] ?? Infinity, now); }
  } else if (r === 2) {
    const d = "2026-12-" + String(1 + g.int(28)).padStart(2, "0"), h = 1 << g.int(24);
    if (!S.days.includes(d)) S.days.push(d);
    S.hrs |= h; T.days.add(d); T.hrs |= h;
  } else if (r === 3) {
    const x = g.pick(IDEAS), id = g.pick(LINES), k = g.chance(0.5) ? "t|" + x.toLowerCase() : "a|" + id;
    // Le site ne sait pas dire qu'une ligne supprimée ailleurs a été notée de nouveau : on ne le lui demande pas
    if (site && T.dropped.has(k)) return;
    if (k[0] === "t" ? core.listAddText(S, x, now) : core.listAdd(S, { id, spot: spotOf(id) } as core.Achievement, now)) T.add(k);
  } else if (r <= 5) {
    const mine = S.list.filter((x) => x.t && !(site && x.done));
    if (!mine.length) return;
    const x = g.pick(mine);
    if (site) x.done = now; else core.listTick(S, x.t!, now); // le site coche comme avant
    T.lines.set(core.listKey(x)!, !!x.done);
  } else if (r <= 7) {
    if (!S.list.length) return;
    const x = g.pick(S.list), k = core.listKey(x)!, was = T.lines.get(k), again = T.dropped.has(k), gone = core.listDrop(S, x, now)!;
    T.dropped.add(k);
    if (g.chance(0.7)) { T.lines.delete(k); return; }
    // « Annuler », quelques secondes plus tard ; l'autre téléphone a pu suivre entre-temps
    if (g.chance(0.5)) { p.send(); g.pick(others).open(); }
    core.listPutBack(S, gone, now + 400);
    T.lines.set(k, was === !!x.done && !again ? was : null);
  } else if (r === 8) { const n = g.pick(["", "Mes rêves", "Avant mes 30 ans", "À deux"]); core.listRename(S, n, now); T.name = n; }
  else if (r === 9) { core.setLook(S, { color: "#" + String(100000 + g.int(899999)) }, now); T.color = S.profile.color; }
  else { const id = "honneur:defis:essai" + g.int(40); if (!S.unlocked[id]) { S.unlocked[id] = { at: now }; T.won[id] = Math.min(T.won[id] ?? Infinity, now); } }
}

/** Fait jouer des téléphones pendant longtemps, avec des coupures de réseau, puis les rouvre tous. */
function weeks(g: Rng, phones: Phone[], site?: Phone) {
  const T = new Truth(), all = site ? [...phones, site] : phones;
  let t = 1e6;
  for (let i = 0; i < 90; i++) {
    t += 1000 + g.int(9000);
    const p = g.pick(all);
    if (g.chance(0.15)) { p.online = !p.online; continue; }
    if (g.chance(0.2)) { p.open(); continue; }
    play(g, p, T, t, all.filter((x) => x !== p), p === site);
    if (g.chance(0.8)) p.send();
  }
  all.forEach((p) => (p.online = true));
  for (let k = 0; k < 3; k++) all.forEach((p) => p.open());
  return T;
}

describe("des semaines de jeu au hasard, avec des coupures de réseau", () => {
  it("400 parties à deux, trois ou quatre téléphones : chacun a tout, comme si on avait joué sur un seul", () => {
    const g = rng(21);
    let dropped = 0;
    for (let i = 0; i < 400; i++) {
      const sv = new Server(), phones = Array.from({ length: 2 + g.int(3) }, () => new Phone(sv)), T = weeks(g, phones);
      for (const { S } of phones) {
        expect(Object.fromEntries(Object.entries(S.unlocked).map(([k, v]) => [k, v.at])), "hauts faits " + i).toEqual(T.won);
        expect(new Set(S.days), "jours " + i).toEqual(T.days);
        expect(S.hrs, "heures " + i).toBe(T.hrs);
        T.check(S, "liste " + i);
        expect(seen(S), "même liste " + i).toEqual(seen(phones[0].S));
        expect(S.listName, "nom de la liste " + i).toBe(T.name);
        if (T.color) expect(S.profile.color, "profil " + i).toBe(T.color);
        // Un lieu n'est gardé que s'il est dans la liste ou débloqué, et il l'est toujours alors
        expect(Object.keys(S.spots).sort(), "lieux gardés " + i).toEqual(["Q11", "Q12", "Q13"].filter((q) => S.unlocked["spot:" + q] || S.list.some((x) => x.id === "spot:" + q)));
      }
      dropped += Object.values(phones[0].S.gone || {}).filter((x) => x > 0).length;
    }
    expect(dropped).toBeGreaterThan(400);
  });

  it("200 parties avec des horloges déréglées : les téléphones finissent d'accord, et rien de gagné ne manque", () => {
    const g = rng(22);
    for (let i = 0; i < 200; i++) {
      const sv = new Server(), phones = Array.from({ length: 3 }, () => new Phone(sv, g.int(240000) - 120000)), T = weeks(g, phones);
      for (const { S } of phones) {
        expect(Object.keys(S.unlocked).sort()).toEqual(Object.keys(T.won).sort());
        expect(new Set(S.days)).toEqual(T.days);
        expect(seen(S), "liste " + i).toEqual(seen(phones[0].S));
        expect(S.listName).toBe(phones[0].S.listName);
        expect(S.profile).toEqual(phones[0].S.profile);
      }
    }
  });
});

describe("avec le site web sur le même compte (sa fusion d'origine)", () => {
  let o: Oracle;
  beforeAll(() => { o = makeOracle(); });

  it("150 parties : le site n'enlève rien de gagné, et les téléphones se remettent d'accord quand on ne s'en sert plus", () => {
    const g = rng(23);
    const web: Merge = (S, remote) => { o.set({ S: clone(S), __remote: clone(remote) }); Object.assign(S, plain(o.run(`merge(__remote), S`))); };
    for (let i = 0; i < 150; i++) {
      const sv = new Server(), phones = [new Phone(sv), new Phone(sv)], site = new Phone(sv, 0, web), T = weeks(g, phones, site);
      for (const { S } of [...phones, site]) {
        expect(Object.keys(S.unlocked).sort(), "hauts faits " + i).toEqual(Object.keys(T.won).sort());
        expect(new Set(S.days), "jours " + i).toEqual(T.days);
      }
      // Le site renvoie la progression sans les traces de l'app : tant qu'il s'intercale, un téléphone peut ignorer un geste de l'autre
      expect(seen(site.S).length).toBeGreaterThanOrEqual(T.lines.size);
      for (let k = 0; k < 2; k++) phones.forEach((p) => p.open());
      for (const { S } of phones) { T.check(S, "liste " + i); expect(S.listName, "nom de la liste " + i).toBe(T.name); }
    }
  });
});
