// Quand proposer d'enregistrer sa progression (relier son compte à son e-mail ou à Google). Les règles du site
// (maybeAskSecure) : après le 5e haut fait, puis seulement à un nouveau rang ou 10 hauts faits plus tard, jamais deux fois
// en 3 jours, et 4 fois au plus.

/** Ce que le téléphone retient de la dernière demande : combien de fois, quand, et où en était le joueur (hauts faits, rang). */
export interface SecureAsk { n: number; at: number; g: number; r: number }
/** first : le 5e haut fait ; rank : un nouveau rang ; more : 10 hauts faits de plus. */
export type SecureWhy = "first" | "rank" | "more";

export function secureWhy(last: Partial<SecureAsk> | null, got: number, rank: number, now: number): SecureWhy | null {
  const st = last || {}, n = st.n || 0;
  if (got < 5) return null;
  if (!n) return "first";
  if (n >= 4 || now - (st.at || 0) <= 3 * 864e5) return null;
  if (rank > (st.r || 0)) return "rank";
  return got >= (st.g || 0) + 10 ? "more" : null;
}
