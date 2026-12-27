// Le cadre d'un écran : fond noir, défilement, marges et titre.
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Platform, ScrollView, View, type ScrollViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C } from "@/lib/theme";
import { RoundButton, T } from "./ui";

/** Un bouton répond au premier toucher, même quand le clavier est ouvert.
 *  sheet : l'écran s'ouvre en feuille, sous l'heure de l'iPhone. Il n'a donc pas de marge à lui laisser en haut.
 *  onBack : revenir à l'étape d'avant, au lieu de fermer l'écran. */
export function Screen({ children, title, back, onBack, right, sheet, ...rest }: ScrollViewProps & { children: ReactNode; title?: string; back?: boolean; onBack?: () => void; right?: ReactNode; sheet?: boolean }) {
  const insets = useSafeAreaInsets();
  const top = sheet && Platform.OS === "ios" ? 20 : insets.top + 8;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" {...rest} style={{ flex: 1, backgroundColor: C.bg }} contentInsetAdjustmentBehavior="never"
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
  );
}
