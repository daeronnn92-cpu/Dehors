// Un moment de fête, en plein écran : la médaille tombe et rebondit, les confettis partent, un halo s'élargit. Pour « Rêve
// réalisé » (dream.tsx) et pour les tout premiers hauts faits (first.tsx). Affichée, elle se joue ; un seul par écran.
// Posée par-dessus l'écran, pas dans une fenêtre à part : l'annonce d'un haut fait gagné en même temps passe par-dessus la
// fête au lieu de se perdre dessous.
import * as Haptics from "expo-haptics";
import { useEffect, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, ScrollView, StyleSheet, View } from "react-native";
import { useEdges } from "@/lib/edges";
import { still } from "@/lib/motion";
import { C } from "@/lib/theme";
import { Burst, Fade, FADE, Glyph } from "./ui";

/** icon et color : la médaille ; spoken : ce que dit VoiceOver ; footer : les boutons, qui restent en bas. */
export function Party({ icon, color, spoken, children, footer }: { icon: string; color: string; spoken: string; children: ReactNode; footer: ReactNode }) {
  const { insets, sides } = useEdges(24);
  // « Réduire les animations » : la même fête, sans mouvement
  const [calm] = useState(still);
  const [fade] = useState(() => new Animated.Value(calm ? 1 : 0));
  const [drop] = useState(() => new Animated.Value(calm ? 1 : 0));
  const [rise] = useState(() => new Animated.Value(calm ? 1 : 0));
  const [ring] = useState(() => new Animated.Value(calm ? 1 : 0));
  // Deux salves de confettis : quand la médaille arrive, puis une plus large
  const [shots, setShots] = useState({ a: 0, b: 0 });

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(spoken);
    const thud = () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {}); };
    if (calm) return thud();
    Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    // La médaille tombe et rebondit un peu
    Animated.spring(drop, { toValue: 1, delay: 120, friction: 5, tension: 90, useNativeDriver: true }).start();
    Animated.timing(rise, { toValue: 1, delay: 360, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    // Un halo qui s'élargit autour de la médaille, encore et encore
    const halo = Animated.loop(Animated.timing(ring, { toValue: 1, duration: 1700, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    halo.start();
    const timers = [
      setTimeout(() => { setShots((s) => ({ ...s, a: s.a + 1 })); thud(); }, 280),
      setTimeout(() => setShots((s) => ({ ...s, b: s.b + 1 })), 720),
    ];
    return () => { halo.stop(); timers.forEach(clearTimeout); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Animated.View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, opacity: fade, zIndex: 40 }]}>
      <ScrollView alwaysBounceVertical={false} contentContainerStyle={{ flexGrow: 1, justifyContent: "center", alignItems: "center", gap: 16, paddingTop: insets.top + 20, paddingBottom: FADE, ...sides }}>
        <View style={{ width: 180, height: 180, alignItems: "center", justifyContent: "center" }}>
          <Animated.View style={{
            position: "absolute", width: 150, height: 150, borderRadius: 75, borderWidth: 3, borderColor: color,
            opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
            transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.4] }) }],
          }} />
          <Animated.View style={{
            width: 136, height: 136, borderRadius: 68, backgroundColor: color + "33", alignItems: "center", justifyContent: "center",
            transform: [{ translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-70, 0] }) }, { scale: drop.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
          }}>
            <View style={{ width: 106, height: 106, borderRadius: 53, backgroundColor: color, alignItems: "center", justifyContent: "center" }}>
              <Glyph name={icon} size={56} bg={color} />
            </View>
          </Animated.View>
          <Burst play={shots.a} spread={150} colors={[C.partyYellow, C.party, C.honor, "#C8B8F6", "#80CB9E"]} />
          <Burst play={shots.b} spread={230} colors={[C.party, C.partyYellow, "#F2645A", "#5B7CF6"]} />
        </View>
        <Animated.View style={{ alignSelf: "stretch", alignItems: "center", gap: 12, opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }}>
          {children}
        </Animated.View>
      </ScrollView>
      <Animated.View style={{ gap: 10, opacity: rise, ...sides, paddingTop: 10, paddingBottom: insets.bottom + 16 }}>
        <Fade color={C.bg} />
        {footer}
      </Animated.View>
    </Animated.View>
  );
}
