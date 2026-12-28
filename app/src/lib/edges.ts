// Les bords de l'écran, pour toutes les pages. En général : la marge habituelle à gauche et à droite. Deux exceptions, sur
// l'iPhone pliant : il garde une bande à droite pour l'heure et les onglets, et le contenu s'arrête avant elle ; ouvert, il est
// très large, et le contenu garde une largeur confortable, au milieu.
import { useWindowDimensions } from "react-native";
import { initialWindowMetrics, useSafeAreaInsets } from "react-native-safe-area-context";

/** Au-delà, une ligne est trop longue à lire et un bouton trop étiré. */
export const COMFY = 640;

/** La bande que l'iPhone garde à droite, 0 sur les autres. Lue à l'ouverture : dans une feuille, l'iPhone dit 0 alors que l'heure
 *  s'y pose quand même. */
export const BAND = initialWindowMetrics?.insets.right || 0;

/** Les marges de gauche et de droite d'une page (sides), la largeur qui reste entre elles (room) et les marges de l'iPhone.
 *  pad : la marge habituelle. sheet : une feuille, que l'iPhone pose au milieu quand l'écran est large. */
export function useEdges(pad = 20, sheet = false) {
  const insets = useSafeAreaInsets(), { width, height } = useWindowDimensions();
  const right = sheet ? (width < COMFY && BAND ? BAND - 8 : 0) : insets.right; // une feuille s'arrête déjà 8 points avant le bord
  const l = pad + (sheet ? 0 : insets.left), r = right ? right + 8 : pad; // la bande laisse déjà un peu d'air
  const free = width - l - r, extra = sheet ? 0 : Math.max(0, (free - COMFY) / 2);
  return { insets, width, height, room: free - extra * 2, sides: { paddingLeft: l + extra, paddingRight: r + extra } };
}
