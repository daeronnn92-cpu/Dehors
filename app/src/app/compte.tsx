// Ton compte : l'adresse qui l'ouvre, se déconnecter, et tout en bas, le supprimer. Sans adresse, un seul bouton pour en
// ajouter une. Le code de récupération n'est plus qu'un secours, derrière un lien discret.
import { router } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";
import { Screen } from "@/components/screen";
import { Button, Card, Icon, Press, SetIcon, SetRow, T } from "@/components/ui";
import { useGame } from "@/lib/game";
import { useGoogle } from "@/lib/signin";
import { C } from "@/lib/theme";

const PHOTOS = "\n\nTes photos souvenirs restent sur ce téléphone.";

export default function Compte() {
  const { account, reopen, signOut, say } = useGame();
  const [busy, setBusy] = useState(false);
  useGoogle(); // demandé un écran plus tôt : le bouton Google ne surgit pas après coup

  const go = async () => {
    setBusy(true);
    const r = await signOut(() => router.dismissTo("/"));
    setBusy(false);
    if (!r.ok) say("Ta progression n'est pas encore enregistrée en ligne : tu restes connecté. Vérifie ton réseau et réessaie.", true);
  };
  const leave = () => {
    if (account.email)
      return Alert.alert("Te déconnecter ?", "Ta progression reste en ligne. Pour revenir, touche « J'ai déjà un compte » et entre ton adresse, " + account.email + "." + PHOTOS, [
        { text: "Annuler", style: "cancel" },
        { text: "Me déconnecter", style: "destructive", onPress: go },
      ]);
    // Sans adresse, on ne pourrait plus revenir : on propose d'abord d'en ajouter une
    Alert.alert("Ajoute d'abord ton e-mail", "Sans lui, tu ne pourras pas revenir sur ce compte, sauf avec ton code de récupération." + PHOTOS, [
      { text: "Ajouter mon e-mail", isPreferred: true, onPress: () => router.push("/connexion") },
      { text: "Me déconnecter quand même", style: "destructive", onPress: go },
      { text: "Annuler", style: "cancel" },
    ]);
  };
  const keep = async () => { setBusy(true); await reopen(); setBusy(false); };

  return (
    <Screen back sheet title="Ton compte">
      {account.lost ? (
        <Card style={{ gap: 12 }}>
          <T w="bold" size={19} accessibilityRole="header">On ne retrouve plus ton compte</T>
          <T size={16} color={C.ink2} style={{ lineHeight: 23 }}>Ta progression est toujours sur ce téléphone. Reconnecte-toi, ou continue avec un nouveau compte.</T>
          <Button label="Me reconnecter" icon="mail" onPress={() => router.push("/connexion")} disabled={busy} />
          <Button kind="dark" label="Continuer avec un nouveau compte" onPress={keep} busy={busy} />
        </Card>
      ) : account.email ? (
        <Card style={{ gap: 14 }}>
          <View accessible style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <SetIcon name="mail" />
            <View style={{ flex: 1, gap: 2 }}>
              <T w="bold" size={17}>Ta progression est enregistrée</T>
              <T size={15} color={C.muted} numberOfLines={1}>{account.email}</T>
            </View>
          </View>
          <T size={16} color={C.ink2} style={{ lineHeight: 23 }}>Nouveau téléphone ? Touche « J&apos;ai déjà un compte », entre cette adresse, et tu retrouves tout.</T>
        </Card>
      ) : account.ok ? (
        <Card style={{ gap: 12 }}>
          <T w="bold" size={19} accessibilityRole="header">Enregistre ta progression</T>
          <T size={16} color={C.ink2} style={{ lineHeight: 23 }}>Ajoute ton e-mail, sans mot de passe : tu retrouves tout, même si tu changes de téléphone.</T>
          <Button label="Ajouter mon e-mail" icon="mail" onPress={() => router.push("/connexion")} />
        </Card>
      ) : (
        <Card><T size={16} color={C.ink2} style={{ lineHeight: 23 }}>Ton compte se crée dès que tu es connecté à Internet.</T></Card>
      )}

      {account.ok && !account.lost ? (
        <Card pad={4} style={{ paddingHorizontal: 16 }}>
          <SetRow icon="leave" label="Se déconnecter" detail={busy ? "Un instant…" : ""} onPress={leave} last />
        </Card>
      ) : null}

      <Press onPress={() => router.push("/recuperation")} accessibilityRole="button" style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}>
        <T w="semibold" size={15} color={C.muted}>Code de récupération</T>
      </Press>

      {/* Tout en bas, discret et loin des autres boutons : facile à trouver, difficile à toucher par erreur */}
      <Press onPress={() => router.push("/supprimer")} accessibilityRole="button"
        style={{ minHeight: 48, marginTop: 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
        <Icon name="trash" size={19} color={C.err} />
        <T w="semibold" size={16} color={C.err}>Supprimer mon compte</T>
      </Press>
    </Screen>
  );
}
