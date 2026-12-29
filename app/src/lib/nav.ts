// Sortir de l'app : l'itinéraire ou Google Maps vers un lieu, une page web.
import { gmapsUrl, type Place } from "@dehors/core";
import { Alert, Linking, Platform } from "react-native";

/** Ouvre une adresse. Si l'iPhone n'y arrive pas, il le dit : un bouton qui ne fait rien laisse croire à une panne. */
export const openLink = (url: string) => { Linking.openURL(url).catch(() => Alert.alert("Ça ne s'ouvre pas", "Vérifie ton réseau et réessaie.")); };

/** Itinéraire dans Plans (iPhone) ou Google Maps (Android). */
export function directions(p: Place) {
  const ll = (p.go || [p.lat, p.lng]).join(",");
  const url = Platform.OS === "ios"
    ? "https://maps.apple.com/?daddr=" + ll + "&q=" + encodeURIComponent(p.name)
    : "https://www.google.com/maps/dir/?api=1&destination=" + ll;
  openLink(url);
}

export const openGmaps = (p: Place) => openLink(gmapsUrl(p));
