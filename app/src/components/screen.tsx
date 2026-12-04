// Le cadre d'un écran : fond noir, défilement, marges et titre.
import { router } from "expo-router";
import type { ReactNode } from "react";
import { ScrollView, View, type ScrollViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C } from "@/lib/theme";
import { RoundButton, T } from "./ui";

export function Screen({ children, title, back, right, ...rest }: ScrollViewProps & { children: ReactNode; title?: string; back?: boolean; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView {...rest} style={{ flex: 1, backgroundColor: C.bg }} contentInsetAdjustmentBehavior="never"
      contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 110, paddingHorizontal: 20, gap: 16 }}>
      {back || title ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}>
          {back ? <RoundButton icon="back" label="Retour" onPress={() => router.back()} /> : null}
          {title ? <T w="black" size={back ? 22 : 32} style={{ flex: 1, letterSpacing: -0.5 }} accessibilityRole="header" numberOfLines={1}>{title}</T> : <View style={{ flex: 1 }} />}
          {right}
        </View>
      ) : null}
      {children}
    </ScrollView>
  );
}
