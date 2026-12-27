// Partager un texte avec la feuille de partage du téléphone, et l'adresse du site qu'on met au bout.
import { Share } from "react-native";
import { holdOffer } from "./offer";

/** L'adresse du site, à la fin des messages partagés. */
export const SITE = "https://dehors-sandy.vercel.app";

/** Inviter un ami dans le jeu. */
export const invite = () => shareText("Je collectionne des hauts faits dans la vraie vie avec Dehors : des villes, des lieux mythiques, un défi par jour… Viens, on sort ! " + SITE);

/** Ouvre la feuille de partage d'iOS. Sur le web, sans partage, rien ne se passe. */
export async function shareText(message: string) {
  const free = holdOffer();
  try { await Share.share({ message }); } catch { /* partage refusé ou indisponible */ } finally { free(); }
}
