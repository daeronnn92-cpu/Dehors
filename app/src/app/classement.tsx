// Le classement : les 50 meilleurs, et ta place si tu n'y es pas encore.
// Seuls les hauts faits prouvés comptent (GPS, téléphone, lieux partenaires, chaîne YouTube) ; le rang affiché compte tout.
// L'en-tête le dit, avec tes points prouvés sur tous tes points (le détail est dans le profil).
import { RANKS, fmt } from "@dehors/core";
import { useEffect, useState } from "react";
import { FlatList, RefreshControl, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Empty, Failed, Partly } from "@/components/empty";
import { SkelBoard } from "@/components/skeleton";
import { Head } from "@/components/screen";
import { Card, T, useLarge } from "@/components/ui";
import { keptBoard, loadBoard, rpc, type BoardRow } from "@/lib/api";
import { useGame } from "@/lib/game";
import { useLoad } from "@/lib/load";
import { C } from "@/lib/theme";

const rankOf = (p: number) => { let r = RANKS[0][1]; RANKS.forEach((x) => { if (p >= x[0]) r = x[1]; }); return r; };

export default function Classement() {
  const { S, boardPts, points } = useGame();
  const insets = useSafeAreaInsets(), large = useLarge();
  const line: ViewStyle = { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", columnGap: 12 };
  const [rows, setRows] = useState<BoardRow[] | null>(null);
  const [mine, setMine] = useState<{ pos: number; total: number } | null>(null);
  const [pull, setPull] = useState(false);

  // Le dernier classement vu s'affiche tout de suite, puis se met à jour sans bruit
  useEffect(() => { keptBoard().then((r) => { if (r) setRows((now) => now || r); }); }, []);
  const load = useLoad(async () => {
    const r = await loadBoard();
    setRows(r);
    if (!r.some((x) => x.pseudo === S.pseudo)) rpc("board_position", { p_points: boardPts }).then(setMine).catch(() => {});
    return true;
  });
  // Tirer vers le bas : la roue se pose sous l'encoche (progressViewOffset), pas derrière
  const onPull = () => { setPull(true); load.retry().finally(() => setPull(false)); };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <FlatList
        data={rows || []}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 30, paddingHorizontal: 20, gap: 8 }}
        refreshControl={<RefreshControl refreshing={pull} onRefresh={onPull} tintColor={C.accent} progressViewOffset={insets.top} />}
        ListHeaderComponent={
          <View style={{ gap: 14, marginBottom: 8 }}>
            <Head back title="Classement" />
            <T size={15} color={C.muted} style={{ lineHeight: 21 }}>Seuls les points prouvés comptent ici : par GPS, par ton téléphone ou ta chaîne YouTube.</T>
            <Card accessible style={line}>
              <T w="semibold" size={15}>Tes points prouvés</T>
              <T size={14} color={C.muted}><T w="bold" size={15} color={C.tint}>{fmt(boardPts)}</T> sur {fmt(points.total)}</T>
            </Card>
            {mine ? (
              <Card accessible style={line}>
                <T w="semibold" size={15}>Ta place</T>
                <T w="bold" size={15} color={C.tint}>{mine.pos}e sur {fmt(mine.total)}</T>
              </Card>
            ) : null}
            {rows ? (load.miss ? <Partly load={load} text="Pas de réponse : c'est le dernier classement vu." /> : null) : load.miss ? <Failed load={load} /> : <SkelBoard />}
            {rows && !rows.length ? <Empty icon="trophy" text="Personne ici pour l'instant. Débloque un lieu, et la première place est à toi !" /> : null}
          </View>
        }
        renderItem={({ item: r, index }) => {
          const me = r.pseudo === S.pseudo, pts = <T w="bold" size={15}>{fmt(r.points)}<T size={13} color={C.muted}> pts</T></T>;
          const who = (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <T w="bold" size={15} color={index < 3 ? C.tint : C.muted} style={{ minWidth: 26, textAlign: "center" }}>{index + 1}</T>
              <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: r.color || C.s3, alignItems: "center", justifyContent: "center" }}>
                <T size={22} maxFontSizeMultiplier={1.2}>{r.avatar || "🧭"}</T>
              </View>
            </View>
          );
          return (
            <View style={[{ gap: 12, padding: 12, borderRadius: 18, backgroundColor: me ? C.s2 : C.s1, borderWidth: me ? 1 : 0, borderColor: C.accent }, large ? null : { flexDirection: "row", alignItems: "center" }]}
              accessible accessibilityLabel={"Place " + (index + 1) + ", " + r.pseudo + (me ? ", toi" : "") + ", " + fmt(r.points) + " points"}>
              {who}
              <View style={large ? null : { flex: 1 }}>
                <T w="semibold" size={16} numberOfLines={1}>{r.pseudo}{r.plus ? <T w="bold" size={13} color={C.tint}>  +</T> : null}</T>
                <T size={13} color={C.muted} numberOfLines={large ? undefined : 1}>{r.title || (r.rank != null && RANKS[r.rank] ? RANKS[r.rank][1] : rankOf(r.points))} · {r.count} {r.count > 1 ? "hauts faits" : "haut fait"}</T>
                {large ? pts : null}
              </View>
              {large ? null : pts}
            </View>
          );
        }}
      />
    </View>
  );
}
