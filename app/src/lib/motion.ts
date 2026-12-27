// « Réduire les animations » (réglage de l'iPhone) : quand il est activé, pas de confettis, de halo ni de glissement.
import { AccessibilityInfo } from "react-native";

let on = false;
AccessibilityInfo.isReduceMotionEnabled().then((v) => { on = v; }).catch(() => {});
AccessibilityInfo.addEventListener("reduceMotionChanged", (v) => { on = v; });

/** Vrai quand l'app doit rester calme. À lire au moment de lancer une animation. */
export const still = () => on;
