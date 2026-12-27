// Supprimer son compte, pour toujours (Apple l'exige dans l'app : règle 5.1.1(v)). L'écran dit d'abord ce qui sera effacé,
// avec les vrais chiffres. Puis un seul bouton, rouge, et une seule confirmation : c'est ce qui ne se rattrape pas.
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Alert, Linking, View } from "react-native";
import { Screen } from "@/components/screen";
import { Button, Card, Icon, T } from "@/components/ui";
import { useGame } from "@/lib/game";
import { useSouvenirs } from "@/lib/photo";
import { SITE } from "@/lib/share";
import { C } from "@/lib/theme";

/** Une chose qui sera effacée. VoiceOver la lit d'un bloc. */
function Row({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <View accessible style={{ flexDirection: "row", gap: 14 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.s2, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={20} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T w="bold" size={16}>{title}</T>
        <T size={16} color={C.ink2} style={{ lineHeight: 22 }}>{text}</T>
      </View>
    </View>
  );
}

const some = (n: number, one: string, many: string) => n.toLocaleString("fr-FR") + " " + (n > 1 ? many : one);

export default function Supprimer() {
  const { account, youtube, T: tot, deleteAccount, reopen, say } = useGame();
  const photos = Object.values(useSouvenirs()).filter((s) => s.file).length;
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  // On peut fermer l'écran pendant que le serveur réfléchit : dans ce cas, un échec s'annonce ailleurs
  const open = useRef(true);
  useEffect(() => { open.current = true; return () => { open.current = false; }; }, []);
  const ties = [account.email ? "ton e-mail" : "", youtube ? "ta chaîne YouTube" : ""].filter(Boolean).join(" et ");

  const go = async () => {
    setBusy(true);
    const r = await deleteAccount(() => router.dismissTo("/"));
    if (r.ok) return; // l'écran de fin a déjà pris la place
    setBusy(false);
    if (r.error === "net") {
      if (!open.current) return say("Suppression pas terminée : le serveur n'a pas répondu.", true);
      const m = "Le serveur n'a pas répondu. Vérifie ton réseau, puis réessaie.";
      setErr(m);
      AccessibilityInfo.announceForAccessibility(m);
    } else if (r.error === "subscription") {
      Alert.alert("Arrête d'abord Dehors+", "Ton abonnement est encore en cours. Résilie-le sur le site, dans ton profil, puis reviens ici.", [
        { text: "Plus tard", style: "cancel" },
        { text: "Ouvrir le site", onPress: () => { Linking.openURL(SITE).catch(() => {}); } },
      ]);
    }
  };

  const ask = () => {
    setErr("");
    Alert.alert("Supprimer ton compte ?", account.lost ? "Tout sera effacé de ce téléphone, pour toujours." : "Tout sera effacé pour toujours, en ligne et sur ce téléphone.", [
      { text: "Annuler", style: "cancel" },
      { text: "Supprimer", style: "destructive", onPress: go },
    ]);
  };

  // Le compte n'existe déjà plus en ligne (LostAccount, dans _layout.tsx) : on peut encore changer d'avis
  const keep = async () => {
    setSaving(true);
    await reopen();
    if (open.current) router.back();
  };

  return (
    <Screen back sheet title="Supprimer mon compte">
      <Card style={{ gap: 18 }}>
        <T w="bold" size={18} accessibilityRole="header">Ce qui sera effacé</T>
        <Row icon="trophy" title={tot.got ? some(tot.got, "haut fait", "hauts faits") + " et " + some(tot.pts, "point", "points") : "Ta progression"}
          text="Avec ta série, ta liste de rêves et ta place au classement." />
        <Row icon="user" title="Ton pseudo et ton profil"
          text={account.lost ? "Ton code de récupération ne marche déjà plus." : "Ton code de récupération ne marchera plus." + (ties ? " On oublie aussi " + ties + "." : "")} />
        {photos ? <Row icon="camera" title={photos > 1 ? "Tes " + photos + " photos souvenirs" : "Ta photo souvenir"}
          text={photos > 1 ? "Elles n'existent que sur ce téléphone." : "Elle n'existe que sur ce téléphone."} /> : null}
        {account.admin ? <Row icon="lock" title="Tes droits d'administration" text="Ce compte gère Dehors. Sans lui, tu ne pourras plus." /> : null}
      </Card>

      <View style={{ gap: 12, paddingHorizontal: 4 }}>
        <T size={16} style={{ lineHeight: 23 }}>C&apos;est définitif : on ne pourra rien retrouver.</T>
        {account.lost ? null : <T size={16} color={C.ink2} style={{ lineHeight: 23 }}>Tu veux seulement changer de compte ? Reviens en arrière et choisis « Se déconnecter » : rien ne sera effacé.</T>}
      </View>
      {account.lost ? <Button kind="dark" label="Garder plutôt ma progression" busy={saving} disabled={busy} onPress={keep} /> : null}

      <View style={{ gap: 12, marginTop: 12 }}>
        <Button kind="danger" big icon="trash" label={busy ? "Suppression…" : "Supprimer mon compte"} busy={busy} disabled={saving} onPress={ask} />
        {err ? <T size={16} color={C.err} style={{ lineHeight: 22, textAlign: "center" }}>{err}</T> : null}
      </View>
    </Screen>
  );
}
