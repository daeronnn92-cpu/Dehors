// Les photos d'un lieu, qu'on fait défiler du doigt. Aucun texte ne le dit : les petites barres le suggèrent, et celle de la
// photo affichée s'allume en suivant le doigt. Sous les barres, l'auteur et la licence de cette photo-là.
import { useState } from "react";
import { Animated, View } from "react-native";
import { useEdges } from "@/lib/edges";
import { openLink } from "@/lib/nav";
import { C } from "@/lib/theme";
import type { PlaceInfo } from "@/lib/wiki";
import { FadePhoto } from "./skeleton";
import { Press, T, useLarge } from "./ui";

/** Ce que prennent les barres et le crédit, sous la photo : la même place est gardée pendant le chargement. */
export const UNDER = 36;

export function Photos({ photos, w, h }: { photos: PlaceInfo["photos"]; w: number; h: number }) {
  const [x] = useState(() => new Animated.Value(0));
  const [at, setAt] = useState(0);
  const large = useLarge(), { sides } = useEdges();
  const n = photos.length, p = photos[Math.max(0, Math.min(at, n - 1))];
  return (
    <View>
      <Animated.ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x } } }], { useNativeDriver: true, listener: (e: { nativeEvent: { contentOffset: { x: number } } }) => setAt(Math.round(e.nativeEvent.contentOffset.x / w)) })}>
        {photos.map((q, i) => (
          <FadePhoto key={q.src} uri={q.src} w={w} h={h} label={n > 1 ? "Photo " + (i + 1) + " sur " + n : "Photo"} />
        ))}
      </Animated.ScrollView>
      {n > 1 ? (
        <View accessibilityElementsHidden style={{ flexDirection: "row", justifyContent: "center", gap: 5, paddingTop: 10 }}>
          {photos.map((q, i) => (
            <View key={q.src} style={{ width: 20, height: 4, borderRadius: 2, backgroundColor: C.off }}>
              <Animated.View style={{ flex: 1, borderRadius: 2, backgroundColor: C.tint, opacity: x.interpolate({ inputRange: [(i - 1) * w, i * w, (i + 1) * w], outputRange: [0, 1, 0], extrapolate: "clamp" }) }} />
            </View>
          ))}
        </View>
      ) : null}
      <Press haptic={false} onPress={() => openLink(p.page)} accessibilityRole="link" hitSlop={{ bottom: 10 }} style={{ ...sides, paddingTop: n > 1 ? 6 : 10 }}>
        {/* Un nom trop long se coupe au milieu : la licence se lit toujours */}
        <T size={13} color={C.faint} numberOfLines={large ? 3 : 1} ellipsizeMode="middle" maxFontSizeMultiplier={2}>Photo : {p.by || "Wikimedia Commons"}{p.lic ? " · " + p.lic : ""}</T>
      </Press>
    </View>
  );
}
