import { Onest_400Regular, Onest_500Medium, Onest_600SemiBold, Onest_700Bold, Onest_800ExtraBold, useFonts } from "@expo-google-fonts/onest";
import { DarkTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Toasts } from "@/components/rows";
import { GameProvider, useGame } from "@/lib/game";
import { C } from "@/lib/theme";
import Welcome from "@/components/welcome";

SplashScreen.preventAutoHideAsync();

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: C.bg, card: C.bg, primary: C.lemon, text: C.ink, border: C.line } };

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

export default function Layout() {
  const [loaded, error] = useFonts({ Onest_400Regular, Onest_500Medium, Onest_600SemiBold, Onest_700Bold, Onest_800ExtraBold });
  useEffect(() => { if (loaded || error) SplashScreen.hideAsync(); }, [loaded, error]);
  if (!loaded && !error) return null;
  return (
    // Les gestes (glisser une ligne pour la supprimer) ont besoin de cette racine
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.bg }}>
      <ThemeProvider value={theme}>
        <StatusBar style="light" />
        <GameProvider>
          <Root />
        </GameProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
