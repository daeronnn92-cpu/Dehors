import { Onest_400Regular, Onest_500Medium, Onest_600SemiBold, Onest_700Bold, Onest_800ExtraBold, useFonts } from "@expo-google-fonts/onest";
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { Alert, AppState, Keyboard, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { FirstParty } from "@/components/first";
import { Toasts } from "@/components/toasts";
import { Letters } from "@/components/ui";
import { WhySheet } from "@/components/why";
import { GameProvider, useGame } from "@/lib/game";
import { AppearanceProvider } from "@/lib/appearance";
import { askToSave } from "@/lib/offer";
import { loadToSee } from "@/lib/report";
import { applyScheme, C, type Scheme } from "@/lib/theme";
import Welcome from "@/components/welcome";

SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ fade: true, duration: 220 });

/** Un écran qui s'arrête sur une erreur : expo-router montre celui-ci à la place. */
export { Oops as ErrorBoundary } from "@/components/oops";

/** Le thème de la navigation, d'après la palette en place dans C. */
const navTheme = (s: Scheme) => {
  const base = s === "light" ? DefaultTheme : DarkTheme;
  return { ...base, colors: { ...base.colors, background: C.bg, card: C.bg, primary: C.tint, text: C.ink, border: C.line } };
};

/** Le serveur ne retrouve plus ce compte : supprimé ou déconnecté depuis un autre appareil. C'est au joueur de choisir : on
 *  ne le recrée pas en cachette, et on n'efface rien sans son accord. */
function LostAccount() {
  const { S, account, reopen } = useGame();
  useEffect(() => {
    if (!account.lost || !S.pseudo) return; // sans pseudo, l'écran d'accueil s'en occupe déjà
    const erase = { text: "Tout effacer", style: "destructive" as const, onPress: () => router.navigate("/supprimer") };
    if (account.email)
      return Alert.alert("On ne retrouve plus ton compte", "Il a peut-être été déconnecté ou supprimé depuis un autre appareil. Ta progression est encore sur ce téléphone.", [
        { text: "Me reconnecter", isPreferred: true, onPress: () => router.navigate("/connexion") },
        { text: "Continuer avec un nouveau compte", onPress: () => { reopen(); } },
        erase,
      ]);
    Alert.alert("On ne retrouve plus ton compte", "Il a peut-être été supprimé depuis un autre appareil. Ta progression est encore sur ce téléphone.\n\nSi tu la gardes, Dehors te crée un nouveau compte.", [
      { text: "Garder ma progression", isPreferred: true, onPress: () => { reopen(); } },
      erase,
    ]);
  }, [account.lost]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** Après le tout premier haut fait, on ne demande rien pendant dix minutes. */
const FIRST_CALM = 10 * 60000;

/** « Enregistre ta progression », proposé au bon moment : après le 5e haut fait, une fois les annonces passées, puis de loin
 *  en loin (secureWhy, dans @dehors/core). Seulement depuis un onglet, jamais par-dessus autre chose. */
function SaveOffer() {
  const { S, account, reachable, T: tot, R, toasts, locating } = useGame();
  // Hors ligne, le code ne pourrait pas arriver : on attend (trouble ; reachable, dès le premier échec). seen : l'e-mail a pu être
  // ajouté sur un autre téléphone, le serveur doit d'abord l'avoir dit
  const calm = useSegments()[0] === "(tabs)" && !!S.pseudo && account.ok && account.seen && !account.email && !account.lost && !account.trouble && !toasts.length && !locating;
  const got = tot.got, rank = R.i;
  // Pas dans les premières minutes : on vient à peine de découvrir l'app
  const since = Math.min(...Object.values(S.unlocked).map((u) => u.at));
  useEffect(() => {
    if (!calm || got < 5 || Date.now() - since < FIRST_CALM) return;
    const t = setTimeout(async () => {
      if (AppState.currentState !== "active" || Keyboard.isVisible() || !reachable()) return;
      const why = await askToSave(got, rank);
      if (why) router.push({ pathname: "/connexion", params: { why } });
    }, 1500);
    return () => clearTimeout(t);
  }, [calm, got, rank, since, reachable]);
  return null;
}

/** Administrateurs : les lieux signalés, relus à chaque retour dans l'app. Leur nombre est sur l'onglet Profil. */
function ToSee() {
  const { account } = useGame(), key = account.admin ? account.key : null;
  useEffect(() => {
    if (!key) return;
    loadToSee(key);
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") loadToSee(key); });
    return () => sub.remove();
  }, [key]);
  return null;
}

function Root({ scheme }: { scheme: Scheme }) {
  const { ready, S, bye, first } = useGame();
  if (!ready) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* statusBarStyle : sans lui, l'heure en haut suit le téléphone et disparaît quand l'app a l'autre thème */}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg }, statusBarStyle: scheme === "light" ? "dark" : "light" }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="fiche/[id]" />
        <Stack.Screen name="autour" />
        <Stack.Screen name="classement" />
        <Stack.Screen name="liste" />
        <Stack.Screen name="collection" />
        <Stack.Screen name="souvenirs" />
        <Stack.Screen name="youtube" />
        <Stack.Screen name="apropos" />
        <Stack.Screen name="licences" />
        <Stack.Screen name="signalements" />
        <Stack.Screen name="compte" options={{ presentation: "modal" }} />
        <Stack.Screen name="connexion" options={{ presentation: "modal" }} />
        <Stack.Screen name="recuperation" options={{ presentation: "modal" }} />
        <Stack.Screen name="supprimer" options={{ presentation: "modal" }} />
        <Stack.Screen name="signaler" options={{ presentation: "modal" }} />
      </Stack>
      <Curtain />
      {(!S.pseudo || bye) && !first.length ? <Welcome /> : null}
      <FirstParty />
      <LostAccount />
      <SaveOffer />
      <ToSee />
      <WhySheet />
      <Toasts />
    </View>
  );
}

/** La palette du thème et la couleur du profil vont dans C, puis tout est redessiné (key) : chaque couleur est relue. */
function Themed({ scheme }: { scheme: Scheme }) {
  const { publicMe } = useGame();
  const color = publicMe().color;
  applyScheme(scheme, color);
  return (
    <ThemeProvider value={navTheme(scheme)}>
      <StatusBar style={scheme === "light" ? "dark" : "light"} />
      <Root key={scheme + color} scheme={scheme} />
    </ThemeProvider>
  );
}

/** Retire l'écran de démarrage quand la page est dessinée, pas avant : on passe de la médaille à l'accueil, sans page vide entre
 *  les deux. (Si un écran s'arrête sur une erreur, c'est oops.tsx qui le retire.) */
function Curtain() {
  useEffect(() => {
    const f = requestAnimationFrame(() => { SplashScreen.hideAsync().catch(() => {}); });
    return () => cancelAnimationFrame(f);
  }, []);
  return null;
}

export default function Layout() {
  const [loaded, error] = useFonts({ Onest_400Regular, Onest_500Medium, Onest_600SemiBold, Onest_700Bold, Onest_800ExtraBold });
  return (
    <AppearanceProvider>
      {(ready, scheme) => {
        if ((!loaded && !error) || !ready) return null;
        applyScheme(scheme);
        return (
          // Les gestes (glisser une ligne pour la supprimer) ont besoin de cette racine
          <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.bg }}>
            <GameProvider>
              <Letters>
                <Themed scheme={scheme} />
              </Letters>
            </GameProvider>
          </GestureHandlerRootView>
        );
      }}
    </AppearanceProvider>
  );
}
