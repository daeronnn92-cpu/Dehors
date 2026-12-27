// Ton compte : ce qui est enregistré en ligne (ou ce qui l'empêche), l'adresse qui ouvre le compte, se déconnecter, et tout en
// bas, le supprimer. Un seul bouton principal à la fois : réessayer, sinon ajouter une adresse. Le code de récupération n'est
// plus qu'un secours, derrière un lien discret.
import { wonWhen } from "@dehors/core";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Alert, Linking, View } from "react-native";
import { Screen } from "@/components/screen";
import { Button, Card, Icon, Press, SetIcon, SetRow, T, useLarge } from "@/components/ui";
import { CONTACT, writeUs } from "@/lib/contact";
import { useGame, type SaveTrouble } from "@/lib/game";
import { useGoogle } from "@/lib/signin";
import { C } from "@/lib/theme";

const PHOTOS = "\n\nTes photos souvenirs restent sur ce téléphone.";

/** Ce qui attend d'être enregistré en ligne : pourquoi, ce que ça change (rien n'est perdu), et quoi faire si ça dure (again). */
const WAIT: Record<SaveTrouble, { title: string; text: string; again: string }> = {
  net: { title: "Ta progression attend le réseau", text: "Rien n'est perdu : tout est gardé sur ce téléphone, et partira tout seul dès que tu auras du réseau.",
    again: "Toujours pas de réponse. Regarde si le Wi-Fi ou les données cellulaires sont activés, aussi pour Dehors. Si oui, réessaie plus tard." },
  server: { title: "Ta progression attend le serveur", text: "Dehors a un souci de son côté. Rien n'est perdu : tout est gardé sur ce téléphone, et partira tout seul dès que ça remarche.",
    again: "Toujours pas de réponse. Réessaie dans quelques minutes." },
  refused: { title: "Ta progression ne s'enregistre plus en ligne", text: "Rien n'est perdu : tout est sur ce téléphone. En attendant, garde l'app et ne te déconnecte pas.",
    again: "Toujours en panne. Dehors réessaiera à chaque ouverture." },
};
const lower = (t: string) => t[0].toLowerCase() + t.slice(1);

/** Une icône, un titre et une ligne plus petite. Avec les plus grandes lettres, l'icône passe au-dessus. */
function Line({ icon, off, title, text, one }: { icon: string; off?: string; title: string; text?: string; one?: boolean }) {
  const large = useLarge();
  return (
    <View accessible style={large ? { gap: 10 } : { flexDirection: "row", alignItems: "center", gap: 14 }}>
      <SetIcon name={icon} off={off} />
      <View style={{ flex: large ? undefined : 1, gap: 2 }}>
        <T w="bold" size={17} numberOfLines={one && !large ? 1 : undefined}>{title}</T>
        {text ? <T size={15} color={C.muted}>{text}</T> : null}
      </View>
    </View>
  );
}

/** L'état de la sauvegarde en ligne. Les annonces du haut passent sous cette feuille : ici, tout se dit sur place. */
function Online() {
  const { S, account, savedAt, saveNow, ctx } = useGame();
  const [busy, setBusy] = useState(false);
  const [miss, setMiss] = useState(false);
  const { trouble } = account, at = savedAt(), when = at ? lower(wonWhen(at, Math.max(at, ctx.now))) : "";
  // Le réseau est peut-être déjà revenu : on regarde en ouvrant l'écran, sans attendre le prochain essai
  useEffect(() => { if (trouble) saveNow(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const retry = async () => {
    setBusy(true);
    setMiss(false);
    // Sans réseau, l'échec est immédiat : on laisse voir que l'app a vraiment essayé
    const [ok] = await Promise.all([saveNow(), new Promise((r) => setTimeout(r, 600))]);
    setBusy(false);
    setMiss(!ok);
    Haptics.notificationAsync(ok ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {});
    AccessibilityInfo.announceForAccessibility(ok ? "C'est bon, tout est enregistré en ligne." : WAIT[trouble || "net"].again);
  };
  if (!trouble) return <Line icon="cloud" title="Ta progression est en ligne" text={when && "Enregistrée " + when} />;
  const w = WAIT[trouble], bad = trouble === "refused";
  return (
    <>
      <Line icon={bad ? "alert" : "cloudoff"} off={bad ? C.err : C.ink} title={w.title} text={when && "Dernier envoi : " + when} />
      <T size={16} color={C.ink2} style={{ lineHeight: 23 }}>{w.text}</T>
      <Button label={busy ? "Un instant…" : "Réessayer"} onPress={retry} busy={busy} />
      {miss ? <T size={16} color={C.err} style={{ lineHeight: 22 }}>{w.again}</T> : null}
      {miss && trouble === "net" ? (
        <Press onPress={() => { Linking.openSettings().catch(() => {}); }} accessibilityRole="button" style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}>
          <T w="semibold" size={16} color={C.tint}>Ouvrir les Réglages</T>
        </Press>
      ) : null}
      {miss && bad && CONTACT ? (
        <Press onPress={() => writeUs(S.pseudo, "Sauvegarde en panne")} accessibilityRole="button" style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}>
          <T w="semibold" size={16} color={C.tint}>Nous écrire</T>
        </Press>
      ) : null}
    </>
  );
}

export default function Compte() {
  const { account, reopen, saveNow, signOut } = useGame();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useGoogle(); // demandé un écran plus tôt : le bouton Google ne surgit pas après coup

  const stay = (why: SaveTrouble) => {
    const m = "Pas encore : ta progression n'est pas toute en ligne, et te déconnecter l'effacerait d'ici. Réessaie " + (why === "net" ? "avec du réseau." : "plus tard.");
    setErr(m);
    AccessibilityInfo.announceForAccessibility(m);
  };
  const go = async () => {
    setBusy(true);
    const r = await signOut(() => router.dismissTo("/"));
    setBusy(false);
    if (!r.ok) stay(r.error || "net");
  };
  const leave = async () => {
    if (busy) return;
    setErr("");
    // Ce qui attend part d'abord
    if (account.trouble) {
      setBusy(true);
      const ok = await saveNow();
      setBusy(false);
      if (!ok) return stay(account.trouble);
    }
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
      ) : account.ok || account.trouble ? (
        <Card style={{ gap: 14 }}><Online /></Card>
      ) : (
        <Card><T size={16} color={C.ink2} style={{ lineHeight: 23 }}>Ton compte se crée tout seul dès que tu as du réseau.</T></Card>
      )}

      {account.lost || !account.ok ? null : account.email ? (
        <Card style={{ gap: 14 }}>
          <Line icon="mail" title={account.email} one />
          <T size={16} color={C.ink2} style={{ lineHeight: 23 }}>Nouveau téléphone ? Touche « J&apos;ai déjà un compte », entre cette adresse, et tu retrouves tout.</T>
        </Card>
      ) : account.trouble ? null : (
        <Card style={{ gap: 12 }}>
          <T w="bold" size={19} accessibilityRole="header">Retrouve ta progression partout</T>
          <T size={16} color={C.ink2} style={{ lineHeight: 23 }}>Ajoute ton e-mail, sans mot de passe : tu retrouves tout, même si tu changes de téléphone.</T>
          <Button label="Ajouter mon e-mail" icon="mail" onPress={() => router.push("/connexion")} />
        </Card>
      )}

      {account.ok && !account.lost ? (
        <View style={{ gap: 10 }}>
          <Card pad={4} style={{ paddingHorizontal: 16 }}>
            <SetRow icon="leave" label="Se déconnecter" detail={busy ? "Un instant…" : ""} onPress={leave} last />
          </Card>
          {err ? <T size={16} color={C.err} style={{ lineHeight: 22, paddingHorizontal: 4 }}>{err}</T> : null}
        </View>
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
