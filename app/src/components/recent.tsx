// Tes derniers hauts faits, en médailles, du plus récent au plus ancien (sur l'accueil). Un toucher ouvre sa carte : quand tu
// l'as eu, comment, et combien de joueurs l'ont.
import { colOf, iconKey } from "@dehors/core";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useGame } from "@/lib/game";
import { useRarity } from "@/lib/rarity";
import { AchSheet } from "./sheet";
import { Glyph, Press, T } from "./ui";

export function Recent() {
  const { S, byId } = useGame();
  // Le haut fait dont la carte est ouverte
  const [sheet, setSheet] = useState<string | null>(null);
  const recent = Object.entries(S.unlocked).filter(([id]) => byId[id]).sort((x, y) => y[1].at - x[1].at).slice(0, 12).map(([id]) => byId[id]);
  // La rareté est demandée tout de suite pour toute la rangée : la carte s'ouvre sans attendre
  useRarity(recent.map((a) => a.id));
  if (!recent.length) return null;
  return (
    <View style={{ gap: 10 }}>
      <T w="bold" size={16} accessibilityRole="header">Tes derniers hauts faits</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0, marginHorizontal: -20 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 20 }}>
        {recent.map((a) => {
          const col = colOf(a)[0];
          return (
            <Press key={a.id} onPress={() => setSheet(a.id)} accessibilityRole="button" accessibilityLabel={a.title} accessibilityHint="Quand tu l'as eu, et combien de joueurs l'ont"
              style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: col, alignItems: "center", justifyContent: "center" }}>
              <Glyph name={iconKey(a)} size={25} bg={col} />
            </Press>
          );
        })}
      </ScrollView>
      <AchSheet id={sheet} onClose={() => setSheet(null)} />
    </View>
  );
}
