// Ouvrir l'itinéraire ou Google Maps vers un lieu.
import { gmapsUrl, type Place } from "@dehors/core";
import { Linking, Platform } from "react-native";

/** Itinéraire dans Plans (iPhone) ou Google Maps (Android). */
export function directions(p: Place) {
  const ll = p.lat + "," + p.lng;
  const url = Platform.OS === "ios"
    ? "https://maps.apple.com/?daddr=" + ll + "&q=" + encodeURIComponent(p.name)
    : "https://www.google.com/maps/dir/?api=1&destination=" + ll;
  Linking.openURL(url).catch(() => {});
}

export const openGmaps = (p: Place) => Linking.openURL(gmapsUrl(p)).catch(() => {});
