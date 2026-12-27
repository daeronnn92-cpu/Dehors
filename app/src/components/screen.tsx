// Le cadre d'un écran : fond noir, défilement, marges et titre.
import { router } from "expo-router";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Dimensions, Platform, ScrollView, View, type ScrollViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { still } from "@/lib/motion";
import { C } from "@/lib/theme";
import { RoundButton, T } from "./ui";

/** Fait défiler l'écran, juste assez pour qu'un message qui vient d'apparaître se voie en entier au-dessus des onglets. */
const Reveal = createContext<(v: ComponentRef<typeof View> | null) => void>(() => {});
export const useReveal = () => useContext(Reveal);

/** Où en était un défilement quand l'app s'est redessinée en entier (thème, couleur du profil) : il y revient, au lieu de
 *  repartir du début, loin du bouton qu'on vient de toucher. */
const places: Record<string, number> = {};
export function useKeptScroll(name?: string) {
  const [start] = useState(() => (name && places[name]) || 0);
  return [start, (v: number) => { if (name) places[name] = v; }] as const;
}

/** Un bouton répond au premier toucher, même quand le clavier est ouvert.
 *  sheet : l'écran s'ouvre en feuille, sous l'heure de l'iPhone. Il n'a donc pas de marge à lui laisser en haut.
 *  onBack : revenir à l'étape d'avant, au lieu de fermer l'écran.
 *  keep : un nom, pour retrouver sa place quand l'app se redessine. */
export function Screen({ children, title, back, onBack, right, sheet, keep, ...rest }: ScrollViewProps & { children: ReactNode; title?: string; back?: boolean; onBack?: () => void; right?: ReactNode; sheet?: boolean; keep?: string }) {
  const insets = useSafeAreaInsets();
  const top = sheet && Platform.OS === "ios" ? 20 : insets.top + 8;
  const [start, moved] = useKeptScroll(keep);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null), y = useRef(start);
  // Sa place, à redonner tant que l'écran n'a pas toute sa hauteur : la marge des onglets arrive après coup
  const goal = useRef(start);
  useEffect(() => {
    const t = setTimeout(() => { goal.current = 0; }, 600);
    return () => clearTimeout(t);
  }, []);
  const reveal = useCallback((v: ComponentRef<typeof View> | null) => v?.measureInWindow((_x, from, _w, h) => {
    const hidden = from + h + 12 - (Dimensions.get("window").height - insets.bottom); // les onglets sont compris dans insets.bottom
    // Plus haut que l'écran (très grandes lettres) : on s'arrête à sa première ligne, sinon on lirait la fin sans le début
    const by = Math.min(hidden, from - insets.top - 12);
    if (by > 0) scroll.current?.scrollTo({ y: y.current + by, animated: !still() });
  }), [insets.bottom, insets.top]);
  return (
    <Reveal.Provider value={reveal}>
      <ScrollView ref={scroll} contentOffset={{ x: 0, y: start }} onScroll={(e) => { y.current = e.nativeEvent.contentOffset.y; moved(y.current); }} scrollEventThrottle={32}
        onContentSizeChange={() => { if (goal.current) scroll.current?.scrollTo({ y: goal.current, animated: false }); }} keyboardShouldPersistTaps="handled" {...rest} style={{ flex: 1, backgroundColor: C.bg }} contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingTop: top, paddingBottom: insets.bottom + 110, paddingHorizontal: 20, gap: 16 }}>
        {back || title ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}>
            {back ? <RoundButton icon="back" label="Retour" onPress={onBack || (() => router.back())} /> : null}
            {title ? <T w="black" size={back ? 22 : 32} style={{ flex: 1, letterSpacing: -0.5 }} accessibilityRole="header" numberOfLines={2}>{title}</T> : <View style={{ flex: 1 }} />}
            {right}
          </View>
        ) : null}
        {children}
      </ScrollView>
    </Reveal.Provider>
  );
}
