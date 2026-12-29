// Recopie dans la PWA (dehors-site/index.html) les textes et les défis retirés de l'app : core/src/words.ts et safe.ts.
//   node core/scripts/site.mjs
// Une seule ligne de la page change. Restent ceux du site : « Ma liste » (liste:*) et les lieux mythiques, dont les points
// n'ont pas bougé là-bas (site:*). Publier le site demande l'accord de l'utilisateur (« corrige le site »).
import { readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";

registerHooks({ resolve: (s, c, next) => { try { return next(s, c); } catch (e) { return next(s + ".ts", c); } } });
const { WORDS } = await import("../src/words.ts"), { GONE, INSTEAD } = await import("../src/safe.ts");

const page = new URL("../../dehors-site/index.html", import.meta.url), html = readFileSync(page, "utf8");
const words = Object.fromEntries(Object.entries(WORDS).filter(([k]) => !/^(liste|site):/.test(k) && !GONE.has(k)));
const line = "const REVU=" + JSON.stringify(words) + ",RETIRES=new Set(" + JSON.stringify([...GONE]) + "),REMPLACE=" + JSON.stringify(INSTEAD) + ";";
const re = /^const REVU=.*$/m;
if (!re.test(html)) throw new Error("La ligne « const REVU= » manque dans index.html");
writeFileSync(page, html.replace(re, () => line));
console.log(Object.keys(words).length + " textes et " + GONE.size + " défis retirés recopiés dans le site");
