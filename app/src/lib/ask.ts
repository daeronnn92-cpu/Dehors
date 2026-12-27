// La demande de validation automatique, depuis l'accueil et le profil. L'iPhone ne montre sa fenêtre « Toujours » qu'une
// fois : après un refus, seul un passage par les Réglages peut l'activer.
import { Alert, Linking } from "react-native";

export async function askAuto(setAuto: (on: boolean) => Promise<boolean>): Promise<void> {
  if (await setAuto(true)) return;
  Alert.alert("Choisis « Toujours »", "Dans les Réglages, touche Position, puis « Toujours ». Sinon, pas de souci : le bouton « Je suis là » marche comme avant.", [
    { text: "Plus tard", style: "cancel" },
    { text: "Ouvrir les Réglages", onPress: () => { Linking.openSettings().catch(() => {}); } },
  ]);
}
