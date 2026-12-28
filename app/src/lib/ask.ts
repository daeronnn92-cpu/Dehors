// Ce qui passe par l'iPhone : ses Réglages, et sa fenêtre « Toujours » pour la validation automatique, qu'il ne montre
// qu'une fois. Après un refus, seul un passage par les Réglages peut l'activer.
import { missOf, type MissWhy } from "@dehors/core";
import { Alert, Linking } from "react-native";
import { autoAsked, autoChosen, loadAuto } from "./auto";
import { readAccess } from "./where";
import { explain } from "./why";

export const openSettings = () => { Linking.openSettings().catch(() => {}); };

/** Un message avec, quand ça se règle là, le chemin vers les Réglages. */
function tell(title: string, text: string, settings = true) {
  Alert.alert(title, text, settings ? [{ text: "Plus tard", style: "cancel" }, { text: "Ouvrir les Réglages", onPress: openSettings }] : [{ text: "OK" }]);
}
/** Pourquoi on ne sait pas où tu es, depuis un écran qui n'a pas la place de le dire (la carte). */
export function tellMiss(why: MissWhy) {
  const m = missOf(why);
  tell("Dehors ne sait pas où tu es", m.text, m.settings);
}

/** Les notifications ont été refusées plus tôt : le rappel de 19 h ne peut pas partir. */
export const tellNotif = () => tell("Autorise les notifications", "Dans les Réglages de Dehors, touche Notifications, puis autorise-les. Ton rappel s'activera tout seul.");

/** Active la validation automatique, depuis l'accueil ou le profil. */
export async function askAuto(setAuto: (on: boolean) => Promise<boolean>, say: (text: string) => void): Promise<void> {
  const a = await readAccess();
  if (a === "off") return tellMiss("off"); // aucune fenêtre ne s'ouvrirait
  // La première fois, on explique, puis l'iPhone demande
  const first = a !== "denied" && !(await autoAsked());
  if (first) await explain("always");
  let on = await setAuto(true);
  if (!on && first) {
    // On ne répond qu'une fois la fenêtre refermée. Il vient de choisir : on n'insiste pas
    if (!(await autoChosen())) return;
    on = (await loadAuto()) === "on"; // « Toujours », choisi après la réponse d'expo-location : game.tsx l'a vu aussi
    if (!on) return say("Pas de souci. Tu peux l'activer plus tard, dans ton profil.");
  }
  if (on) {
    if ((await readAccess()) === "coarse")
      tell("Active « Position exacte »", "Sans elle, ton iPhone ne sait pas quand tu arrives dans un lieu. Dans les Réglages de Dehors, touche Position, puis « Position exacte ».");
    return;
  }
  // L'iPhone n'a rien demandé : c'est aux Réglages que ça se passe
  tell("Choisis « Toujours »", "Dans les Réglages de Dehors, touche Position, puis « Toujours ». Tes hauts faits se débloqueront alors tout seuls.");
}
