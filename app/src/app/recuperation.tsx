// Le code de récupération : un simple secours, pour qui n'a pas relié d'e-mail ou ne peut plus l'ouvrir. On y arrive par un
// lien discret, depuis Ton compte. La connexion normale est dans connexion.tsx.
import { fmtKey, isKey, normKey } from "@dehors/core";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Share, TextInput, View } from "react-native";
import { Screen, useOpen } from "@/components/screen";
import { inputStyle } from "@/components/signin";
import { Button, Card, T } from "@/components/ui";
import { useGame } from "@/lib/game";
import { C } from "@/lib/theme";

export default function Recuperation() {
  const { account, restore } = useGame();
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const open = useOpen();
  const key = account.key && account.ok && !account.lost ? fmtKey(account.key) : null;

  const go = (typed = code) => {
    const k = normKey(typed);
    if (!isKey(k)) return setErr("Le code fait 16 caractères, par exemple ABCD-EFGH-JKMN-PQRS.");
    if (k === account.key) return setErr("C'est le code de ce compte : tu y es déjà.");
    Alert.alert("Ouvrir ce compte ?", "La progression de ce téléphone s'ajoutera à la sienne.", [
      { text: "Annuler", style: "cancel" },
      { text: "Ouvrir", onPress: async () => {
        setBusy(true);
        const r = await restore(k);
        setBusy(false);
        if (r.ok) { if (open.current) router.dismissTo("/"); } else setErr(r.error === "net" ? "Connexion impossible. Vérifie ton réseau et réessaie." : "Ce code ne correspond à aucun compte.");
      } },
    ]);
  };

  return (
    <Screen back sheet title="Code de récupération" automaticallyAdjustKeyboardInsets>
      {key ? (
        <Card style={{ gap: 12 }}>
          <T size={16} color={C.ink2} style={{ lineHeight: 23 }}>
            {account.email ? "Un secours, si tu n'as plus accès à ton e-mail." : "Il ouvre ton compte sur un autre téléphone."} Garde-le pour toi.
          </T>
          <View style={{ backgroundColor: C.s2, borderRadius: 16, paddingVertical: 18, paddingHorizontal: 12, alignItems: "center" }}>
            <T w="bold" size={22} selectable numberOfLines={1} adjustsFontSizeToFit style={{ letterSpacing: 1.5 }}>{key}</T>
          </View>
          <Button kind="dark" label="L'enregistrer ailleurs" icon="share" onPress={() => { Share.share({ message: "Mon code Dehors (à garder pour moi) : " + key }).catch(() => {}); }} />
        </Card>
      ) : null}

      <Card style={{ gap: 12 }}>
        <T w="bold" size={17} accessibilityRole="header">Tu as un autre code ?</T>
        <TextInput value={code} onChangeText={(t) => { setCode(t); setErr(""); }} autoCapitalize="characters" autoCorrect={false} maxLength={24}
          placeholder="ABCD-EFGH-JKMN-PQRS" placeholderTextColor={C.faint} style={inputStyle} accessibilityLabel="Code de récupération" returnKeyType="go" onSubmitEditing={(e) => go(e.nativeEvent.text)} />
        {err ? <T size={15} color={C.err} style={{ lineHeight: 21 }}>{err}</T> : null}
        <Button label={busy ? "Un instant…" : "Ouvrir ce compte"} onPress={() => go()} busy={busy} disabled={!code.trim()} />
      </Card>
    </Screen>
  );
}
