import { useNavigation, useSegments } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { useEffect, useState } from "react";
import { useAppearance } from "@/lib/appearance";
import { useToSee } from "@/lib/report";
import { C, F } from "@/lib/theme";

export default function TabsLayout() {
  // La carte est sombre dans les deux thèmes : au-dessus d'elle, l'heure est blanche. En clair, le verre de la barre y devient gris
  // vert : aucune couleur du profil ne s'y voit, l'onglet choisi est donc noir, comme les autres (son icône pleine et sa pastille
  // suffisent). Une fiche ouverte par-dessus ne change rien : on se souvient du dernier onglet.
  const seg = useSegments() as string[], { scheme } = useAppearance(), nav = useNavigation();
  const [onMap, setOnMap] = useState(false);
  if (seg[0] === "(tabs)" && (seg[1] === "carte") !== onMap) setOnMap(!onMap);
  const reports = useToSee()?.length; // administrateurs : les lieux signalés à regarder
  useEffect(() => { nav.setOptions({ statusBarStyle: onMap || scheme === "dark" ? "light" : "dark" }); }, [nav, onMap, scheme]);
  // disableAutomaticContentInsets : nos écrans posent déjà leurs marges. Sans lui, iOS en rajoute une et le haut est vide.
  return (
    <NativeTabs tintColor={onMap && scheme === "light" ? C.ink : C.tint} labelStyle={{ fontFamily: F.semibold, color: C.tab }} backgroundColor={C.bg}>
      <NativeTabs.Trigger name="index" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>Accueil</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "house", selected: "house.fill" }} md="home" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="carte" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>Carte</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "map", selected: "map.fill" }} md="map" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="hauts-faits" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>Hauts faits</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "trophy", selected: "trophy.fill" }} md="emoji_events" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profil" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>Profil</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "person", selected: "person.fill" }} md="person" />
        {reports ? <NativeTabs.Trigger.Badge>{String(reports)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
