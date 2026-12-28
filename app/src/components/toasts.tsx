// Les annonces, une à la fois, en haut de l'écran : un haut fait gagné, un nouveau rang, une médaille, ou une phrase (say).
// Elles passent devant tout, même devant une feuille ouverte : gagner Coffre-fort depuis Ton compte doit se voir.
import { atCity, legendTitle, ofCity } from "@dehors/core";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Animated, PanResponder, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FullWindowOverlay } from "react-native-screens";
import { covered, lifted } from "@/lib/above";
import { useGame, type Toast } from "@/lib/game";
import { still } from "@/lib/motion";
import { C, readable, scheme } from "@/lib/theme";
import { speak, speakNext, voiceOver } from "@/lib/voice";
import { openCollection, openTheme } from "./rows";
import { CollectionMedal, Icon, MEDAL_COLORS, Medal, Press, T, useLarge } from "./ui";

/** Le bronze, l'argent et l'or en texte : assombris sur fond clair pour se lire. */
const medalInk = (l: number) => (scheme === "light" ? readable(MEDAL_COLORS[l], C.s2) : MEDAL_COLORS[l]);

/** Les mots d'une annonce : head, ce qui arrive ; title, de quoi il s'agit. dream : il était dans la liste de rêves. */
function wordsOf(t: Toast, dream: boolean): { head?: string; title: string; more?: string } {
  if (t.kind === "info") return { title: t.text };
  if (t.kind === "rank") return { head: "Nouveau rang", title: t.title };
  if (t.kind === "legend") return { head: "Tu as tout fait " + atCity(t.city), title: legendTitle(t.city), more: "Nouveau titre, à choisir dans ton profil" };
  if (t.kind === "medal" || t.kind === "theme")
    return { head: ["", "Médaille de bronze", "Médaille d'argent", "Médaille d'or"][t.level], title: t.kind === "theme" ? t.title : t.title === t.city ? "Collection " + ofCity(t.city) : t.title + " · " + t.city };
  return { head: t.kind === "earned" ? "Récompense Dehors+ en attente" : dream ? "Rêve réalisé !" : "Haut fait débloqué", title: t.a.title };
}

/** Combien de temps la montrer : assez pour la lire sans se presser. */
const timeOf = (t: Toast) => (t.kind === "legend" ? 3800 : t.kind === "info" ? Math.min(6000, Math.max(2600, 900 + t.text.length * 55)) : t.kind === "medal" || t.kind === "theme" ? 2600 : 2200);

/** Toucher une médaille ouvre sa collection. Une feuille ouverte se referme d'abord, sinon la page s'ouvrirait derrière elle ;
 *  devant une carte qui monte du bas, l'annonce s'en va, sans plus. */
function follow(t: Toast) {
  if (t.kind !== "theme" && t.kind !== "medal" && t.kind !== "legend") return;
  const { sheets, cards } = covered();
  if (cards) return;
  if (sheets) router.dismiss(sheets);
  if (t.kind === "theme") openTheme(t.k); else openCollection(t.city, t.kind === "medal" ? t.k : undefined);
}

export function Toasts() {
  const { S, toasts, dropToast } = useGame();
  const insets = useSafeAreaInsets();
  const up = lifted.useValue(), aloud = voiceOver.useValue();
  const [y] = useState(() => new Animated.Value(-160));
  // Balayer vers le haut la renvoie, comme une notification de l'iPhone
  const [swipe] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => g.dy < -6 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderGrant: () => Animated.timing(y, { toValue: -160, duration: still() ? 0 : 160, useNativeDriver: true }).start(({ finished }) => { if (finished) dropToast(); }),
  }));
  const t = toasts[0];
  const words = t ? wordsOf(t, t.kind === "unlock" && (S.list || []).some((x) => x.id === t.a.id)) : null;
  useEffect(() => {
    if (!t || !words) return;
    // iOS ne lit pas tout seul ce qui apparaît
    if (t.kind === "info") speak(words.title);
    else speakNext([words.head, words.title, t.kind === "unlock" || t.kind === "earned" ? "plus " + t.a.pts + " points" : words.more].filter(Boolean).join(", "));
    const calm = still();
    y.setValue(calm ? 0 : -160);
    const anim = Animated.sequence([
      Animated.spring(y, { toValue: 0, useNativeDriver: true, speed: 14, bounciness: 8 }),
      Animated.delay(timeOf(t)),
      Animated.timing(y, { toValue: -160, duration: calm ? 0 : 220, useNativeDriver: true }),
    ]);
    anim.start(({ finished }) => { if (finished) dropToast(); });
    return () => anim.stop();
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!t || !words) return null;
  const card = (
    // VoiceOver allumé : la voix l'a déjà dite. On la voit toujours, mais elle ne se lit pas et laisse passer les touchers,
    // pour ne pas prendre celui destiné au bouton qu'elle cache (« Retour »)
    <Animated.View {...swipe.panHandlers} pointerEvents={aloud ? "none" : "box-none"} accessibilityElementsHidden={aloud} accessibilityLiveRegion="polite"
      style={{ position: "absolute", left: 12, right: 12, top: insets.top + 6, transform: [{ translateY: y }], zIndex: 50 }}>
      <Press onPress={() => { dropToast(); follow(t); }} haptic={false}
        style={{ backgroundColor: C.s2, borderRadius: 22, padding: 14, flexDirection: "row", alignItems: "center", gap: 12, shadowColor: "#000", shadowOpacity: 0.6, shadowRadius: 20, shadowOffset: { width: 0, height: 10 } }}>
        <ToastBody t={t} words={words} />
      </Press>
    </Animated.View>
  );
  // VoiceOver sauterait sur ce qui se pose devant, et perdrait sa place dans la page : pour lui, la voix suffit
  if (Platform.OS !== "ios" || aloud) return card;
  return <FullWindowOverlay key={up} unstable_accessibilityContainerViewIsModal={false}>{card}</FullWindowOverlay>;
}

function ToastBody({ t, words }: { t: Toast; words: ReturnType<typeof wordsOf> }) {
  const large = useLarge(), lines = large ? 4 : 1; // avec les grandes lettres, un titre passe à la ligne au lieu d'être coupé
  if (t.kind === "info")
    return (<><Icon name={t.error ? "alert" : "compass"} color={t.error ? C.err : C.tint} /><T w="medium" size={15} style={{ flex: 1, lineHeight: 21 }}>{words.title}</T></>);
  const pts = t.kind === "unlock" || t.kind === "earned" ? <T w="bold" size={15} color={C.tint}>+{t.a.pts}</T> : null;
  return (
    <>
      {t.kind === "rank" ? (
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.lemon, alignItems: "center", justifyContent: "center" }}><Icon name="crown" color={C.on} /></View>
      ) : t.kind === "medal" || t.kind === "theme" ? <CollectionMedal level={t.level} icon={t.icon} />
        : t.kind === "legend" ? <CollectionMedal level={3} icon="crown" legend /> : <Medal a={t.a} />}
      <View style={{ flex: 1 }}>
        <T size={13} color={t.kind === "medal" || t.kind === "theme" ? medalInk(t.level) : t.kind === "legend" ? medalInk(3) : C.tint} w="semibold">{words.head}</T>
        <T w="bold" size={16} numberOfLines={lines}>{words.title}</T>
        {words.more ? <T size={13} color={C.muted}>{words.more}</T> : null}
        {large ? pts : null}
      </View>
      {large ? null : pts}
    </>
  );
}
