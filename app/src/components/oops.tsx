// Quand un écran s'arrête sur une erreur de Dehors : au lieu d'une page blanche, une phrase, de quoi repartir, et de quoi nous
// le dire. Dessiné hors du jeu (il s'est peut-être arrêté lui aussi) : ni pseudo, ni progression ici.
import { cutText } from "@dehors/core";
import { reloadAppAsync } from "expo";
import type { ErrorBoundaryProps } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { writeUs } from "@/lib/contact";
import { C } from "@/lib/theme";
import { Button, Icon, Press, T } from "./ui";

export function Oops({ error, retry }: ErrorBoundaryProps) {
  const [busy, setBusy] = useState(false);
  useEffect(() => { SplashScreen.hideAsync().catch(() => {}); }, []); // l'erreur a pu arriver dès le démarrage
  // Tout redémarrer, comme si l'on rouvrait Dehors : on revient à l'accueil, l'écran qui a échoué échouerait peut-être encore
  const again = () => { setBusy(true); reloadAppAsync("erreur").catch(() => retry()).finally(() => setBusy(false)); };
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 24, gap: 16 }}>
      <View style={{ alignSelf: "center", width: 72, height: 72, borderRadius: 36, backgroundColor: C.s2, alignItems: "center", justifyContent: "center" }}>
        <Icon name="alert" size={34} color={C.tint} />
      </View>
      <T w="black" size={26} style={{ textAlign: "center" }} accessibilityRole="header">Oups, ça a coincé</T>
      <T size={17} color={C.ink2} style={{ textAlign: "center", lineHeight: 25 }}>L&apos;erreur vient de Dehors, pas de toi. Ta progression est gardée.</T>
      <Button big label="Repartir de l'accueil" onPress={again} busy={busy} style={{ marginTop: 8 }} />
      <Press onPress={() => writeUs("", "Erreur : " + cutText(String(error?.message || error), 120))} accessibilityRole="button" style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}>
        <T w="semibold" size={16} color={C.tint}>Nous le signaler</T>
      </Press>
    </ScrollView>
  );
}
