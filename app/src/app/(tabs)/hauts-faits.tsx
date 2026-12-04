// Tous les hauts faits, par catégorie. Appui long sur un haut fait « sur l'honneur » pour le valider.
import { CATS, normTxt, seasonInfo, type Achievement } from "@dehors/core";
import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, SectionList, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AchRow } from "@/components/rows";
import { Chip, Icon, T } from "@/components/ui";
import { useGame } from "@/lib/game";
import { C, F } from "@/lib/theme";

export default function HautsFaits() {
  const { L, F: facts, S, T: tot, ctx, honor } = useGame();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ cat?: string }>();
  const [cat, setCat] = useState(params.cat || "voyage");
  const [q, setQ] = useState("");
  // Ouvert depuis l'accueil avec une catégorie (la saison) : on y va
  const [lastParam, setLastParam] = useState(params.cat);
  if (params.cat !== lastParam) { setLastParam(params.cat); if (params.cat) setCat(params.cat); }
  const si = seasonInfo(ctx.now);

  // Les hauts faits visibles d'une catégorie : la saison en cours seulement, les autres saisons si on les a eues
  const shown = (a: Achievement) => (a.cat === "saison" ? a.season === si.key || !!S.unlocked[a.id] : true);
  const cats = useMemo(() => CATS.map((c) => {
    const list = L.filter((a) => a.cat === c.id && shown(a));
    return { ...c, n: list.length, got: list.filter((a) => S.unlocked[a.id]).length };
  }).filter((c) => c.n), [L, S]); // eslint-disable-line react-hooks/exhaustive-deps

  const sections = useMemo(() => {
    const n = normTxt(q);
    const list = L.filter((a) => (n.length >= 2 ? !(a.hidden && !S.unlocked[a.id]) && normTxt(a.title + " " + a.desc).includes(n) : a.cat === cat && shown(a)));
    const by: Record<string, Achievement[]> = {};
    list.forEach((a) => { (by[a.sub] = by[a.sub] || []).push(a); });
    // Les hauts faits à faire d'abord, ceux déjà faits ensuite
    return Object.entries(by).map(([title, data]) => ({ title, got: data.filter((a) => S.unlocked[a.id]).length, data: data.slice().sort((x, y) => +!!S.unlocked[x.id] - +!!S.unlocked[y.id]) }));
  }, [L, S, cat, q]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top + 8 }}>
      <View style={{ paddingHorizontal: 20, gap: 4 }}>
        <T w="black" size={32} style={{ letterSpacing: -0.5 }} accessibilityRole="header">Hauts faits</T>
        <T size={14} color={C.muted}>{tot.got} sur {tot.total} · {tot.pct} %</T>
      </View>
      <View style={{ marginHorizontal: 20, marginTop: 14, flexDirection: "row", alignItems: "center", gap: 10, height: 46, borderRadius: 14, backgroundColor: C.s1, paddingHorizontal: 14 }}>
        <Icon name="search" size={18} color={C.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder="Chercher un haut fait" placeholderTextColor={C.faint} autoCorrect={false}
          accessibilityLabel="Chercher un haut fait" style={{ flex: 1, color: C.ink, fontFamily: F.medium, fontSize: 15, height: 46 }} />
      </View>
      {q.length < 2 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginTop: 12 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
          {cats.map((c) => <Chip key={c.id} label={(c.id === "saison" ? si.label : c.label) + "  " + c.got + "/" + c.n} on={cat === c.id} onPress={() => setCat(c.id)} />)}
        </ScrollView>
      ) : null}
      <SectionList
        sections={sections}
        keyExtractor={(a) => a.id}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 110 }}
        initialNumToRender={14}
        renderSectionHeader={({ section }) => (
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", paddingTop: 22, paddingBottom: 4 }}>
            <T w="bold" size={17} style={{ flex: 1 }} numberOfLines={1}>{section.title}</T>
            <T size={13} color={C.muted}>{section.got}/{section.data.length}</T>
          </View>
        )}
        renderItem={({ item: a, index, section }) => (
          <AchRow a={a} last={index === section.data.length - 1} prog={a.prog ? a.prog(facts) : null}
            sub={a.honor && !S.unlocked[a.id] ? a.desc + " · appui long pour valider" : undefined}
            onLongPress={a.honor && !S.unlocked[a.id] ? () => honor(a.id) : undefined} />
        )}
        ListEmptyComponent={<T size={15} color={C.muted} style={{ paddingTop: 30, textAlign: "center" }}>Aucun haut fait trouvé.</T>}
      />
    </View>
  );
}
