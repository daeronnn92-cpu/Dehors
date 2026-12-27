// Ce que le téléphone retient de la demande « Enregistre ta progression » (règle secureWhy, dans @dehors/core).
import { secureWhy, type SecureWhy } from "@dehors/core";
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "dehors_secure";
let held = 0;

/** Une carte, l'appareil photo ou la feuille de partage est ouverte : pas de demande par-dessus. Renvoie de quoi relâcher. */
export function holdOffer(): () => void {
  let on = true;
  held++;
  return () => { if (on) held--; on = false; };
}

/** Faut-il la proposer maintenant ? Si oui, c'est noté : on ne la refait pas de sitôt. */
export async function askToSave(got: number, rank: number): Promise<SecureWhy | null> {
  if (held) return null;
  let last = null;
  try { last = JSON.parse((await AsyncStorage.getItem(KEY)) || "null"); } catch { /* illisible : comme si c'était la première fois */ }
  const now = Date.now(), why = secureWhy(last, got, rank, now);
  if (why) await AsyncStorage.setItem(KEY, JSON.stringify({ n: ((last && last.n) || 0) + 1, at: now, g: got, r: rank }));
  return why;
}

/** Un autre joueur va peut-être se connecter ici : il repart de zéro. */
export const forgetAsk = () => { AsyncStorage.removeItem(KEY).catch(() => {}); };
