// Oublier tout ce que Dehors garde sur ce téléphone, quand on supprime son compte. Chaque clé de l'app commence par
// « dehors_ » : une nouvelle est donc effacée d'office. Seule l'apparence (clair, sombre, auto) reste : c'est un réglage
// du téléphone, pas du joueur.
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEEP = ["dehors_theme"];
const memos: (() => void)[] = [];

/** Un module qui garde des choses en mémoire dit ici comment les oublier, sinon il les réécrirait juste après. */
export const onForget = (f: () => void) => { memos.push(f); };

export async function forgetAll(): Promise<void> {
  memos.forEach((f) => f());
  const keys = await AsyncStorage.getAllKeys();
  await AsyncStorage.multiRemove(keys.filter((k) => k.startsWith("dehors_") && !KEEP.includes(k)));
}
