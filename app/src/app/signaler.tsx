// « Signaler un problème » sur un lieu, depuis sa fiche : une raison, un détail si l'on veut, et c'est envoyé. Ni position ni
// pseudo : seulement le lieu et ce qu'on en dit. Sans réseau, le signalement attend et part tout seul (lib/report.ts).
import { canReport, missOf, reportReady, reportWhys, REPORT_NOTE } from "@dehors/core";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { AccessibilityInfo, Linking, TextInput, View } from "react-native";
import { AboveKeyboard, Screen, useOpen } from "@/components/screen";
import { inputStyle } from "@/components/signin";
import { Button, Card, Icon, Press, SetIcon, T } from "@/components/ui";
import { useGame } from "@/lib/game";
import { useReported } from "@/lib/report";
import { C } from "@/lib/theme";
import { useAccess } from "@/lib/where";

export default function Signaler() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const { byId, ctx, report, say } = useGame();
  // Déjà signalé : on retrouve ce qu'on avait dit, pour le corriger ou le compléter
  const before = useReported(id, ctx.now);
  const [why, setWhy] = useState<string | null>(before?.why || null);
  const [note, setNote] = useState(before?.note || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const open = useOpen();
  const access = useAccess();
  const a = byId[id], whys = reportWhys(id);
  // « Il ne se débloque pas » alors que l'iPhone cache la position : la réponse est déjà là
  const miss = why === "rien" && (access === "denied" || access === "off" || (access === "coarse" && !id.startsWith("ville:"))) ? missOf(access) : null;

  const send = async () => {
    if (!why || busy) return;
    setBusy(true);
    setErr("");
    const [r] = await Promise.all([report(id, why, note), new Promise((f) => setTimeout(f, 400))]);
    setBusy(false);
    if (r === "limit") {
      const m = "Tu as déjà signalé beaucoup de lieux aujourd'hui. Reviens demain pour celui-ci.";
      if (!open.current) return say(m, true);
      setErr(m);
      return AccessibilityInfo.announceForAccessibility(m);
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    // Les annonces passent sous cette feuille : la refermer d'abord, si ce n'est pas déjà fait
    const shut = open.current;
    if (shut) router.back();
    setTimeout(() => say(why === "danger" ? "Merci. N'y va pas : aucun haut fait ne vaut un risque." : r === "ok" ? "Merci ! On va regarder ce lieu." : "Merci ! Ça partira tout seul dès que tu auras du réseau."), shut ? 450 : 0);
  };

  return (
    <Screen back sheet title="Signaler un problème" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive">
      {!a || !canReport(id) ? <T size={16} color={C.muted}>Ce lieu n&apos;est plus disponible.</T> : (
        <>
          <T size={16} color={C.muted} numberOfLines={2}>{a.title}</T>
          <Card pad={4} style={{ paddingHorizontal: 16 }}>
            <View accessibilityRole="radiogroup">
              {whys.map((w, i) => {
                const on = w.k === why;
                return (
                  <Press key={w.k} onPress={() => { setWhy(w.k); setErr(""); }} accessibilityRole="radio" accessibilityState={{ checked: on }}
                    style={{ minHeight: 54, paddingVertical: 8, flexDirection: "row", alignItems: "center", gap: 14, borderBottomWidth: i === whys.length - 1 ? 0 : 1, borderBottomColor: C.line }}>
                    <SetIcon name={w.icon} off={on ? undefined : C.muted} />
                    <T w="semibold" size={16} style={{ flex: 1 }}>{w.label}</T>
                    {on ? <Icon name="check" size={20} color={C.tint} stroke={2.8} /> : null}
                  </Press>
                );
              })}
            </View>
          </Card>
          {miss ? (
            <Card style={{ gap: 6 }}>
              <T size={15} color={C.ink2} style={{ lineHeight: 21 }}>{miss.text}</T>
              {miss.settings ? (
                <Press onPress={() => { Linking.openSettings().catch(() => {}); }} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center" }}>
                  <T w="semibold" size={15} color={C.tint}>Ouvrir les Réglages</T>
                </Press>
              ) : null}
            </Card>
          ) : null}
          <AboveKeyboard>
          <TextInput value={note} onChangeText={setNote} maxLength={REPORT_NOTE} multiline placeholder={why === "autre" ? "Dis-nous en quelques mots" : "Un détail à ajouter ?"} placeholderTextColor={C.faint}
            accessibilityLabel={why === "autre" ? "Dis-nous en quelques mots" : "Un détail, si tu veux"} style={[inputStyle, { height: undefined, minHeight: 92, paddingTop: 14, paddingBottom: 14, textAlignVertical: "top" }]} />
          <Button big label={busy ? "Un instant…" : "Envoyer"} onPress={send} busy={busy} disabled={!busy && !reportReady(why, note)} />
          {err ? <T size={16} color={C.err} style={{ lineHeight: 22 }}>{err}</T> : null}
          </AboveKeyboard>
        </>
      )}
    </Screen>
  );
}
