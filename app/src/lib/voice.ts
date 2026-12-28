// VoiceOver, qui lit l'écran à voix haute : savoir s'il est allumé, et lui faire dire quelque chose.
import { AccessibilityInfo } from "react-native";
import { store } from "./store";

export const voiceOver = store(false);
AccessibilityInfo.isScreenReaderEnabled().then(voiceOver.set).catch(() => {});
AccessibilityInfo.addEventListener("screenReaderChanged", voiceOver.set);

/** Le dit tout de suite : la réponse à un geste. */
export const speak = (text: string) => AccessibilityInfo.announceForAccessibility(text);
/** Le dit à la suite de ce qu'il est en train de lire. */
export const speakNext = (text: string) => AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
