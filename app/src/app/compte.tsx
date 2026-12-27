// Ton compte : le code de récupération pour retrouver ta progression sur un autre téléphone.
import { fmtKey, isKey, normKey } from "@dehors/core";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Share, TextInput, View } from "react-native";
import { Screen } from "@/components/screen";
import { Button, Card, Icon, Press, T } from "@/components/ui";
import { inputStyle } from "@/components/welcome";
import { useGame } from "@/lib/game";
import { C } from "@/lib/theme";

export default function Compte() {
  const { account, restore, signOut, say } = useGame();
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const key = account.key && account.ok ? fmtKey(account.key) : null;

  const go = () => {
    const k = normKey(code);
    if (!isKey(k)) return setErr("Le code fait 16 caractères, par exemple ABCD-EFGH-JKMN-PQRS.");
    Alert.alert("Retrouver cette progression ?", "Elle sera fusionnée avec celle de ce téléphone.", [
      { text: "Annuler", style: "cancel" },
      { text: "Oui", onPress: async () => {
        setBusy(true);
        const r = await restore(k);
        setBusy(false);
        if (r.ok) router.back();
        else setErr(r.error === "net" ? "Connexion impossible. Vérifie ton réseau et réessaie." : "Ce code ne correspond à aucun compte.");
      } },
    ]);
  };

  const share = () => Share.share({ message: "Mon code Dehors (à garder pour moi) : " + key }).catch(() => {});

  const leave = () => {
    Alert.alert("Te déconnecter ?", "As-tu bien noté ton code de récupération ? Sans lui, tu ne pourras pas revenir sur ce compte.\n\nTa progression reste en ligne. Tes photos souvenirs restent sur ce téléphone.", [
      { text: "Annuler", style: "cancel" },
      { text: "Garder mon code", onPress: share },
      { text: "Me déconnecter", style: "destructive", onPress: async () => {
        setLeaving(true);
        const r = await signOut(() => router.dismissTo("/"));
        setLeaving(false);
        if (!r.ok) say("Ta progression n'est pas encore enregistrée en ligne : tu restes connecté. Vérifie ton réseau et réessaie.", true);
      } },
    ]);
  };

  return (
    <Screen back sheet title="Ton compte" keyboardShouldPersistTaps="handled">
      <Card style={{ gap: 12 }}>
        <T w="bold" size={17}>Ton code de récupération</T>
        <T size={14} color={C.ink2} style={{ lineHeight: 20 }}>Garde-le précieusement : il permet de retrouver ta progression sur un autre téléphone. Ne le donne à personne.</T>
        {key ? (
          <>
            <View style={{ backgroundColor: C.s2, borderRadius: 16, paddingVertical: 18, alignItems: "center" }}>
              <T w="bold" size={22} selectable style={{ letterSpacing: 1.5 }}>{key}</T>
            </View>
            <Button kind="dark" label="L'enregistrer ailleurs" icon="share" onPress={share} />
          </>
        ) : <T size={14} color={C.muted}>Ton compte se crée dès que tu es connecté à Internet.</T>}
        {account.email ? <T size={13} color={C.muted}>Compte relié à {account.email}.</T>
          : account.ok ? <Button kind="dark" label="Sécuriser avec mon e-mail" icon="lock" onPress={() => router.push("/securite")} /> : null}
      </Card>

      <Card style={{ gap: 12 }}>
        <T w="bold" size={17}>Retrouver une progression</T>
        <T size={14} color={C.ink2}>Tu as déjà joué sur un autre téléphone ? Tape son code ici.</T>
        <TextInput value={code} onChangeText={(t) => { setCode(t); setErr(""); }} autoCapitalize="characters" autoCorrect={false} maxLength={24}
          placeholder="ABCD-EFGH-JKMN-PQRS" placeholderTextColor={C.faint} style={inputStyle} accessibilityLabel="Code de récupération" onSubmitEditing={go} />
        {err ? <T size={14} color={C.err}>{err}</T> : null}
        <Button label={busy ? "Un instant…" : "Retrouver"} onPress={go} busy={busy} disabled={!code} />
      </Card>

      {key ? (
        <Card style={{ gap: 12 }}>
          <T w="bold" size={17}>Changer de compte</T>
          <T size={14} color={C.ink2} style={{ lineHeight: 20 }}>Déconnecte-toi d&apos;abord, puis entre l&apos;autre code : les deux progressions ne se mélangent pas.</T>
          <Button kind="dark" label={leaving ? "Un instant…" : "Se déconnecter"} onPress={leave} busy={leaving} disabled={busy} />
        </Card>
      ) : null}

      {/* Tout en bas, discret et loin des autres boutons : facile à trouver, difficile à toucher par erreur */}
      <Press onPress={() => router.push("/supprimer")} accessibilityRole="button"
        style={{ minHeight: 48, marginTop: 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
        <Icon name="trash" size={19} color={C.err} />
        <T w="semibold" size={16} color={C.err}>Supprimer mon compte</T>
      </Press>
    </Screen>
  );
}
