// Le pseudo du premier lancement : ce qui ne va pas, dit précisément et pendant la frappe, et des variantes à toucher quand
// il est pris. Règle propre à l'app (le site garde pseudoError) ; ce qui est permis vient du serveur (PSEUDO_RE).
import { PSEUDO_RE } from "./look";
import { cutText } from "./util";

/** La longueur permise par le serveur. */
export const PSEUDO_MIN = 2, PSEUDO_MAX = 20;

/** Le pseudo tel qu'il part au serveur. Le clavier de l'iPhone écrit « l’ami » avec son apostrophe courbe, que le serveur
 *  refuse : on remet l'apostrophe et le tiret ordinaires, et une seule espace entre les mots. */
export const cleanPseudo = (v: string): string =>
  v.normalize("NFC").replace(/[\u200b-\u200d\u2060\ufeff]/g, "").replace(/[\u2018\u2019\u02bc\u00b4`]/g, "'").replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\s+/g, " ").trim();

const isEmoji = (c: string) => {
  const n = c.codePointAt(0)!;
  return (n >= 0x1f000 && n <= 0x1faff) || (n >= 0x2300 && n <= 0x23ff) || (n >= 0x2600 && n <= 0x27bf) || (n >= 0x2b00 && n <= 0x2bff) || n === 0xfe0f || n === 0x20e3;
};

/** Ce qui ne passera pas dans ce qui est déjà écrit (vide : rien). Pas la longueur : on n'a pas fini d'écrire. */
export function pseudoIssue(raw: string): string {
  const v = cleanPseudo(raw), chars = [...v];
  if (!v || PSEUDO_RE.test(v)) return "";
  if (chars.some(isEmoji)) return "Pas d'emoji dans le pseudo : tu en choisiras un dans ton profil.";
  const bad = chars.find((c) => !PSEUDO_RE.test("a" + c));
  return bad ? "« " + bad + " » n'est pas possible : lettres, chiffres, espaces et _ . ' - seulement." : "Commence par une lettre ou un chiffre.";
}

/** Au moment de valider : la même chose, et la longueur. */
export function pseudoCheck(raw: string): string {
  const v = cleanPseudo(raw), issue = pseudoIssue(v);
  if (issue) return issue;
  if (!v) return "Écris ton pseudo pour commencer.";
  if (v.length < PSEUDO_MIN) return "Encore une lettre : il en faut au moins " + PSEUDO_MIN + ".";
  return v.length > PSEUDO_MAX ? "Un peu trop long : " + PSEUDO_MAX + " caractères au plus." : "";
}

/** Après un prénom, neutres et dans l'esprit de Dehors. */
const TAILS = ["en route", "explore", "s'évade", "en balade", "voyage", "au grand air", "se lance"];
/** Les noms réservés à l'équipe : on ne propose pas « Support en route ». */
const TEAM = /admin|dehors|mod[ée]rat|staff|support|officiel/i;

/**
 * Trois variantes d'un pseudo déjà pris : deux avec des mots, une avec un nombre au hasard (trois chiffres : ni un âge, ni une
 * année, ni un département). tried : ce que le serveur a déjà refusé.
 */
export function pseudoIdeas(raw: string, tried: string[] = [], rnd: () => number = Math.random): string[] {
  const v = cleanPseudo(raw);
  if (!v || !PSEUDO_RE.test(v) || TEAM.test(v)) return [];
  // Une variante était prise elle aussi : on repart du pseudo de départ
  const tail = TAILS.find((t) => v.endsWith(" " + t)), root = (tail ? v.slice(0, -tail.length) : v.replace(/ \d{3}$/, "")).trim();
  const seen = new Set([v, ...tried].map((x) => cleanPseudo(x).toLowerCase())), out: string[] = [], pool = TAILS.slice();
  const add = (x: string) => { const k = x.toLowerCase(); if (x.length <= PSEUDO_MAX && !seen.has(k)) { seen.add(k); out.push(x); } };
  // Trop long pour y ajouter quelque chose (« Maximilienne Alexan ») : on garde le premier mot plutôt que d'en couper un
  const first = root.split(" ")[0], short = first.length >= 3 ? first : root;
  const fit = (n: number) => (root.length <= n ? root : short.length <= n ? short : "");
  while (out.length < 2 && pool.length) {
    const t = pool.splice(Math.floor(rnd() * pool.length), 1)[0], r = fit(PSEUDO_MAX - 1 - t.length);
    if (r) add(r + " " + t);
  }
  const base = fit(PSEUDO_MAX - 4) || cutText(short, PSEUDO_MAX - 4).trim();
  for (let i = 0; i < 50 && out.length < 3; i++) add(base + " " + (100 + Math.floor(rnd() * 900)));
  return out;
}
