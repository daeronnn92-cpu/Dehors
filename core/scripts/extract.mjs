// Génère src/data/game.json à partir de la PWA : mêmes villes, mêmes lieux, mêmes identifiants.
// À relancer (npm run extract) chaque fois que les données changent dans dehors-site/index.html.
// Les données sont prises brutes : HONOR et CITY_HONOR sans les spécialités de LOCAL,
// que le code TypeScript ajoute lui-même, exactement comme la PWA.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { pick, mutations, topLevel } from "./pwa.mjs";

export const DATA_NAMES = [
  "PRICES", "CITIES", "FLAGS", "CATS", "VENUE_MILESTONES", "HONOR", "SITES", "TIER_PTS", "TIER_NAME", "EU", "RANKS",
  "AVATARS", "COLORS", "TITLES", "PLUS_COLORS", "PLUS_AVATARS", "PHONE", "LIST_PACKS", "CAT_COL", "LOCAL",
  "SEASON_NAMES", "SEASON_ICONS", "SEASON_AUTO", "SEASON_HONOR", "SEASON_PLUS", "SEASON_PLUS_HONOR", "HINTS",
  "METAS", "LONG", "COAST", "MOUNT", "TAG_HONOR", "CITY_HONOR", "SITE_WIKI", "CITY_WIKI", "ICONS", "CAT_ICON", "SEASON_SVG", "SUB_ICON", "YT_SUBS",
];

export function extractData() {
  const stmts = topLevel();
  const code = [...pick(DATA_NAMES, stmts), ...mutations("SITES", stmts)].join("\n");
  const ctx = vm.createContext({});
  vm.runInContext(code + "\n;globalThis.__out={" + DATA_NAMES.join(",") + "}", ctx);
  // Les Set (côte, montagne) deviennent des listes
  return JSON.parse(JSON.stringify(ctx.__out, (_, v) => (Object.prototype.toString.call(v) === "[object Set]" ? [...v] : v)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = extractData();
  const out = fileURLToPath(new URL("../src/data/game.json", import.meta.url));
  writeFileSync(out, JSON.stringify(data, null, 1) + "\n");
  console.log(
    `game.json : ${data.CITIES.length} villes, ${data.SITES.length} lieux mythiques, ` +
      `${Object.values(data.HONOR).flat().length} hauts faits sur l'honneur, ${data.LOCAL.length} spécialités, ` +
      `${data.PHONE.length} défis du téléphone, ${data.LIST_PACKS.length} packs`
  );
}
