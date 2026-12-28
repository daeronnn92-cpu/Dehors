// Le cadre d'une carte qui monte du bas de l'écran, par-dessus tout. Affiché, il est ouvert ; retiré, il se ferme.
import { useEffect, useState, type ReactNode } from "react";
import { Animated, Easing, Modal, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { initialWindowMetrics, useSafeAreaInsets } from "react-native-safe-area-context";
import { cover } from "@/lib/above";
import { BAND, COMFY } from "@/lib/edges";
import { still } from "@/lib/motion";
import { holdOffer } from "@/lib/offer";
import { C } from "@/lib/theme";
import { Fade, FADE, Icon, Press } from "./ui";

/** onClose : la croix, la petite barre et le toucher à côté. Sans lui, la carte attend qu'on touche son bouton.
 *  footer : le bouton. Il reste visible même quand la carte est trop haute pour un petit iPhone et que le reste défile. */
export function Bottom({ onClose, footer, children }: { onClose?: () => void; footer: ReactNode; children: ReactNode }) {
  // La marge du bas de l'iPhone, sans celle des onglets : la carte les recouvre
  const tabs = useSafeAreaInsets().bottom, bottom = initialWindowMetrics?.insets.bottom ?? tabs;
  // iPhone pliant : ouvert, la carte garde une largeur confortable, au milieu ; fermé, elle s'arrête sous l'heure, posée à droite
  const { width, height } = useWindowDimensions(), wide = width > COMFY, side = wide ? (width - COMFY) / 2 : 0;
  const tall = BAND && !wide ? height - 176 : height * 0.9;
  const [y] = useState(() => new Animated.Value(still() ? 0 : 700));
  useEffect(() => holdOffer(), []); // rien d'autre ne s'ouvre par-dessus
  useEffect(() => cover("card"), []); // sauf l'annonce du moment
  useEffect(() => {
    if (!still()) Animated.timing(y, { toValue: 0, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [y]);
  const shade = { flex: 1, backgroundColor: "rgba(0,0,0,0.62)" };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      {onClose ? <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Fermer" style={shade} /> : <View style={shade} />}
      <Animated.View accessibilityViewIsModal
        style={{ position: "absolute", left: side, right: side, bottom: 0, maxHeight: tall, backgroundColor: C.s1, borderTopLeftRadius: 30, borderTopRightRadius: 30, transform: [{ translateY: y }] }}>
        <ScrollView bounces={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: onClose ? 10 : 28, paddingBottom: FADE, gap: 16 }}>
          {onClose ? (
            <>
              <View style={{ alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: C.s3 }} />
              <Press onPress={onClose} accessibilityRole="button" accessibilityLabel="Fermer" hitSlop={8}
                style={{ position: "absolute", top: 14, right: 16, width: 34, height: 34, borderRadius: 17, backgroundColor: C.s2, alignItems: "center", justifyContent: "center", zIndex: 2 }}>
                <Icon name="close" size={17} color={C.ink} stroke={2.4} />
              </Press>
            </>
          ) : null}
          {children}
        </ScrollView>
        <View style={{ paddingHorizontal: 20, paddingBottom: bottom + 16 }}>
          <Fade color={C.s1} />
          {footer}
        </View>
      </Animated.View>
    </Modal>
  );
}
