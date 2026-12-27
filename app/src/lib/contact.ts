// « Nous écrire » : l'adresse de Dehors, et un e-mail déjà commencé avec ce qui aide à répondre (version, téléphone, pseudo).
// Le joueur voit tout et peut tout effacer avant d'envoyer.
import * as Device from "expo-device";
import { Alert, Linking } from "react-native";
import { holdOffer } from "./offer";
import { shareText } from "./share";
import { VERSION } from "./version";

/** L'adresse montrée aux joueurs. Vide : « Nous écrire » ne s'affiche nulle part. */
export const CONTACT: string = "";

const phone = () => [Device.modelName, [Device.osName, Device.osVersion].filter(Boolean).join(" ")].filter(Boolean).join(", ");

export async function writeUs(pseudo: string, subject = "Dehors") {
  const body = "\n\n\n—\nVersion " + VERSION + (phone() ? "\n" + phone() : "") + (pseudo ? "\nPseudo : " + pseudo : "");
  try { await Linking.openURL("mailto:" + CONTACT + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body)); } catch {
    // Pas d'app d'e-mail sur ce téléphone : l'adresse, à copier depuis la feuille de partage
    const free = holdOffer();
    Alert.alert("Écris-nous", CONTACT, [{ text: "Copier ou partager", isPreferred: true, onPress: () => { free(); shareText(CONTACT); } }, { text: "Fermer", style: "cancel", onPress: free }]);
  }
}
