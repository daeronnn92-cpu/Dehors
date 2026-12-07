import { Onest_400Regular, Onest_500Medium, Onest_600SemiBold, Onest_700Bold, Onest_800ExtraBold, useFonts } from "@expo-google-fonts/onest";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Toasts } from "@/components/rows";
import { GameProvider, useGame } from "@/lib/game";
import { AppearanceProvider } from "@/lib/appearance";
import { applyScheme, C, type Scheme } from "@/lib/theme";
import Welcome from "@/components/welcome";

SplashScreen.preventAutoHideAsync();

/** Le thème de la navigation, d'après la palette en place dans C. */
const navTheme = (s: Scheme) => {
  const base = s === "light" ? DefaultTheme : DarkTheme;
  return { ...base, colors: { ...base.colors, background: C.bg, card: C.bg, primary: C.gold, text: C.ink, border: C.line } };
};

function Root() {
  const { ready, S } = useGame();
  if (!ready) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="fiche/[id]" />
        <Stack.Screen name="classement" />
        <Stack.Screen name="liste" />
        <Stack.Screen name="collection" />
        <Stack.Screen name="souvenirs" />
        <Stack.Screen name="youtube" />
        <Stack.Screen name="compte" options={{ presentation: "modal" }} />
        <Stack.Screen name="securite" options={{ presentation: "modal" }} />
      </Stack>
      {!S.pseudo ? <Welcome /> : null}
      <Toasts />
    </View>
  );
}

/** Retire l'écran de démarrage une fois l'app dessinée. */
function Splash() {
  useEffect(() => { SplashScreen.hideAsync(); }, []);
  return null;
}

export default function Layout() {
  const [loaded, error] = useFonts({ Onest_400Regular, Onest_500Medium, Onest_600SemiBold, Onest_700Bold, Onest_800ExtraBold });
  return (
    <AppearanceProvider>
      {(ready, scheme) => {
        if ((!loaded && !error) || !ready) return null;
        // La palette du thème va dans C, puis tout l'écran est redessiné (key) : chaque couleur est relue
        applyScheme(scheme);
        return (
          // Les gestes (glisser une ligne pour la supprimer) ont besoin de cette racine
          <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.bg }}>
            <Splash />
            <GameProvider>
              <ThemeProvider value={navTheme(scheme)}>
                <StatusBar style={scheme === "light" ? "dark" : "light"} />
                <Root key={scheme} />
              </ThemeProvider>
            </GameProvider>
          </GestureHandlerRootView>
        );
      }}
    </AppearanceProvider>
  );
}
