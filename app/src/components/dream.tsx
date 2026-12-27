// Le moment « Rêve réalisé » : quand tu coches un rêve écrit avec tes mots, l'écran fait la fête. La médaille tombe,
// les confettis partent, ton rêve s'affiche en grand avec depuis quand il attendait (dreamSince), le combien-tième
// c'est, et ce qu'il manque pour le prochain haut fait de la liste (dreamGoal, dans @dehors/core).
// Posé par-dessus la liste de rêves, pas dans une fenêtre à part : l'annonce d'un haut fait gagné en même temps
// (« Coché ! » au 10e rêve) passe par-dessus la fête au lieu de se perdre dessous.
import { dreamGoal, dreamSince, ordinal } from "@dehors/core";
import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useGame } from "@/lib/game";
import { shareText, SITE } from "@/lib/share";
import { still } from "@/lib/motion";
import { C } from "@/lib/theme";
import { Burst, Button, Glyph, Icon, T } from "./ui";

/** t : le rêve qui vient d'être coché (null : rien à fêter). */
export function DreamParty({ t, onClose }: { t: string | null; onClose: () => void }) {
  const { S, F, byId } = useGame();
  const insets = useSafeAreaInsets();
  const [fade] = useState(() => new Animated.Value(0));
  const [drop] = useState(() => new Animated.Value(0));
  const [rise] = useState(() => new Animated.Value(0));
  const [ring] = useState(() => new Animated.Value(0));
  // Deux salves de confettis : quand la médaille arrive, puis une plus large
  const [shots, setShots] = useState({ a: 0, b: 0 });
  const x = t ? S.list.find((i) => !i.id && i.t === t) : undefined;

  useEffect(() => {
    if (!t) return;
    if (still()) {
      // « Réduire les animations » : la même fête, sans mouvement
      [fade, drop, rise, ring].forEach((v) => v.setValue(1));
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
      AccessibilityInfo.announceForAccessibility("Rêve réalisé : " + t);
      return;
    }
    fade.setValue(0);
    drop.setValue(0);
    rise.setValue(0);
    ring.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    // La médaille tombe et rebondit un peu
    Animated.spring(drop, { toValue: 1, delay: 120, friction: 5, tension: 90, useNativeDriver: true }).start();
    Animated.timing(rise, { toValue: 1, delay: 360, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    // Un halo qui s'élargit autour de la médaille, encore et encore
    const halo = Animated.loop(Animated.timing(ring, { toValue: 1, duration: 1700, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    halo.start();
    const timers = [
      setTimeout(() => { setShots((s) => ({ ...s, a: s.a + 1 })); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {}); }, 280),
      setTimeout(() => setShots((s) => ({ ...s, b: s.b + 1 })), 720),
    ];
    AccessibilityInfo.announceForAccessibility("Rêve réalisé : " + t);
    return () => { halo.stop(); timers.forEach(clearTimeout); };
  }, [t, fade, drop, rise, ring]);

  if (!t || !x) return null;
  // Le combien-tième (comme le haut fait « Coché ! » le compte), et depuis quand il attendait
  const n = F.listDone;
  const since = typeof x.done === "number" && x.done > 1 ? dreamSince(x.at, x.done) : null;
  const goal = dreamGoal(n, byId, S.unlocked);
  const share = () => shareText("J'ai réalisé un rêve de ma liste : « " + x.t + " » ✅ Et toi, c'est quoi le tien ? Note tes rêves et coche-les un à un avec Dehors : " + SITE);

  return (
    <Animated.View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, opacity: fade }]}>
      <View style={{ flex: 1, justifyContent: "center", gap: 30, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20, paddingHorizontal: 24 }}>
        <View style={{ alignItems: "center", gap: 16 }}>
          <View style={{ width: 180, height: 180, alignItems: "center", justifyContent: "center" }}>
            <Animated.View style={{
              position: "absolute", width: 150, height: 150, borderRadius: 75, borderWidth: 3, borderColor: C.lemon,
              opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
              transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.4] }) }],
            }} />
            <Animated.View style={{
              width: 136, height: 136, borderRadius: 68, backgroundColor: C.lemon + "33", alignItems: "center", justifyContent: "center",
              transform: [{ translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-70, 0] }) }, { scale: drop.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
            }}>
              <View style={{ width: 106, height: 106, borderRadius: 53, backgroundColor: C.lemon, alignItems: "center", justifyContent: "center" }}>
                <Glyph name="star" size={56} bg={C.lemon} />
              </View>
            </Animated.View>
            <Burst play={shots.a} spread={150} colors={[C.partyYellow, C.party, C.honor, "#C8B8F6", "#80CB9E"]} />
            <Burst play={shots.b} spread={230} colors={[C.party, C.partyYellow, "#F2645A", "#5B7CF6"]} />
          </View>

          <Animated.View style={{ alignItems: "center", gap: 12, opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }}>
            <T w="black" size={36} color={C.tint} style={{ letterSpacing: -0.6, textAlign: "center" }} accessibilityRole="header">Rêve réalisé !</T>
            <T w="bold" size={24} style={{ textAlign: "center", lineHeight: 30 }}>« {x.t} »</T>
            {since ? <T size={16} color={C.ink2} style={{ textAlign: "center", lineHeight: 22 }}>{since}</T> : null}
            {n > 0 ? (
              <View style={{ marginTop: 6, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: C.s2, borderRadius: 18, paddingVertical: 9, paddingHorizontal: 14 }}>
                <Icon name="star" size={16} color={C.tint} />
                <T w="semibold" size={14}>C&apos;est ton {ordinal(n)} rêve réalisé</T>
              </View>
            ) : null}
            {goal ? <T size={13} color={C.muted} style={{ textAlign: "center" }}>Plus que {goal.left} pour le haut fait « {goal.title} »</T> : null}
          </Animated.View>
        </View>

        <Animated.View style={{ gap: 10, opacity: rise }}>
          <Button big label="Continuer" onPress={onClose} />
          <Button kind="dark" icon="share" label="Partager" onPress={share} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}
