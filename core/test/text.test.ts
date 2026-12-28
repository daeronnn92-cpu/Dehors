// Des textes que le serveur sait toujours lire. PostgreSQL refuse un caractère nul ou une moitié d'emoji, et avec eux toute la
// sauvegarde (vérifié sur le vrai serveur le 27/12/2026, avec une clé inconnue).
import { describe, expect, it } from "vitest";
import * as core from "../src";
import { rng } from "./gen";

const HALF = "\ud83d", WHALE = "🐋";
/** Bien formé et sans caractère nul, clés comprises : ce que le serveur accepte. */
const ok = (v: unknown): boolean => typeof v === "string" ? !v.includes("\0") && (v as unknown as { isWellFormed(): boolean }).isWellFormed()
  : v && typeof v === "object" ? Object.entries(v).every(([k, x]) => ok(k) && ok(x)) : true;

describe("les textes que le serveur sait lire", () => {
  it("garde les emojis entiers et retire les moitiés, au début, au milieu et à la fin", () => {
    expect(core.cleanText("Voir une " + WHALE)).toBe("Voir une " + WHALE);
    expect(core.cleanText("Voir " + HALF)).toBe("Voir ");
    expect(core.cleanText("\udc0b" + "Voir")).toBe("Voir");
    expect(core.cleanText("a" + HALF + WHALE + "\udc0b" + "b")).toBe("a" + WHALE + "b");
    expect(core.cleanText("a\0b")).toBe("ab");
    expect(core.cleanText("Été à Nîmes, 100 %")).toBe("Été à Nîmes, 100 %");
  });

  it("coupe un rêve trop long sans casser l'emoji du bout", () => {
    const S = core.fresh();
    expect(core.listAddText(S, "a".repeat(79) + WHALE, 1)).toBe(true);
    expect(S.list[0].t).toBe("a".repeat(79));
    core.listRename(S, "b".repeat(59) + WHALE, 2);
    expect(S.listName).toBe("b".repeat(59));
    expect(core.listAddText(core.fresh(), "a".repeat(78) + WHALE, 1)).toBe(true);
    expect(ok(S)).toBe(true);
  });

  it("répare une sauvegarde déjà abîmée, y compris la trace d'une ligne supprimée", () => {
    const S = core.loadState(JSON.stringify({ list: [{ t: "Voir " + HALF, at: 1 }], gone: { ["t|nager " + HALF]: 5 }, listName: "Mes rêves" + HALF }));
    expect(S.list[0].t).toBe("Voir ");
    expect(Object.keys(S.gone!)).toEqual(["t|nager "]);
    expect(S.listName).toBe("Mes rêves");
    expect(ok(S)).toBe(true);
  });

  it("la vérification voit bien une moitié d'emoji, un caractère nul et une clé abîmée", () => {
    expect([{ t: "Voir " + HALF }, ["a\0"], { ["t|" + HALF]: 1 }].map(ok)).toEqual([false, false, false]);
    expect(ok({ t: "tapé tel quel : \\ud83d" })).toBe(true);
  });

  it("ne change rien à ce qui est déjà bon", () => {
    const v = { a: 1, b: null, c: [true, "é", { d: "Voir " + WHALE }], e: "" };
    expect(core.cleanAll(v)).toEqual(v);
  });

  it("n'importe quel texte tapé, collé ou coupé passe", () => {
    const g = rng(27), bits = ["a", " ", "é", WHALE, "👨‍👩‍👧", "🇫🇷", HALF, "\udc0b", "\0", "\n", "’", "\\ud83d"];
    for (let i = 0; i < 3000; i++) {
      const t = Array.from({ length: 1 + g.int(120) }, () => g.pick(bits)).join("");
      const S = core.fresh();
      core.listAddText(S, t, 1);
      core.listRename(S, t, 2);
      core.setLook(S, { bio: t }, 3);
      expect(ok(core.cleanAll({ p_state: core.serverState(S), q: t }))).toBe(true);
      if (S.list[0]) expect(S.list[0].t!.length).toBeLessThanOrEqual(80);
    }
  });
});

describe("les espaces insécables", () => {
  const show = (s: string) => core.glue(s).replace(/\u00a0/g, "~").replace(/\u2060/g, "");
  it("la ponctuation et les guillemets restent avec leur mot", () => {
    expect(show("Comment on t'appelle ?")).toBe("Comment on t’appelle~?");
    expect(show("« Je suis là » : vas-y !")).toBe("«~Je suis là~»~: vas-y~!");
    expect(show("12 % des joueurs ; 5 €")).toBe("12~% des joueurs~; 5~€");
  });
  it("un nombre reste avec son unité, pas avec le mot d'après", () => {
    expect(show("Valider ta position entre 22 h et 2 h")).toBe("Valider ta position entre 22~h et 2~h");
    expect(show("À 8 min à pied, 5 km, 130 pts, 1 pt")).toBe("À 8~min à pied, 5~km, 130~pts, 1~pt");
    expect(show("5 hauts faits, 3 minutes, 2 mois, 4 semaines, 7 kilomètres, 6 antilopes")).toBe("5 hauts faits, 3 minutes, 2 mois, 4 semaines, 7 kilomètres, 6 antilopes");
  });
  it("ne change rien d'autre", () => {
    ["", "Dehors", "https://dehors-sandy.vercel.app", "4 / 5", "16:9", "ABCD-EFGH", "Aix-en-Provence", "marie-la@exemple.fr", "e-mail@exemple.fr", "https://mise-en.fr"].forEach((s) => expect(core.glue(s)).toBe(s));
    // L'apostrophe s'écrit comme dans un livre, sauf dans un pseudo permis (« _ . ' - ») et dans une adresse
    expect(core.glue("0 rêve réalisé sur 1, 12e sur 40")).toBe("0 rêve réalisé sur\u00a01, 12e sur\u00a040");
    expect(core.glue("Sur 3 km, mesur 3")).toBe("Sur 3\u00a0km, mesur 3");
    expect(core.glue("L'app d'Étretat, c'est l'été")).toBe("L’app d’Étretat, c’est l’été");
    expect(core.glue("d'« Honfleur »")).toBe("d’«\u00a0Honfleur\u00a0»");
    ["Lettres, chiffres, espaces et _ . ' - seulement", "zoe.o'brien@exemple.fr", "zoé, o'brien@exemple.fr", "d'"].forEach((s) => expect(core.glue(s)).toBe(s));
    // Le petit mot après un trait d'union reste avec le premier
    const stuck = (s: string) => core.glue(s).replace(/\u2060/g, "|");
    expect(stuck("Écris-le, même si ça te semble loin.")).toBe("Écris-|le, même si ça te semble loin.");
    expect(stuck("Garde-le. Est-ce que ce moment-là compte")).toBe("Garde-|le. Est-|ce que ce moment-|là compte");
    expect(stuck("Touche-en un. Saint-Tropez, peut-être")).toBe("Touche-|en un. Saint-Tropez, peut-être");
    expect(stuck("E-mail relié. Tu n'as plus accès à ton e-mail. Les e-mails, l'e-mail")).toBe("E-|mail relié. Tu n’as plus accès à ton e-|mail. Les e-|mails, l’e-|mail");
  });
});

describe("ce que dit VoiceOver", () => {
  it("nos raccourcis en toutes lettres", () => {
    expect(core.spoken("0 / 23")).toBe("0 sur 23");
    expect(core.spoken("Tout · 2/15")).toBe("Tout, 2 sur 15");
    expect(core.spoken("+25 pts")).toBe("25 points");
    expect(core.spoken("160 / 250 pts")).toBe("160 sur 250 points");
    expect(core.spoken("Encore 90 pts pour devenir Randonneur")).toBe("Encore 90 points pour devenir Randonneur");
    expect(core.spoken("+" + core.fmt(1340) + "\u00a0pts, 1 pt")).toBe(core.fmt(1340) + "\u00a0points, 1 point");
    expect(core.spoken("Photo : Zoé · CC BY-SA 4.0")).toBe("Photo : Zoé, CC BY-SA 4.0");
  });
  it("sans le caractère invisible", () => {
    ["Écris-le", "ton e-mail", "« Est-ce loin ? »"].forEach((t) => expect(core.spoken(core.glue(t)).replace(/\u00a0/g, " ")).toBe(t));
  });
  it("ne change rien d'autre", () => {
    ["", "Dehors", "Hiver 2026-27", "16 h 07", "à 2,4 km", "12 % des joueurs", "250 km/h", "Dehors+", "https://dehors-sandy.vercel.app/a/b", "3 ptérodactyles", "« Je suis là »"].forEach((t) => expect(core.spoken(t)).toBe(t));
  });
});
