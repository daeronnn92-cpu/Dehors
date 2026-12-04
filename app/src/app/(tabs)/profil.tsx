// Ton profil : avatar, rang, chiffres, vitrine, puis le classement, Ma liste et ton compte.
import { AVATARS, COLORS, allTitles, fmt, listStats, listTitle, type Achievement } from "@dehors/core";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { openFiche } from "@/components/rows";
import { Screen } from "@/components/screen";
import { Card, Chip, Icon, Medal, Press, SectionHead, T } from "@/components/ui";
import { useGame } from "@/lib/game";
import { C } from "@/lib/theme";

function Row({ icon, label, detail, onPress, last }: { icon: string; label: string; detail?: string; onPress: () => void; last?: boolean }) {
  return (
    <Press onPress={onPress} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 15, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }}>
      <Icon name={icon} size={22} color={C.lemon} />
      <T w="semibold" size={16} style={{ flex: 1 }}>{label}</T>
      {detail ? <T size={14} color={C.muted}>{detail}</T> : null}
      <Icon name="chevron" size={18} color={C.faint} />
    </Press>
  );
}

export default function Profil() {
  const { S, T: tot, R, F, byId, plus, ctx, publicMe, setProfile } = useGame();
  const [edit, setEdit] = useState(false);
  const me = publicMe();
  const ls = listStats(S, byId);
  // La vitrine choisie, sinon les derniers hauts faits débloqués
  const chosen = (S.profile.showcase || []).filter((id) => S.unlocked[id] && byId[id]);
  const recent = Object.entries(S.unlocked).sort((a, b) => b[1].at - a[1].at).map(([id]) => byId[id]).filter(Boolean);
  const vitrine: Achievement[] = (chosen.length ? chosen.map((id) => byId[id]) : recent).slice(0, me.plus ? 6 : 3);
  const titles = allTitles(S, plus, ctx.now).filter((t) => t[2]);

  return (
    <Screen title="Profil" right={<Press onPress={() => setEdit(!edit)} hitSlop={10} accessibilityRole="button"><T w="semibold" size={15} color={C.lemon}>{edit ? "Terminé" : "Modifier"}</T></Press>}>
      <View style={{ alignItems: "center", gap: 8, paddingVertical: 6 }}>
        <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: me.color, alignItems: "center", justifyContent: "center" }}>
          <T size={50}>{me.avatar}</T>
        </View>
        <T w="black" size={26}>{S.pseudo}</T>
        <T size={15} color={C.muted}>{me.title ? me.title + " · " : ""}{R.cur[1]}</T>
      </View>

      {edit ? (
        <Card style={{ gap: 14 }}>
          <T w="semibold" size={14} color={C.muted}>AVATAR</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {AVATARS.map((a) => (
              <Press key={a} onPress={() => setProfile({ avatar: a })} accessibilityLabel={"Avatar " + a}
                style={{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: me.avatar === a ? C.ink : C.s2 }}>
                <T size={26}>{a}</T>
              </Press>
            ))}
          </ScrollView>
          <T w="semibold" size={14} color={C.muted}>COULEUR</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {COLORS.map(([n, c]) => (
              <Press key={c} onPress={() => setProfile({ color: c })} accessibilityLabel={"Couleur " + n}
                style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c, borderWidth: 3, borderColor: me.color === c ? C.ink : "transparent" }} />
            ))}
          </ScrollView>
          {titles.length ? (
            <>
              <T w="semibold" size={14} color={C.muted}>TITRE</T>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <Chip label="Aucun" on={!S.profile.title} onPress={() => setProfile({ title: "" })} />
                {titles.map(([id, t]) => <Chip key={id} label={t} on={S.profile.title === id} onPress={() => setProfile({ title: id })} />)}
              </View>
            </>
          ) : null}
          <T size={13} color={C.muted}>Pour choisir ta vitrine, ouvre un haut fait débloqué et touche « Mettre en vitrine ».</T>
        </Card>
      ) : null}

      <View style={{ flexDirection: "row", gap: 10 }}>
        {[[fmt(tot.pts), "points"], [String(tot.got), "hauts faits"], [String(F.cities), F.cities > 1 ? "villes" : "ville"], [String(F.countries), "pays"]].map(([v, l]) => (
          <Card key={l} pad={12} style={{ flex: 1, alignItems: "center", gap: 2 }}>
            <T w="bold" size={20}>{v}</T>
            <T size={12} color={C.muted}>{l}</T>
          </Card>
        ))}
      </View>

      {vitrine.length ? (
        <>
          <SectionHead title="Vitrine" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {vitrine.map((a) => (
              <Press key={a.id} onPress={() => openFiche(a.id)} style={{ width: "31%", flexGrow: 1 }}>
                <Card pad={12} style={{ alignItems: "center", gap: 8 }}>
                  <Medal a={a} on size={48} />
                  <T w="semibold" size={13} numberOfLines={2} style={{ textAlign: "center" }}>{a.title}</T>
                </Card>
              </Press>
            ))}
          </View>
        </>
      ) : null}

      <Card pad={4} style={{ paddingHorizontal: 16 }}>
        <Row icon="trophy" label="Classement" onPress={() => router.push("/classement")} />
        <Row icon="star" label={listTitle(S)} detail={ls.total ? ls.done + " / " + ls.total : undefined} onPress={() => router.push("/liste")} />
        <Row icon="key" label="Ton compte" detail="Code de récupération" onPress={() => router.push("/compte")} last />
      </Card>
    </Screen>
  );
}
