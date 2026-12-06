// La rareté des hauts faits : combien de joueurs les ont (fonction ach_rarity du serveur), gardée 10 minutes en
// mémoire. Le serveur ne renvoie que des nombres, jamais qui a quoi. La phrase (« 12 % des joueurs l'ont ») vient de
// rarity() dans @dehors/core.
import { useEffect, useState } from "react";
import { rpc } from "./api";

export interface Counts { total: number; n: Record<string, number> }

const TTL = 10 * 60e3;
const seen = new Map<string, { n: number; at: number }>();
let total = 0;

/** Ce qu'on sait déjà de ces hauts faits, même un peu ancien (rafraîchi juste après). */
function cached(ids: string[]): Counts | null {
  if (!ids.length || !ids.every((id) => seen.has(id))) return null;
  return { total, n: Object.fromEntries(ids.map((id) => [id, seen.get(id)!.n])) };
}

/** Combien de joueurs ont chacun de ces hauts faits (60 au plus), et combien de joueurs en tout. null : pas encore su. */
export function useRarity(ids: string[]): Counts | null {
  const key = ids.slice(0, 60).join("|");
  const [got, setGot] = useState<{ k: string; v: Counts } | null>(null);
  useEffect(() => {
    if (!key) return;
    const list = key.split("|"), now = Date.now();
    if (list.every((id) => { const c = seen.get(id); return c && now - c.at < TTL; })) return;
    let live = true;
    rpc<{ total: number; n: Record<string, number> }>("ach_rarity", { p_ids: list })
      .then((r) => {
        if (!r || typeof r.total !== "number" || !r.n) return;
        total = r.total;
        const at = Date.now();
        list.forEach((id) => seen.set(id, { n: typeof r.n[id] === "number" ? r.n[id] : 0, at }));
        if (live) setGot({ k: key, v: cached(list)! });
      })
      .catch(() => {}); // hors ligne : on n'affiche pas la rareté
    return () => { live = false; };
  }, [key]);
  return got && got.k === key ? got.v : cached(key ? key.split("|") : []);
}
