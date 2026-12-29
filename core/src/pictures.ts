// Les images d'un article de Wikipédia ne montrent pas toutes le lieu : il y a aussi des cartes, des plans, des blasons, des
// logos, des graphiques. Une fiche montre le lieu, rien d'autre. Règle propre à l'app, réglée sur 3 135 vrais noms d'images.
import { normTxt } from "./util";

const NOT = new RegExp("\\b(?:" + [
  "maps?|mapa|mappa|karte|lagekarte|reliefkarte|cartes?(?! postale)|cartograph\\w*|locator|(?:geo)?localisation|osm|openstreetmap|topographi\\w*",
  "plans?(?! d eau)|site ?plan|floor ?plan|stadtplan|plattegrond|grundriss\\w*|coupe (?:transversale|longitudinale)|cross section|querschnitt",
  "blasons?|coats? of arms|wappen|escudo|stemma|armoiries|flag of|drapeau (?:de|du|d)|bandera de|bandiera|flagge",
  "logos?|logotype|icon|seal of|signature|pictogram\\w*",
  "diagram\\w*|schema|histogram\\w*|climat(?:e|ique|ogram\\w*)?|demograph\\w*|pyramide des ages|satellite|landsat|sentinel|orthophoto\\w*|nasa",
].join("|") + ")\\b");

/** Ce fichier montre-t-il un endroit, d'après son nom ? (« au premier plan » n'est pas un plan) */
export function isPicture(file: string): boolean {
  if (!/\.(jpe?g|png|webp)$/i.test(file)) return false;
  const words = normTxt(file).replace(/[^a-z0-9]+/g, " ").replace(/\b(?:premier|1er|second|2nd|arriere|avant|gros) plan\b/g, " ");
  return !NOT.test(words);
}

/** Les photos d'une fiche : l'image choisie par Wikidata, puis celles de l'article, dans l'ordre. */
export function pictureFiles(main: string, article: string[], max = 6): string[] {
  const clean = (f: string) => String(f || "").replace(/_/g, " ").trim(), first = clean(main);
  const good = [...new Set([first, ...article.map(clean)])].filter(isPicture);
  // Une photo est presque toujours un JPEG ; un PNG, un dessin ou un graphique : on ne le prend que s'il n'y a rien d'autre
  const photos = good.filter((f) => f === first || !/\.png$/i.test(f));
  return (photos.length ? photos : good).slice(0, max);
}
