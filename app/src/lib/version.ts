// La version de l'app, comme dans « À propos » : « 1.0.0 (17) ». Le numéro entre parenthèses monte à chaque installation
// (ios.buildNumber dans app.json) : il dit laquelle est sur le téléphone.
import Constants from "expo-constants";
import { Platform } from "react-native";

const c = Constants.expoConfig;
const build = Platform.OS === "android" ? c?.android?.versionCode : c?.ios?.buildNumber;
export const VERSION = (c?.version || "1.0.0") + (build ? " (" + build + ")" : "");
