// Quand proposer d'enregistrer sa progression : mêmes décisions que le site, dont le code est lu tel quel.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as core from "../src";

const html = readFileSync(new URL("../../dehors-site/index.html", import.meta.url), "utf8");
const body = html.slice(html.indexOf("function maybeAskSecure(){"));
const rule = body.slice(body.indexOf('if(!n)ctx="first";'), body.indexOf("if(!ctx)return;"));
const site = new Function("st", "got", "ri", "now", 'const T={got},n=st.n||0;if(T.got<5)return null;let ctx=null;' + rule + "return ctx") as
  (st: Partial<core.SecureAsk>, got: number, rank: number, now: number) => string | null;
const NOW = Date.UTC(2026, 11, 27, 12), DAY = 864e5;

describe("proposer d'enregistrer sa progression", () => {
  it("la règle du site est bien celle qu'on lit", () => {
    expect(rule).toContain("3*864e5");
    expect(rule).toContain('ctx="more"');
  });

  it("après le 5e haut fait, une fois", () => {
    expect(core.secureWhy(null, 4, 0, NOW)).toBeNull();
    expect(core.secureWhy(null, 5, 0, NOW)).toBe("first");
    expect(core.secureWhy({ n: 1, at: NOW - 10 * DAY, g: 5, r: 0 }, 6, 0, NOW)).toBeNull();
  });

  it("puis à un nouveau rang ou 10 hauts faits plus tard, jamais avant 3 jours", () => {
    const st = { n: 1, at: NOW - 4 * DAY, g: 5, r: 0 };
    expect(core.secureWhy(st, 8, 1, NOW)).toBe("rank");
    expect(core.secureWhy(st, 15, 0, NOW)).toBe("more");
    expect(core.secureWhy({ ...st, at: NOW - 2 * DAY }, 40, 3, NOW)).toBeNull();
  });

  it("4 fois au plus", () => {
    expect(core.secureWhy({ n: 4, at: 0, g: 5, r: 0 }, 200, 4, NOW)).toBeNull();
  });

  it("toujours comme le site", () => {
    let seed = 7;
    const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
    for (let i = 0; i < 4000; i++) {
      const st = { n: rnd(6), at: NOW - rnd(8 * DAY), g: rnd(40), r: rnd(5) }, got = rnd(60), rank = rnd(5);
      expect(core.secureWhy(st, got, rank, NOW), JSON.stringify([st, got, rank])).toBe(site(st, got, rank, NOW));
    }
  });
});
