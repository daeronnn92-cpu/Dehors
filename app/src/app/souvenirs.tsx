// Tes souvenirs : la photo de chaque défi du jour relevé, du plus récent au plus ancien. De quoi être fier de tout
// ce que tu as fait. Les photos restent sur ton téléphone : elles ne sont jamais envoyées.
import { colOf, iconKey } from "@dehors/core";
import { router } from "expo-router";
import { FlatList, Image, View } from "react-native";
import { Empty } from "@/components/empty";
import { openFiche } from "@/components/rows";
import { Head } from "@/components/screen";
import { Glyph, Press, T, useLarge } from "@/components/ui";
import { useEdges } from "@/lib/edges";
import { useGame } from "@/lib/game";
import { souvenirUri, useSouvenirs } from "@/lib/photo";
import { C } from "@/lib/theme";

const dateOf = (day: string) => new Date(day + "T12:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

export default function Souvenirs() {
  const { byId } = useGame();
  const all = useSouvenirs();
  const { insets, room, sides } = useEdges();
  const list = Object.values(all).filter((s) => byId[s.id]).sort((a, b) => b.at - a.at);
  // Deux photos de front ; une seule avec les plus grandes lettres, pour que les noms tiennent
  const cols = useLarge() ? 1 : 2, w = Math.floor((room - 12 * (cols - 1)) / cols);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <FlatList
        data={list}
        keyExtractor={(s) => s.day}
        key={cols}
        numColumns={cols}
        columnWrapperStyle={cols > 1 ? { gap: 12 } : undefined}
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 30, ...sides, gap: 16 }}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 4 }}>
            <Head back title="Tes souvenirs" />
            {list.length ? (
              <>
                <T size={16} color={C.muted} style={{ lineHeight: 23 }}>{list.length + (list.length > 1 ? " défis relevés" : " défi relevé") + ", en photo. Regarde tout ce que tu as déjà fait."}</T>
                <T size={13} color={C.faint}>Tes photos restent sur ton téléphone.</T>
              </>
            ) : null}
          </View>
        }
        ListEmptyComponent={<Empty icon="camera" text="Relève un défi du jour en photo : elle se rangera ici, rien que pour toi." action="Voir le défi du jour" actionIcon="target" onAction={() => router.dismissTo("/")} />}
        renderItem={({ item: s }) => {
          const a = byId[s.id], uri = souvenirUri(s), col = colOf(a)[0];
          return (
            <Press onPress={() => openFiche(s.id)} accessibilityRole="button" accessibilityLabel={a.title + ", " + dateOf(s.day)} style={{ width: w, gap: 6 }}>
              <View style={{ width: w, height: Math.round(w * (cols > 1 ? 1.25 : 0.9)), borderRadius: 18, backgroundColor: col, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
                {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} resizeMode="cover" /> : <Glyph name={iconKey(a)} size={48} color={C.on} bg={col} />}
              </View>
              <T w="semibold" size={14} room={w}>{a.title}</T>
              <T size={13} color={C.muted} room={w}>{dateOf(s.day)}</T>
            </Press>
          );
        }}
      />
    </View>
  );
}
