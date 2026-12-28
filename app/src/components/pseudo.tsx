// Le choix du pseudo, au premier lancement. Ce qui gêne se dit pendant la frappe, avec ce qu'il faut faire ; un pseudo déjà
// pris vient avec trois variantes à toucher. Les règles sont dans @dehors/core (pseudo.ts).
import { cleanPseudo, PSEUDO_MAX, pseudoCheck, pseudoError, pseudoIdeas, pseudoIssue } from "@dehors/core";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, Keyboard, ScrollView, TextInput, View } from "react-native";
import { still } from "@/lib/motion";
import { C } from "@/lib/theme";
import { inputStyle } from "./signin";
import { Button, FADE, Foot, Press, T } from "./ui";

const tell = (t: string) => { if (t) AccessibilityInfo.announceForAccessibility(t); };

/** lead : la phrase sous le titre. taken : l'ancien pseudo, pris par quelqu'un d'autre pendant que l'app était hors ligne.
 *  choose : envoie le pseudo ; renvoie le code de l'erreur, ou null si c'est bon (l'écran disparaît alors). */
export function PseudoStep({ lead, taken = "", choose }: { lead: string; taken?: string; choose: (p: string) => Promise<string | null> }) {
  const [v, setV] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  // Ce que le serveur a refusé, et les variantes du dernier
  const [tried, setTried] = useState<string[]>(taken ? [taken] : []);
  const [ideas, setIdeas] = useState<string[]>(() => pseudoIdeas(taken, [taken]));
  const list = useRef<ComponentRef<typeof ScrollView>>(null);

  const type = (t: string) => {
    const issue = pseudoIssue(t);
    if (issue && issue !== pseudoIssue(v)) tell(issue);
    setV(t);
    setErr("");
    if (!ideas.includes(t)) setIdeas([]);
  };
  const pick = (t: string) => { setV(t); setErr(""); };
  const go = async (typed = v) => {
    if (busy) return;
    if (typed !== v) setV(typed);
    const p = cleanPseudo(typed), no = pseudoCheck(p);
    if (no) { setErr(no); return tell(no); }
    setBusy(true);
    const code = await choose(p);
    if (!code) return;
    setBusy(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    if (code !== "taken") { const e = pseudoError(p, code); setErr(e); return tell(e); }
    const all = [...tried, p], next = pseudoIdeas(p, all);
    setTried(all);
    setIdeas(next);
    const e = "« " + p + " » est déjà pris. " + (next.length ? "Et si tu prenais :" : "Essaie autre chose.");
    setErr(e);
    tell(e + " " + next.join(", "));
  };
  const issue = pseudoIssue(v) || err;
  // Les variantes se voient toujours, même sur un petit iPhone : quand elles arrivent, et une fois que le clavier a pris sa place
  const n = ideas.length;
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidShow", () => { if (n) list.current?.scrollToEnd({ animated: !still() }); });
    return () => sub.remove();
  }, [n]);

  return (
    <>
      {/* Calé en haut : le champ ne bouge pas quand les variantes arrivent */}
      <ScrollView ref={list} contentContainerStyle={{ gap: 14, paddingTop: 12 }} contentInset={{ bottom: FADE }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        onContentSizeChange={() => { if (n) list.current?.scrollToEnd({ animated: false }); }}>
        <T w="black" size={30} style={{ letterSpacing: -0.6, lineHeight: 34 }} accessibilityRole="header">Comment on t&apos;appelle ?</T>
        <T size={16} color={C.muted} style={{ lineHeight: 22 }}>{lead}</T>
        <TextInput value={v} onChangeText={type} onSubmitEditing={(e) => go(e.nativeEvent.text)} submitBehavior="submit" returnKeyType="go" autoFocus
          autoCapitalize="words" autoCorrect={false} maxLength={PSEUDO_MAX} placeholder="Par exemple : Marco" placeholderTextColor={C.faint}
          accessibilityLabel="Ton pseudo" accessibilityHint="Il sera public : évite ton nom de famille" style={inputStyle} />
        {/* Une seule ligne d'aide, toujours à la même place : le conseil, ou ce qui gêne */}
        <T size={15} color={issue ? C.err : C.muted} style={{ lineHeight: 21 }}>{issue || "Il sera public : évite ton nom de famille."}</T>
        {ideas.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {ideas.map((t) => (
              <Press key={t} onPress={() => pick(t)} accessibilityRole="button" accessibilityState={{ selected: v === t }}
                style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 16, borderRadius: 22, backgroundColor: v === t ? C.accent : C.s2 }}>
                <T w="semibold" size={15} color={v === t ? C.on : C.ink}>{t}</T>
              </Press>
            ))}
          </View>
        ) : null}
      </ScrollView>
      <Foot><Button label={busy ? "Un instant…" : "C'est parti"} big onPress={() => go()} busy={busy} /></Foot>
    </>
  );
}
