// Ton profil : avatar, rang, chiffres, d'où viennent tes points, vitrine, tes collections (par thème, puis tes villes), le classement, tes souvenirs, ta liste de rêves, ta chaîne YouTube, le rappel et ton compte.
import {
  AVATARS, COLORS, allTitles, cityByName, cityCollection, dreamsTitle, fmt, legends, listStats, ofCity, themeCollections, type Achievement, type PointsBreakdown, type Spot,
  type ThemeAlbum,
} from "@dehors/core";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, Switch, View } from "react-native";
import { openCollection, openFiche, openTheme } from "@/components/rows";
import { Screen } from "@/components/screen";
import { Bar, Card, Chip, CollectionMedal, Icon, Medal, Press, SectionHead, T } from "@/components/ui";
import { subsLabel, useGame } from "@/lib/game";
import { useSouvenirs } from "@/lib/photo";
import { reminderAvailable } from "@/lib/reminder";
import { C } from "@/lib/theme";

/** Une ville visitée : sa médaille (ou la couronne de sa Légende) et où en est sa collection. */
function CityLine({ city, last }: { city: string; last?: boolean }) {
  const { S, byId, spotsCity } = useGame();
  const [spots, setSpots] = useState<Spot[] | null>(null);
  useEffect(() => { spotsCity(city).then(setSpots); }, [city]); // eslint-disable-line react-hooks/exhaustive-deps
  const c = cityByName(city);
  const col = c && spots ? cityCollection(c, spots, byId, S) : null;
  const legend = legends(S).some((x) => x.city === city);
  return (
    <Press onPress={() => openCollection(city)} accessibilityRole="button"
      accessibilityLabel={"Collection " + ofCity(city) + (col ? ", " + col.all.got + " sur " + col.all.items.length : "") + (legend ? ", Légende" : "")}
      style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }}>
      <CollectionMedal level={col ? col.all.medal : 0} icon="city" legend={legend} size={42} />
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
          <T w="semibold" size={16} numberOfLines={1} style={{ flex: 1 }}>{city}</T>
          <T size={13} color={C.muted}>{col ? col.all.got + " / " + col.all.items.length : "…"}</T>
        </View>
        <Bar pct={col && col.all.items.length ? (col.all.got / col.all.items.length) * 100 : 0} height={5} />
      </View>
      <Icon name="chevron" size={18} color={C.faint} />
    </Press>
  );
}

const MEDAL_OF = ["", "de bronze", "d'argent", "d'or"];

/** Une collection par thème, en carte : sa médaille, son nom et où elle en est. */
function ThemeCard({ al }: { al: ThemeAlbum }) {
  return (
    <Press onPress={() => openTheme(al.k)} accessibilityRole="button"
      accessibilityLabel={"Collection " + al.title + ", " + al.got + " sur " + al.items.length + (al.medal ? ", médaille " + MEDAL_OF[al.medal] : "")}>
      <Card pad={14} style={{ width: 150, gap: 10 }}>
        <CollectionMedal level={al.medal} icon={al.icon} size={44} />
        <T w="bold" size={15} numberOfLines={2} style={{ minHeight: 38, lineHeight: 19 }}>{al.title}</T>
        <View style={{ gap: 6 }}>
          <T size={13} color={C.muted}>{al.got} / {al.items.length}</T>
          <Bar pct={(al.got / al.items.length) * 100} height={5} />
        </View>
      </Card>
    </Press>
  );
}

/** D'où viennent tes points : une barre en trois couleurs, puis le détail. Le classement ne garde que les prouvés. */
function PointsCard({ b }: { b: PointsBreakdown }) {
  const parts = [
    { label: "Prouvés sur place", v: b.proven, col: C.lemon, sub: [[b.places, "Lieux"], [b.phone, "Téléphone"], [b.more, "Autres"]].filter(([v]) => v).map(([v, l]) => l + " " + fmt(+v)).join(" · ") },
    { label: "Sur l'honneur", v: b.honor, col: C.honor, sub: b.daily.n ? "Dont " + b.daily.n + (b.daily.n > 1 ? " défis" : " défi") + " du jour : " + fmt(b.daily.pts) + " pts" : "" },
    { label: "Bonus", v: b.other, col: C.faint, sub: "Liste de rêves, secrets et saison" },
  ].filter((p) => p.v > 0);
  return (
    <Card style={{ gap: 14 }}>
      <T w="bold" size={17} accessibilityRole="header">D&apos;où viennent tes points</T>
      <View style={{ flexDirection: "row", height: 10, borderRadius: 5, overflow: "hidden", gap: 2 }}>
        {parts.map((p) => <View key={p.label} style={{ flex: p.v, backgroundColor: p.col }} />)}
      </View>
      {parts.map((p) => (
        <View key={p.label} style={{ flexDirection: "row", gap: 10 }} accessible accessibilityLabel={p.label + ", " + p.v + " points" + (p.sub ? ". " + p.sub : "")}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: p.col, marginTop: 6 }} />
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <T w="semibold" size={15}>{p.label}</T>
              <T w="bold" size={15}>{fmt(p.v)} pts</T>
            </View>
            {p.sub ? <T size={13} color={C.muted}>{p.sub}</T> : null}
          </View>
        </View>
      ))}
      <T size={13} color={C.muted} style={{ lineHeight: 18 }}>Ton rang compte tous tes points. Le classement, lui, ne garde que les prouvés : personne ne peut y tricher.</T>
    </Card>
  );
}

function Row({ icon, label, detail, onPress, last }: { icon: string; label: string; detail?: string; onPress: () => void; last?: boolean }) {
  return (
    <Press onPress={onPress} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 15, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }}>
      <Icon name={icon} size={22} color={C.lemon} />
      <T w="semibold" size={16} numberOfLines={1}>{label}</T>
      {/* Le détail prend la place qui reste (et se coupe s'il le faut) : le nom ne passe plus à la ligne */}
      <T size={14} color={C.muted} numberOfLines={1} style={{ flex: 1, textAlign: "right" }}>{detail || ""}</T>
      <Icon name="chevron" size={18} color={C.faint} />
    </Press>
  );
}

export default function Profil() {
  const { S, T: tot, R, F, byId, plus, ctx, publicMe, setProfile, remind, setReminder, boardPts, points, youtube, account } = useGame();
  const [edit, setEdit] = useState(false);
  const [allCities, setAllCities] = useState(false);
  const me = publicMe();
  const ls = listStats(S, byId);
  // La vitrine choisie, sinon les derniers hauts faits débloqués
  const chosen = (S.profile.showcase || []).filter((id) => S.unlocked[id] && byId[id]);
  const recent = Object.entries(S.unlocked).sort((a, b) => b[1].at - a[1].at).map(([id]) => byId[id]).filter(Boolean);
  const vitrine: Achievement[] = (chosen.length ? chosen.map((id) => byId[id]) : recent).slice(0, me.plus ? 6 : 3);
  const titles = allTitles(S, plus, ctx.now).filter((t) => t[2]);
  // Tes villes, de la plus récemment visitée à la plus ancienne
  const lastAt: Record<string, number> = {};
  S.checkins.forEach((c) => { if (c.city) lastAt[c.city] = Math.max(lastAt[c.city] || 0, c.at); });
  const cities = Object.keys(S.unlocked).filter((id) => id.startsWith("ville:") && cityByName(id.slice(6))).map((id) => id.slice(6))
    .sort((a, b) => (lastAt[b] || S.unlocked["ville:" + b].at) - (lastAt[a] || S.unlocked["ville:" + a].at));
  const shown = allCities ? cities : cities.slice(0, 5);
  const themes = themeCollections(byId, S);
  const souvenirs = Object.keys(useSouvenirs()).length;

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
          <T w="semibold" size={14} color={C.muted}>Avatar</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {AVATARS.map((a) => (
              <Press key={a} onPress={() => setProfile({ avatar: a })} accessibilityLabel={"Avatar " + a}
                style={{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: me.avatar === a ? C.ink : C.s2 }}>
                <T size={26}>{a}</T>
              </Press>
            ))}
          </ScrollView>
          <T w="semibold" size={14} color={C.muted}>Couleur</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {COLORS.map(([n, c]) => (
              <Press key={c} onPress={() => setProfile({ color: c })} accessibilityLabel={"Couleur " + n}
                style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c, borderWidth: 3, borderColor: me.color === c ? C.ink : "transparent" }} />
            ))}
          </ScrollView>
          {titles.length ? (
            <>
              <T w="semibold" size={14} color={C.muted}>Titre</T>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <Chip label="Aucun" on={!S.profile.title} onPress={() => setProfile({ title: "" })} />
                {titles.map(([id, t]) => <Chip key={id} label={t} on={S.profile.title === id} onPress={() => setProfile({ title: id })} />)}
              </View>
            </>
          ) : null}
          <T size={13} color={C.muted}>Pour choisir ta vitrine, ouvre un haut fait débloqué et touche « Mettre en vitrine ».</T>
        </Card>
      ) : null}

      {/* Tes chiffres : centrés et sur une seule ligne (« hauts faits » passait à la ligne, calé à gauche) */}
      <View style={{ flexDirection: "row", gap: 8 }}>
        {[[fmt(tot.pts), "points"], [String(tot.got), "hauts faits"], [String(F.cities), F.cities > 1 ? "villes" : "ville"], [String(F.countries), "pays"]].map(([v, l]) => (
          <Card key={l} pad={0} style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 2, paddingVertical: 12, paddingHorizontal: 4 }}>
            <T w="bold" size={20} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ alignSelf: "stretch", textAlign: "center" }}>{v}</T>
            <T size={12} color={C.muted} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ alignSelf: "stretch", textAlign: "center" }}>{l}</T>
          </Card>
        ))}
      </View>

      {points.total ? <PointsCard b={points} /> : null}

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

      {/* Tes collections : par thème (stades, merveilles, saveurs…), puis celles de tes villes */}
      <SectionHead title="Tes collections" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0, marginHorizontal: -20 }}
        contentContainerStyle={{ gap: 10, paddingHorizontal: 20 }}>
        {themes.map((al) => <ThemeCard key={al.k} al={al} />)}
      </ScrollView>
      {cities.length ? (
        <Card pad={4} style={{ paddingHorizontal: 16 }}>
          {shown.map((c, i) => <CityLine key={c} city={c} last={i === shown.length - 1 && cities.length <= 5} />)}
          {cities.length > 5 ? (
            <Press onPress={() => setAllCities(!allCities)} accessibilityRole="button" style={{ paddingVertical: 14, alignItems: "center" }}>
              <T w="semibold" size={14} color={C.lemon}>{allCities ? "Réduire" : "Voir tes " + cities.length + " villes"}</T>
            </Press>
          ) : null}
        </Card>
      ) : null}

      <Card pad={4} style={{ paddingHorizontal: 16 }}>
        <Row icon="trophy" label="Classement" detail={fmt(boardPts) + " pts"} onPress={() => router.push("/classement")} />
        <Row icon="camera" label="Tes souvenirs" detail={souvenirs ? souvenirs + (souvenirs > 1 ? " photos" : " photo") : "Défis du jour"} onPress={() => router.push("/souvenirs")} />
        <Row icon="star" label={dreamsTitle(S)} detail={ls.total ? ls.done + " / " + ls.total : undefined} onPress={() => router.push("/liste")} />
        <Row icon="play" label="Ta chaîne YouTube" detail={youtube ? subsLabel(youtube.subs) : "À relier"} onPress={() => router.push("/youtube")} />
        {reminderAvailable ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: C.line }}>
            <Icon name="bell" size={22} color={C.lemon} />
            <View style={{ flex: 1 }}>
              <T w="semibold" size={16}>Rappel du soir</T>
              <T size={13} color={C.muted}>À 19 h, si ta série est en danger</T>
            </View>
            <Switch value={remind === "on"} onValueChange={(v) => { setReminder(v); }} accessibilityLabel="Rappel du soir"
              trackColor={{ true: C.lemon, false: C.s3 }} thumbColor={C.ink} ios_backgroundColor={C.s3} />
          </View>
        ) : null}
        {account.ok && !account.email ? <Row icon="lock" label="Sécurise ta progression" detail="Relie ton e-mail, sans mot de passe" onPress={() => router.push("/securite")} /> : null}
        <Row icon="key" label="Ton compte" detail={account.email ? "Relié à " + account.email : "Code de récupération"} onPress={() => router.push("/compte")} last />
      </Card>
    </Screen>
  );
}
