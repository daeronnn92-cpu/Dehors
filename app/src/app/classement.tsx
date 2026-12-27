// Le classement : les 50 meilleurs, et ta place si tu n'y es pas encore.
// Seuls les hauts faits prouvés comptent (GPS, téléphone, lieux partenaires, chaîne YouTube) ; le rang affiché compte tout.
// L'en-tête le dit, avec tes points prouvés sur tous tes points (le détail est dans le profil).
import { RANKS, fmt } from "@dehors/core";
import { useCallback, useEffect, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SkelBoard } from "@/components/skeleton";
import { Card, RoundButton, T } from "@/components/ui";
import { keptBoard, loadBoard, rpc, type BoardRow } from "@/lib/api";
import { useGame } from "@/lib/game";
import { C } from "@/lib/theme";
import { router } from "expo-router";

const rankOf = (p: number) => { let r = RANKS[0][1]; RANKS.forEach((x) => { if (p >= x[0]) r = x[1]; }); return r; };

export default function Classement() {
  const { S, boardPts, points } = useGame();
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<BoardRow[] | null>(null);
  const [err, setErr] = useState(false);
  const [mine, setMine] = useState<{ pos: number; total: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const fetchBoard = useCallback(() => loadBoard().then((r) => {
    setRows(r); setErr(false);
    if (!r.some((x) => x.pseudo === S.pseudo)) rpc("board_position", { p_points: boardPts }).then(setMine).catch(() => {});
  }).catch(() => setErr(true)), [S.pseudo, boardPts]);
  const load = () => { setBusy(true); fetchBoard().finally(() => setBusy(false)); };
  // Le dernier classement vu s'affiche tout de suite, puis se met à jour sans bruit
  useEffect(() => { keptBoard().then((r) => { if (r) setRows((now) => now || r); }); fetchBoard(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <FlatList
        data={rows || []}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 30, paddingHorizontal: 20, gap: 8 }}
        refreshControl={<RefreshControl refreshing={busy && !!rows} onRefresh={load} tintColor={C.accent} />}
        ListHeaderComponent={
          <View style={{ gap: 14, marginBottom: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <RoundButton icon="back" label="Retour" onPress={() => router.back()} />
              <T w="black" size={24} accessibilityRole="header">Classement</T>
            </View>
            <T size={14} color={C.muted} style={{ lineHeight: 20 }}>Ici, seuls les points prouvés comptent : lieux visités, défis du téléphone, lieux partenaires et chaîne YouTube. L&apos;honneur et les défis du jour comptent pour ton rang, pas ici.</T>
            <Card style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
              <T w="semibold" size={15}>Tes points prouvés</T>
              <T size={14} color={C.muted}><T w="bold" size={15} color={C.tint}>{fmt(boardPts)}</T> sur {fmt(points.total)}</T>
            </Card>
            {mine ? (
              <Card style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <T w="semibold" size={15}>Ta place</T>
                <T w="bold" size={15} color={C.tint}>{mine.pos}e sur {fmt(mine.total)}</T>
              </Card>
            ) : null}
            {!rows && !err ? <SkelBoard /> : null}
            {err ? <T size={15} color={C.muted}>{rows ? "Pas de réseau : voici le dernier classement vu." : "Classement indisponible."} Vérifie ta connexion et tire vers le bas pour réessayer.</T> : null}
          </View>
        }
        renderItem={({ item: r, index }) => {
          const me = r.pseudo === S.pseudo;
          return (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 18, backgroundColor: me ? C.s2 : C.s1, borderWidth: me ? 1 : 0, borderColor: C.accent }}
              accessible accessibilityLabel={(index + 1) + "e, " + r.pseudo + ", " + r.points + " points"}>
              <T w="bold" size={15} color={index < 3 ? C.tint : C.muted} style={{ width: 26, textAlign: "center" }}>{index + 1}</T>
              <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: r.color || C.s3, alignItems: "center", justifyContent: "center" }}>
                <T size={22}>{r.avatar || "🧭"}</T>
              </View>
              <View style={{ flex: 1 }}>
                <T w="semibold" size={16} numberOfLines={1}>{r.pseudo}{r.plus ? <T w="bold" size={13} color={C.tint}>  +</T> : null}</T>
                <T size={12} color={C.muted} numberOfLines={1}>{r.title || (r.rank != null && RANKS[r.rank] ? RANKS[r.rank][1] : rankOf(r.points))} · {r.count} hauts faits</T>
              </View>
              <T w="bold" size={15}>{fmt(r.points)}<T size={12} color={C.muted}> pts</T></T>
            </View>
          );
        }}
      />
    </View>
  );
}
