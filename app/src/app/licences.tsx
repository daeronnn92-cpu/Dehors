// Logiciels libres : ce qui fait tourner Dehors, avec le nom de leurs auteurs et le texte de leurs licences, qui le demandent.
// La liste (data/licences.json) est refaite par scripts/licences.mjs.
import { useState } from "react";
import { View } from "react-native";
import { Screen } from "@/components/screen";
import { Card, Icon, Press, SectionHead, T } from "@/components/ui";
import data from "@/data/licences.json";
import { C } from "@/lib/theme";
import { valued } from "@/lib/voice";

export default function Licences() {
  const [open, setOpen] = useState("");
  return (
    <Screen back title="Logiciels libres">
      <T size={16} color={C.muted}>Dehors existe grâce à eux. Merci !</T>
      <Card pad={4} style={{ paddingHorizontal: 16 }}>
        {data.libs.map((g, i) => (
          <View key={g.l + g.by} accessible style={{ gap: 2, paddingVertical: 12, borderBottomWidth: i === data.libs.length - 1 ? 0 : 1, borderBottomColor: C.line }}>
            <T w="semibold" size={15} style={{ lineHeight: 21 }}>{g.n.join(", ")}</T>
            <T size={13} color={C.muted}>{g.by + " · " + g.l}</T>
          </View>
        ))}
      </Card>
      <SectionHead title="Leurs licences" />
      <Card pad={4} style={{ paddingHorizontal: 16 }}>
        {data.texts.map((x, i) => {
          const on = open === x.l;
          return (
            <View key={x.l} style={{ borderBottomWidth: i === data.texts.length - 1 ? 0 : 1, borderBottomColor: C.line }}>
              <Press onPress={() => setOpen(on ? "" : x.l)} accessibilityRole="button" {...valued(on ? "ouvert" : "fermé")} style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12 }}>
                <T w="semibold" size={16} style={{ flex: 1 }}>{x.l}</T>
                <View style={{ transform: [{ rotate: on ? "90deg" : "0deg" }] }}><Icon name="chevron" size={18} color={C.faint} /></View>
              </Press>
              {on ? <T size={13} color={C.muted} style={{ lineHeight: 19, paddingBottom: 16 }}>{x.t}</T> : null}
            </View>
          );
        })}
      </Card>
    </Screen>
  );
}
