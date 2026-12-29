// Fait tourner le code d'origine de la PWA (dehors-site/index.html) dans un bac à sable Node,
// pour comparer ses résultats à ceux du portage TypeScript. Aucun écran : seules les fonctions
// de données et de calcul sont chargées, l'affichage est remplacé par des fonctions vides.
import vm from "node:vm";
// @ts-expect-error module JavaScript sans types
import { topLevel } from "../scripts/pwa.mjs";
// @ts-expect-error module JavaScript sans types
import { DATA_NAMES } from "../scripts/extract.mjs";
import { MOVED } from "../src/data/moved";

const FUNCS = [
  "km", "dayKey", "fmt", "slug", "normTxt", "capFirst", "ago", "fmtDist", "rankInfo", "fresh", "load",
  "spotFrom", "spotRow", "spotDesc", "spotAch", "rememberSpot", "knownSpot", "spotIcon", "nearKey", "CITY_COUNTRY",
  "sunMoon", "phoneChecks", "listKey", "inList", "listTitle", "listAdd", "listRemove", "listAddText", "listItemDone", "listStats",
  "seasonInfo", "seasonFromKey", "seasonAdj", "saisonDe", "daysLeft", "catalog", "catalogBrut", "REVU", "facts", "totals", "unlock", "cascade",
  "checkin", "locating", "cityByName", "nearestCity", "lastCity", "universe", "universeFor", "nearby",
  "merge", "placeOf", "gmapsUrl", "colOf", "iconKey", "myPublicProfile", "serverState", "normKey", "fmtKey", "hashStr", "pseudoError", "PSEUDO_RE", "isPlus", "seasonPlusOK", "allTitles", "titleOf", "settleEarned", "earnedNow", "secretsLeft", "safeColor", "safeAvatar",
  "SEASON_SELF", "COUNTS_ALL", "HONOR_PER_DAY", "ytNeed", "proven", "boardPts", "honorToday",
];

type Stmt = { type: string; names: string[]; code: string };

function pwaCode(): string {
  const want = new Set([...DATA_NAMES, ...FUNCS]);
  const stmts: Stmt[] = topLevel();
  const out: string[] = [];
  for (const s of stmts) {
    const keep = s.names.some((n) => want.has(n)) ||
      (s.type === "ExpressionStatement" && (s.code.startsWith("SITES.") || s.code.startsWith("LOCAL.")));
    if (keep) out.push(s.code);
  }
  return out.join("\n");
}

const PRELUDE = `
var S, venues = [], PLUS_ON = true, AUTH_ON = true, acctEmail = null, acctOk = false, acctPlan = "free", acctPlus = false,
  acctUntil = null, acctPasses = [], acctYt = 0, toastQ = [], lastUnlock = null, __now = 0, __coords = null, __near = [], __cached = null;
var navigator = { onLine: true };
var localStorage = { getItem: () => null, setItem() {} };
const __RealDate = Date;
globalThis.Date = class extends __RealDate {
  constructor(...a) { if (a.length) super(...a); else super(globalThis.__now); }
  static now() { return globalThis.__now; }
};
// Remplace ce qui touche à l'écran ou au réseau
async function locate() { return __coords; }
async function spotsNear() { return __near; }
function spotsCached() { return __cached; }
function setLocating(v) { locating = v; }
function commit() { cascade(); }
function status() {} function fail(m) { throw new Error(m); } function render() {} function track() {}
`;

export interface Oracle {
  ctx: vm.Context;
  run<T = unknown>(code: string): T;
  set(vars: Record<string, unknown>): void;
}

/**
 * Un bac à sable neuf avec le code de la PWA chargé. L'app place mieux quelques lieux mythiques (moved.ts) : les règles se
 * comparent donc avec les mêmes points, et ceux de la PWA restent dans PWA_SITES.
 */
export function makeOracle(): Oracle {
  const ctx = vm.createContext({});
  vm.runInContext(PRELUDE, ctx);
  vm.runInContext(pwaCode(), ctx);
  ctx.__moved = MOVED;
  vm.runInContext(`var PWA_SITES = JSON.parse(JSON.stringify(SITES));
    SITES.forEach((x) => { const p = __moved[x[0]]; if (p) { x[3] = p[0]; x[4] = p[1]; x[5] = p[2]; } });`, ctx);
  delete ctx.__moved;
  return {
    ctx,
    run: (code) => vm.runInContext(code, ctx),
    set(vars) {
      for (const [k, v] of Object.entries(vars)) {
        ctx.__tmp = v;
        vm.runInContext(k + " = globalThis.__tmp", ctx);
      }
      delete ctx.__tmp;
    },
  };
}

/** Copie un objet du bac à sable dans le monde normal (sans les fonctions). */
export const plain = <T>(x: T): T => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
