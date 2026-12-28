// Une ligne de haut fait (médaille, titre, détail, points), et de quoi ouvrir une fiche ou une collection.
import { fmt, fmtDist, spoken, ytNeed, type Achievement } from "@dehors/core";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { View } from "react-native";
import { useGame } from "@/lib/game";
import { C } from "@/lib/theme";
import { useSwiped } from "./swipe";
import { Bar, Icon, Medal, Press, T, useLarge } from "./ui";

export const openFiche = (id: string) => router.push({ pathname: "/fiche/[id]", params: { id } });
/** La collection d'une ville, ouverte sur un album (k) ou sur tout. */
export const openCollection = (city: string, k?: string) => router.push({ pathname: "/collection", params: k ? { city, k } : { city } });
/** Une collection par thème (Stades de légende, Saveurs de France…). */
export const openTheme = (theme: string) => router.push({ pathname: "/collection", params: { theme } });

/** `where` remplace la distance à droite (« 8 min à pied », « Ce soir »). `onLongPress` : se valide sur l'honneur, et la ligne le dit.
 *  `onDelete` : action « Supprimer » pour VoiceOver. */
export function AchRow({ a, dist, where, last, sub, onLongPress, prog, onDelete }: { a: Achievement; dist?: number; where?: string; last?: boolean; sub?: string; onLongPress?: () => void; prog?: [number, number] | null; onDelete?: () => void }) {
  const { S, byId, honorLeft } = useGame();
  // Dans une ligne qu'on fait glisser (liste de rêves), le glissement n'ouvre pas la fiche
  const swiped = useSwiped();
  // Un appui long valide sur l'honneur : la ligne passe à « Fait » tout de suite, mais la liste ne se range que lorsque le
  // doigt se lève. Une ligne retirée sous le doigt faisait perdre le toucher suivant, et ouvrait parfois sa fiche
  const held = useRef(false);
  const [ok, setOk] = useState(false);
  const won = !!S.unlocked[a.id], done = won || ok;
  const hidden = a.hidden && !done;
  // Un grand accomplissement dit tout de suite ses étapes : « Faire le tour de la Normandie : Rouen, Caen… »
  const steps = a.crit && !hidden ? a.crit.map((x) => byId[x]?.title).filter(Boolean).join(", ") : "";
  // Sur l'honneur : une main à côté des points (HandHint l'explique une fois, en haut de la page). Pas les paliers YouTube,
  // qui se prouvent avec la chaîne
  const byHand = !!onLongPress && !done && !ytNeed(a.id);
  const hold = () => {
    if (won || !byHand || !honorLeft) return onLongPress?.(); // rien ne bougera : la réponse, tout de suite
    held.current = true;
    setOk(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  };
  const lift = () => {
    if (!held.current) return;
    held.current = false;
    setOk(false);
    onLongPress?.();
  };
  const text = sub ?? (hidden ? "Continue d'explorer pour le découvrir" : steps ? a.desc + " : " + steps : a.desc);
  const going = prog && !done && !hidden ? prog : null;
  // VoiceOver : de quoi choisir vite, puis le détail. L'appui long et le glissement deviennent des actions
  const label = [hidden ? "Secret" : a.title, done ? "débloqué" : "", a.pts + " points", byHand ? "sur l'honneur" : "", where || (dist != null ? "à " + fmtDist(dist) : ""),
    going ? fmt(going[0]) + " sur " + fmt(going[1]) : "", spoken(text)].filter(Boolean).join(", ");
  const actions = [byHand ? { name: "honor", label: "Valider sur l'honneur" } : null, onDelete ? { name: "delete", label: "Supprimer" } : null].filter((x) => x !== null);
  // La distance et les points : à droite, ou sous le texte avec les plus grandes lettres
  const large = useLarge();
  const side = (
    <View style={{ alignItems: large ? "flex-start" : "flex-end", gap: 2 }}>
      {where || dist != null ? <T w="semibold" size={14}>{where || fmtDist(dist!)}</T> : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
        {byHand ? <Icon name="hand" size={16} color={C.muted} /> : null}
        <T w="semibold" size={13} color={done ? C.muted : C.tint}>{done ? "Fait" : "+" + a.pts + " pts"}</T>
      </View>
    </View>
  );
  return (
    <Press onPress={() => { if (!swiped()) openFiche(a.id); }} onLongPress={onLongPress ? hold : undefined} onPressOut={lift} delayLongPress={450} accessibilityRole="button"
      accessibilityLabel={label} accessibilityActions={actions.length ? actions : undefined}
      onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === "delete") onDelete?.(); else if (e.nativeEvent.actionName === "honor") onLongPress?.(); }}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }}>
      <Medal a={a} done={done} />
      <View style={{ flex: 1, gap: 2 }}>
        <T w="semibold" size={16} side={124} numberOfLines={large ? undefined : 2}>{hidden ? "Secret" : a.title}</T>
        <T size={13} color={C.muted} side={124} numberOfLines={large ? undefined : 3}>{text}</T>
        {going ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 }}>
            <View style={{ flex: 1 }}><Bar pct={(going[0] / going[1]) * 100} height={5} /></View>
            <T size={13} color={C.muted} w="semibold">{fmt(going[0])} / {fmt(going[1])}</T>
          </View>
        ) : null}
        {large ? side : null}
      </View>
      {large ? null : side}
    </Press>
  );
}

/** Ce que veut dire la main dans une liste, et le geste qui va plus vite : dit une fois, pas à chaque ligne. */
export function HandHint() {
  return (
    <View accessible accessibilityLabel="Sur l'honneur : pour valider, choisis l'action « Valider sur l'honneur » sur un défi" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Icon name="hand" size={17} color={C.muted} />
      <T size={14} color={C.muted} style={{ flex: 1 }}>Sur l&apos;honneur : appui long pour valider</T>
    </View>
  );
}
