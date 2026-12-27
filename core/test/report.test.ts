// « Signaler un problème » : ce qui part doit passer chez le serveur (13_signalements.sql), et rien ne se perd sans réseau.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as core from "../src";

const sql = readFileSync(new URL("../../supabase/13_signalements.sql", import.meta.url), "utf8");
/** Les mêmes vérifications que `report_send`. */
const server = (id: string, why: string, note: string) => /^(ville|site|spot|lieu):.{1,110}$/.test(id) && /^[a-z]{2,20}$/.test(why) && [...note].length <= 300;

describe("ce qu'on peut signaler", () => {
  it("tous les lieux du jeu passent chez le serveur, et rien d'autre", () => {
    const S = core.fresh();
    const L = core.catalog({ state: S, now: 0, venues: [{ code: "abc", name: "Café", city: "Paris", cat: "food", lat: 48, lng: 2 }], plusOn: true, authOn: true, seasonPlusOK: false, secured: false } as never);
    const byKind: Record<string, number> = {};
    L.forEach((a) => {
      const place = /^(ville|site|lieu):/.test(a.id);
      expect(core.canReport(a.id), a.id).toBe(place);
      if (place) { expect(server(a.id, "rien", ""), a.id).toBe(true); byKind[a.id.split(":")[0]] = (byKind[a.id.split(":")[0]] || 0) + 1; }
    });
    expect(byKind).toEqual({ ville: 287, site: 89, lieu: 1 });
    expect(core.canReport("spot:Q243")).toBe(true);
    ["", "spot:", "pays:France", "honneur:sport:5km", "ville:" + "x".repeat(111)].forEach((id) => expect(core.canReport(id), id).toBe(false));
  });
  it("la règle des identifiants est bien celle de la base", () => {
    expect(sql).toContain("'^(ville|site|spot|lieu):.{1,110}$'");
    expect(sql).toContain("char_length(note) <= " + core.REPORT_NOTE);
  });
  it("trois à six raisons, et une ville n'est ni fermée ni dangereuse", () => {
    expect(core.reportWhys("site:louvre").map((w) => w.k)).toEqual(["rien", "place", "ferme", "danger", "contenu", "autre"]);
    expect(core.reportWhys("ville:Marseille").map((w) => w.k)).toEqual(["rien", "contenu", "autre"]);
    core.REPORT_WHY.forEach((w) => { expect(server("site:louvre", w.k, ""), w.k).toBe(true); expect(core.whyOf(w.k)).toBe(w); });
    expect(core.whyOf("inconnue").k).toBe("autre");
  });
});

describe("le détail", () => {
  it("tient sur une ligne, dans la limite, sans emoji coupé", () => {
    expect(core.reportNote("  Fermé\n depuis   mars ")).toBe("Fermé depuis mars");
    const long = core.reportNote("a" + "🌊".repeat(400));
    expect(long.length).toBeLessThanOrEqual(300);
    expect(core.cleanText(long)).toBe(long);
    expect(server("site:louvre", "autre", long)).toBe(true);
  });
  it("« Autre chose » demande quelques mots, le reste non", () => {
    expect(core.reportReady(null, "bla bla")).toBe(false);
    expect(core.reportReady("ferme", "")).toBe(true);
    expect(core.reportReady("autre", "  ")).toBe(false);
    expect(core.reportReady("autre", "ok")).toBe(false);
    expect(core.reportReady("autre", "Le nom est faux")).toBe(true);
  });
});

describe("ceux qui attendent sur le téléphone", () => {
  const r = (id: string, at: number, why = "rien"): core.Report => ({ id, why, note: "", at });
  it("un seul par lieu : le dernier remplace le précédent", () => {
    const q = core.addReport(core.addReport([r("site:a", 1), r("site:b", 2)], { ...r("site:a", 3, "ferme"), sent: true }), r("site:c", 4));
    expect(q.map((x) => x.id + x.at + x.why)).toEqual(["site:b2rien", "site:a3ferme", "site:c4rien"]);
  });
  it("100 au plus, les plus récents", () => {
    let q: core.Report[] = [];
    for (let i = 0; i < 130; i++) q = core.addReport(q, r("site:x" + i, i));
    expect(q.length).toBe(100);
    expect(q[0].id).toBe("site:x30");
  });
  it("ce qui est illisible est ignoré, sans erreur", () => {
    expect(core.readReports(null)).toEqual([]);
    expect(core.readReports("pas du json")).toEqual([]);
    expect(core.readReports('{"a":1}')).toEqual([]);
    expect(core.readReports(JSON.stringify([null, { id: "pays:France", why: "rien", at: 1 }, { id: "site:a", at: 1 }, { id: "site:b", why: "rien", at: 2 }]))).toEqual([{ id: "site:b", why: "rien", at: 2, note: "" }]);
    const q = [{ ...r("site:a", 1), note: "Fermé", sent: true }];
    expect(core.readReports(JSON.stringify(q))).toEqual(q);
  });
});

describe("chez les administrateurs", () => {
  it("les raisons d'un lieu, la plus fréquente d'abord", () => {
    const w = (...k: string[]) => core.countWhys(k.map((why) => ({ why }))).map((x) => x.why.k + x.n);
    expect(w("ferme", "rien", "ferme")).toEqual(["ferme2", "rien1"]);
    expect(w("contenu", "rien")).toEqual(["rien1", "contenu1"]); // à égalité, l'ordre de l'écran
    expect(w("nouvelle", "autre")).toEqual(["autre2"]);
    expect(w()).toEqual([]);
  });
});
