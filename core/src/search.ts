// Recherche des hauts faits dans l'app : elle comprend une phrase (« courir 10 kilomètres »), pas seulement un bout de titre.
// Règle propre à l'app (la PWA cherche le texte tel quel). Les mots vides sont ignorés (« faire », « le », « de »),
// les mots d'une même famille se retrouvent (courir, course, coureur), les unités s'écrivent en entier ou non
// (kilomètres → km) et les nombres se comparent en entier (10 ne trouve pas 100).
import { CATS, CITIES, SITES } from "./data";
import { cityByName } from "./universe";
import { cityLocal, citySites } from "./collections";
import { REGIONS } from "./regions";
import type { Achievement } from "./types";
import { normTxt } from "./util";

/** Les mots qui ne disent rien de ce qu'on cherche. */
const STOP = new Set(
  ("a ai as au aux avec c ce ces cet cette comment d dans de des du elle en envie est et etre faire fais fait faits haut hauts il ils j je " +
    "l la le les leur lui ma mes moi mon n ne nous on ou par plus pour qu que quoi qui s sa se ses son sur t ta te tes ton tu un une veux vos votre vous y").split(" "),
);

/**
 * Les mots d'une même famille, rangés sous une même clé. Seulement des mots sans double sens dans le jeu :
 * « marche » (le marché, les marches) et « courses » (faire ses courses) restent à part.
 */
const FAMILIES: [string, string][] = [
  ["course", "course courir coureur coureurs coureuse couru running jogging footing run"],
  ["nage", "nage nager nageur nageuse natation"],
  ["baignade", "baignade baignades baigner baigne bain bains plage plages"],
  ["randonnee", "randonnee randonnees rando randos randonner randonneur randonneurs randonneuse marcher marcheur marcheuse balade balades balader"],
  ["velo", "velo velos cyclisme cycliste cyclistes vtt bicyclette pedaler"],
  ["escalade", "escalade escalader grimper grimpe grimpeur grimpeuse varappe"],
  ["manger", "manger mange manges gouter goute deguster deguste degustation savourer"],
  ["livre", "livre livres lire lecture lectures bouquin bouquins roman romans bibliotheque"],
  ["photo", "photo photos photographier photographie photographe"],
  ["foot", "foot football footballeur"],
  ["montagne", "montagne montagnes sommet sommets alpinisme alpiniste"],
  ["parachute", "parachute parachutisme parachutiste"],
  ["voiture", "voiture voitures auto autos automobile automobiles conduire conduite supercar supercars bolide bolides"],
  // Les unités, écrites en entier ou non
  ["km", "km kms kilometre kilometres kilometer kilometers"],
  ["m", "m metre metres meter meters"],
  ["h", "h heure heures"],
  ["min", "min mn minute minutes"],
  ["euro", "euro euros eur"],
  // Les nombres écrits en lettres
  ["2", "deux"], ["3", "trois"], ["4", "quatre"], ["5", "cinq"], ["6", "six"], ["7", "sept"], ["8", "huit"], ["10", "dix"],
  ["20", "vingt"], ["30", "trente"], ["50", "cinquante"], ["100", "cent"], ["1000", "mille"],
];
const FAMILY: Record<string, string> = {};
FAMILIES.forEach(([k, ws]) => ws.split(" ").forEach((w) => { FAMILY[w] = "~" + k; }));
/** Les clés qui précisent sans dire de quoi on parle : un nombre ou une unité (« 10 », « km »). */
const QUALIF = new Set(["~km", "~m", "~h", "~min", "~euro"]);

const SUFFIXES = ["ement", "ation", "euse", "eur", "ee", "er", "ir", "re", "e"];

/** Une racine grossière : sans pluriel ni terminaison courante (musée et musées, visiter et visite). */
function stem(w: string): string {
  let s = w;
  if (s.length > 3 && /[sx]$/.test(s)) s = s.slice(0, -1);
  for (const x of SUFFIXES) if (s.length - x.length >= 3 && s.endsWith(x)) return s.slice(0, -x.length);
  return s;
}

const isNum = (w: string) => /^\d+$/.test(w);
const keyOf = (w: string) => FAMILY[w] || (isNum(w) ? w : stem(w));

/** Les mots utiles d'un texte : « Courir 10 000 km ! » → courir, 10000, km. */
export function searchWords(t: unknown): string[] {
  const s = normTxt(t)
    .replace(/€/g, " euro ")
    .replace(/(\d) (?=\d{3}(?!\d))/g, "$1") // 10 000 → 10000
    .replace(/(\d)([a-z])/g, "$1 $2") // 10km → 10 km
    .replace(/([a-z])(\d)/g, "$1 $2")
    .replace(/[^a-z0-9]+/g, " ");
  return s.split(" ").filter((w) => w && !STOP.has(w) && (w.length > 1 || isNum(w) || w === "m" || w === "h"));
}

interface Field { keys: Set<string>; raws: string[]; w: number }
interface Doc { a: Achievement; f: Field[]; t: string }

const field = (t: unknown, w: number): Field => {
  const raws = searchWords(t);
  return { keys: new Set(raws.map(keyOf)), raws, w };
};

/**
 * Prépare la recherche dans les hauts faits visibles d'une liste (une fois par liste) et renvoie la fonction qui cherche.
 * `visible` écarte ce qu'on ne doit pas montrer (les secrets pas encore trouvés, les saisons passées).
 * Résultats, du plus proche au plus lointain :
 * 1. ceux qui ont tous les mots cherchés (« Courir 10 km ») ;
 * 2. ceux qui ont tous les mots mais pas tous les nombres ou unités (les autres courses : 5 km, semi-marathon…) ;
 * 3. s'il n'y a rien de tout ça, ceux qui ont au moins un mot rare de la recherche.
 * Le titre compte plus que la description, qui compte plus que la sous-catégorie et la catégorie.
 * Un endroit amène ce qu'on peut y faire : une région (« Normandie ») ou un pays tapé en entier donne ses villes,
 * leurs lieux mythiques et leurs spécialités ; un grand accomplissement (« Normand d'adoption ») donne ses étapes.
 */
export function achSearch(L: Achievement[], visible: (a: Achievement) => boolean = () => true): (q: string, max?: number) => Achievement[] {
  const catLabel: Record<string, string> = {};
  CATS.forEach((c) => { catLabel[c.id] = c.label; });
  const docs: Doc[] = L.filter(visible).map((a) => {
    const f = [field(a.title, 3), field(a.desc, 2), field(a.sub, 1), field(catLabel[a.cat], 1)];
    return { a, f, t: f[0].raws.join(" ") };
  });
  const shown = new Map(docs.map((d) => [d.a.id, d.a]));

  return (q: string, max = 120) => {
    const seen = new Set<string>();
    const toks = searchWords(q).map((raw) => ({ raw, key: keyOf(raw), pre: raw.length >= 3 && !isNum(raw) }))
      .filter((t) => !seen.has(t.key) && seen.add(t.key));
    if (!toks.length) return [];
    const qual = toks.map((t) => isNum(t.key) || QUALIF.has(t.key));
    const nWords = qual.filter((x) => !x).length;
    const exact = toks.map((t) => t.raw).join(" ");

    // Pour chaque haut fait, le meilleur champ où l'on trouve chaque mot (0 : absent)
    const df = toks.map(() => 0);
    const hits = docs.map((d) => {
      const w = toks.map((t, i) => {
        let best = 0;
        for (const f of d.f) {
          if (f.keys.has(t.key)) best = Math.max(best, f.w);
          else if (t.pre && f.w - 0.5 > best && f.raws.some((r) => r.startsWith(t.raw))) best = f.w - 0.5;
        }
        if (best) df[i]++;
        return best;
      });
      return { a: d.a, w, t: d.t };
    });

    // Un mot rare compte plus qu'un mot qu'on trouve partout
    const idf = df.map((n) => Math.log(1 + docs.length / (1 + n)));
    const scored = hits.map((h) => {
      let all = true, words = true, any = false, score = 0;
      h.w.forEach((w, i) => {
        if (!w) { all = false; if (!qual[i]) words = false; } else { score += w * idf[i]; if (!qual[i]) any = true; }
      });
      const tier = all ? 0 : nWords && words ? 1 : any ? 2 : 3;
      // Le titre exact passe devant : « France » (le pays) avant « Fort-de-France »
      return { a: h.a, tier, score: score + (h.t === exact ? 1000 : 0) };
    });

    const close = scored.filter((s) => s.tier < 2);
    let out = close;
    if (!close.length) {
      // Rien d'exact : les hauts faits qui ont les mots les plus rares, sans traîner ceux qui n'ont qu'un mot banal
      const loose = scored.filter((s) => s.tier === 2);
      const top = loose.reduce((m, s) => Math.max(m, s.score), 0);
      out = loose.filter((s) => s.score >= top * 0.4);
    }
    const list = out
      .sort((x, y) => x.tier - y.tier || y.score - x.score || (x.a.tier || 0) - (y.a.tier || 0))
      .map((s) => s.a);

    // Ce qu'on peut faire dans un endroit : ses villes, leurs lieux mythiques et leurs spécialités
    const more: string[] = [];
    const place = (city: string) => {
      const c = cityByName(city);
      if (c) more.push("ville:" + c[0], ...citySites(c), ...cityLocal(c));
    };
    const qn = toks.map((t) => t.raw).join(" ");
    REGIONS.filter((r) => [r.name, ...r.words].some((w) => searchWords(w).join(" ") === qn)).forEach((r) => {
      r.cities.forEach(place);
      (r.sites || []).forEach((k) => { if (SITES.some((x) => x[0] === k)) more.push("site:" + k); });
    });
    // Un pays tapé en entier : ses grandes villes (les premières de la liste)
    list.filter((a) => a.id.startsWith("pays:") && searchWords(a.title).join(" ") === qn)
      .forEach((a) => CITIES.filter((c) => c[1] === a.id.slice(5)).slice(0, 12).forEach((c) => place(c[0])));
    // Un grand accomplissement trouvé : ses étapes
    out.filter((s) => s.tier === 0 && s.a.crit).forEach((s) => more.push(...(s.a.crit || [])));

    const seenIds = new Set(list.map((a) => a.id));
    more.forEach((id) => {
      const a = shown.get(id);
      if (a && !seenIds.has(id)) { seenIds.add(id); list.push(a); }
    });
    return list.slice(0, max);
  };
}
