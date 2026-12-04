// Premier lancement : choisir un pseudo, ou retrouver sa progression avec son code.
import { isKey, normKey, pseudoError } from "@dehors/core";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useGame } from "@/lib/game";
import { C, F } from "@/lib/theme";
import { Button, Icon, Press, T } from "./ui";

export const inputStyle = { height: 54, borderRadius: 16, backgroundColor: C.s2, color: C.ink, fontFamily: F.semibold, fontSize: 17, paddingHorizontal: 16 } as const;

export default function Welcome() {
  const { choosePseudo, restore } = useGame();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<"pseudo" | "code">("pseudo");
  const [v, setV] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const go = async () => {
    if (busy) return;
    if (mode === "pseudo") {
      const p = v.trim(), e = pseudoError(p);
      if (e) return setErr(e);
      setBusy(true);
      const r = await choosePseudo(p);
      setBusy(false);
      if (!r.ok) setErr(pseudoError(p, r.error || "net"));
    } else {
      const k = normKey(v);
      if (!isKey(k)) return setErr("Le code fait 16 caractères, par exemple ABCD-EFGH-JKMN-PQRS.");
      setBusy(true);
      const r = await restore(k);
      setBusy(false);
      if (!r.ok) setErr(r.error === "net" ? "Connexion impossible. Vérifie ton réseau et réessaie." : "Ce code ne correspond à aucun compte.");
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ position: "absolute", inset: 0, backgroundColor: C.bg, zIndex: 40, paddingTop: insets.top + 40, paddingBottom: insets.bottom + 20, paddingHorizontal: 24 }}>
      <View style={{ flex: 1, justifyContent: "center", gap: 14 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: C.lemon, alignItems: "center", justifyContent: "center", marginBottom: 8 }}>
          <Icon name="compass" size={38} color={C.on} />
        </View>
        <T w="black" size={40} style={{ letterSpacing: -1 }}>Dehors</T>
        <T size={18} color={C.ink2} style={{ lineHeight: 25 }}>Sors, découvre, collectionne. Chaque ville, chaque lieu célèbre, chaque première fois devient un haut fait.</T>
        <View style={{ height: 18 }} />
        <T w="semibold" size={14} color={C.muted}>{mode === "pseudo" ? "Ton pseudo" : "Ton code de récupération"}</T>
        <TextInput value={v} onChangeText={(t) => { setV(t); setErr(""); }} onSubmitEditing={go} returnKeyType="go" autoFocus
          autoCapitalize={mode === "code" ? "characters" : "words"} autoCorrect={false} maxLength={mode === "code" ? 24 : 20}
          placeholder={mode === "pseudo" ? "Par exemple : Marco" : "ABCD-EFGH-JKMN-PQRS"} placeholderTextColor={C.faint}
          accessibilityLabel={mode === "pseudo" ? "Ton pseudo" : "Ton code de récupération"} style={inputStyle} />
        {err ? <T size={14} color={C.err}>{err}</T> : null}
      </View>
      <Button label={busy ? "Un instant…" : mode === "pseudo" ? "C'est parti" : "Retrouver ma progression"} big onPress={go} disabled={busy} />
      <Press onPress={() => { setMode(mode === "pseudo" ? "code" : "pseudo"); setV(""); setErr(""); }} style={{ alignItems: "center", paddingVertical: 16 }}>
        <T w="semibold" size={15} color={C.ink2}>{mode === "pseudo" ? "J'ai déjà un compte" : "Créer un nouveau compte"}</T>
      </Press>
    </KeyboardAvoidingView>
  );
}
