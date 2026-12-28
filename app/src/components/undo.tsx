// « Annuler », en bas de l'écran pendant quelques secondes, après avoir retiré quelque chose d'une liste.
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useEdges } from "@/lib/edges";
import { C } from "@/lib/theme";
import { Press, T, useLarge } from "./ui";

/** Ce qu'on vient de retirer, et qui peut revenir pendant 8 secondes. */
export function useGone<X>() {
  const [gone, setGone] = useState<X | null>(null);
  useEffect(() => {
    if (!gone) return;
    const t = setTimeout(() => setGone(null), 8000);
    return () => clearTimeout(t);
  }, [gone]);
  return [gone, setGone] as const;
}

export function Undo({ text, onPress }: { text: string; onPress: () => void }) {
  const { insets, sides } = useEdges(16), large = useLarge();
  return (
    <View style={{ position: "absolute", left: sides.paddingLeft, right: sides.paddingRight, bottom: insets.bottom + 16, flexDirection: large ? "column" : "row", alignItems: large ? "stretch" : "center", gap: large ? 0 : 12, backgroundColor: C.s2, borderRadius: 18, paddingTop: large ? 14 : 0, paddingLeft: 16, paddingRight: 6, borderWidth: 1, borderColor: C.line2 }}>
      <T w="medium" size={15} style={large ? undefined : { flex: 1 }} numberOfLines={large ? 2 : 1}>{text}</T>
      <Press onPress={onPress} accessibilityRole="button" style={{ minHeight: 52, paddingHorizontal: large ? 0 : 12, justifyContent: "center" }}>
        <T w="bold" size={15} color={C.tint}>Annuler</T>
      </Press>
    </View>
  );
}
