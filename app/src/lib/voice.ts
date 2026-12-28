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

// Sur iPhone, React Native ne sait dire « case à cocher », « coché », « ouvert » ou « occupé » qu'en anglais (rôles checkbox et
// radio, états checked, expanded et busy). On passe par ce que l'iPhone dit lui-même en français, ou par une valeur écrite ici.
/** Un choix parmi d'autres : « sélectionné », ou rien. */
export const asPicked = (on: boolean) => ({ accessibilityRole: "button", accessibilityState: { selected: on } }) as const;
/** Un état écrit avec nos mots : « fait », « ouvert »… */
export const valued = (text: string) => ({ accessibilityValue: { text } });
/** Un bouton qui travaille. */
export const working = (busy?: boolean) => (busy ? valued("en cours") : null);
