// Une ligne de haut fait (médaille, titre, détail, points) et les notifications de déblocage.
import { atCity, fmtDist, legendTitle, ofCity, ytNeed, type Achievement } from "@dehors/core";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useGame, type Toast } from "@/lib/game";
import { still } from "@/lib/motion";
import { C, readable, scheme } from "@/lib/theme";

import { useSwiped } from "./swipe";
import { Bar, CollectionMedal, Icon, MEDAL_COLORS, Medal, Press, T, useLarge } from "./ui";

/** Le bronze, l'argent et l'or en texte : assombris sur fond clair pour se lire. */
const medalInk = (l: number) => (scheme === "light" ? readable(MEDAL_COLORS[l], C.s2) : MEDAL_COLORS[l]);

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
      accessibilityActions={onDelete ? [{ name: "delete", label: "Supprimer" }] : undefined}
      onAccessibilityAction={onDelete ? (e) => { if (e.nativeEvent.actionName === "delete") onDelete(); } : undefined}
      accessibilityHint={byHand ? "Appui long pour valider sur l'honneur" : undefined}
      accessibilityLabel={(hidden ? "Secret" : a.title) + (done ? ", débloqué" : "") + ", " + a.pts + " points" + (byHand ? ", sur l'honneur" : "") + (where ? ", " + where : dist != null ? ", à " + fmtDist(dist) : "")}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }}>
      <Medal a={a} done={done} />
      <View style={{ flex: 1, gap: 2 }}>
        <T w="semibold" size={16} numberOfLines={large ? undefined : 2}>{hidden ? "Secret" : a.title}</T>
        <T size={13} color={C.muted} numberOfLines={large ? undefined : sub ? 3 : 2}>{sub ?? (hidden ? "Continue d'explorer pour le découvrir" : steps ? a.desc + " : " + steps : a.desc)}</T>
        {prog && !done && !hidden ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 }}>
            <View style={{ flex: 1 }}><Bar pct={(prog[0] / prog[1]) * 100} height={5} /></View>
            <T size={13} color={C.muted} w="semibold">{prog[0]} / {prog[1]}</T>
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
    <View accessible style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Icon name="hand" size={17} color={C.muted} />
      <T size={14} color={C.muted} style={{ flex: 1 }}>Sur l&apos;honneur : appui long pour valider</T>
    </View>
  );
}

/** Les notifications, une à la fois, en haut de l'écran. */
export function Toasts() {
  const { toasts, dropToast } = useGame();
  const insets = useSafeAreaInsets();
  const [y] = useState(() => new Animated.Value(-160));
  const t = toasts[0];
  useEffect(() => {
    if (!t) return;
    if (t.kind === "info") AccessibilityInfo.announceForAccessibility(t.text); // iOS ne lit pas tout seul ce qui apparaît
    const calm = still();
    y.setValue(calm ? 0 : -160);
    const anim = Animated.sequence([
      Animated.spring(y, { toValue: 0, useNativeDriver: true, speed: 14, bounciness: 8 }),
      Animated.delay(t.kind === "legend" ? 3800 : t.kind === "info" || t.kind === "medal" || t.kind === "theme" ? 2600 : 2200),
      Animated.timing(y, { toValue: -160, duration: calm ? 0 : 220, useNativeDriver: true }),
    ]);
    anim.start(({ finished }) => { if (finished) dropToast(); });
    return () => anim.stop();
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!t) return null;
  return (
    <Animated.View pointerEvents="box-none" accessibilityLiveRegion="polite"
      style={{ position: "absolute", left: 12, right: 12, top: insets.top + 6, transform: [{ translateY: y }], zIndex: 50 }}>
      <Press onPress={() => {
        dropToast();
        if (t.kind === "theme") openTheme(t.k);
        else if (t.kind === "medal" || t.kind === "legend") openCollection(t.city, t.kind === "medal" ? t.k : undefined);
      }} haptic={false}
        style={{ backgroundColor: C.s2, borderRadius: 22, padding: 14, flexDirection: "row", alignItems: "center", gap: 12, shadowColor: "#000", shadowOpacity: 0.6, shadowRadius: 20, shadowOffset: { width: 0, height: 10 } }}>
        <ToastBody t={t} />
      </Press>
    </Animated.View>
  );
}

function ToastBody({ t }: { t: Toast }) {
  const { S } = useGame();
  const large = useLarge(), lines = large ? 4 : 1; // avec les grandes lettres, un titre passe à la ligne au lieu d'être coupé
  if (t.kind === "info")
    return (<><Icon name={t.error ? "alert" : "compass"} color={t.error ? C.err : C.tint} /><T w="medium" size={14} style={{ flex: 1 }}>{t.text}</T></>);
  if (t.kind === "rank")
    return (<><View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.lemon, alignItems: "center", justifyContent: "center" }}><Icon name="crown" color={C.on} /></View>
      <View style={{ flex: 1 }}><T size={13} color={C.tint} w="semibold">Nouveau rang</T><T w="bold" size={17}>{t.title}</T></View></>);
  if (t.kind === "medal" || t.kind === "theme")
    return (<><CollectionMedal level={t.level} icon={t.icon} />
      <View style={{ flex: 1 }}>
        <T size={13} color={medalInk(t.level)} w="semibold">{["", "Médaille de bronze", "Médaille d'argent", "Médaille d'or"][t.level]}</T>
        <T w="bold" size={16} numberOfLines={lines}>{t.kind === "theme" ? t.title : t.title === t.city ? "Collection " + ofCity(t.city) : t.title + " · " + t.city}</T>
      </View></>);
  if (t.kind === "legend")
    return (<><CollectionMedal level={3} icon="crown" legend />
      <View style={{ flex: 1 }}>
        <T size={13} color={medalInk(3)} w="semibold">{"Tu as tout fait " + atCity(t.city)}</T>
        <T w="bold" size={16} numberOfLines={lines}>{legendTitle(t.city)}</T>
        <T size={13} color={C.muted}>Nouveau titre, à choisir dans ton profil</T>
      </View></>);
  const a = t.a;
  // Un haut fait qui était dans ta liste de rêves : c'est un rêve réalisé
  const dream = t.kind === "unlock" && (S.list || []).some((x) => x.id === a.id);
  return (
    <>
      <Medal a={a} />
      <View style={{ flex: 1 }}>
        <T size={13} color={C.tint} w="semibold">{t.kind === "earned" ? "Récompense Dehors+ en attente" : dream ? "Rêve réalisé !" : "Haut fait débloqué"}</T>
        <T w="bold" size={16} numberOfLines={lines}>{a.title}</T>
        {large ? <T w="bold" size={15} color={C.tint}>+{a.pts}</T> : null}
      </View>
      {large ? null : <T w="bold" size={15} color={C.tint}>+{a.pts}</T>}
    </>
  );
}
