// Ton profil : avatar, rang, chiffres, d'où viennent tes points, vitrine, tes collections (par thème, puis tes villes), le classement, inviter un ami, tes souvenirs, ta chaîne YouTube, le rappel, l'apparence (Auto, Clair, Sombre), ton compte et « À propos ».
// Ta liste de rêves est dans l'onglet Hauts faits, avec ce qu'il y a à faire.
import {
  AVATARS, COLORS, allTitles, cityByName, cityCollection, fmt, legends, ofCity, themeCollections, type Achievement, type PointsBreakdown, type Spot,
  type ThemeAlbum,
} from "@dehors/core";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { openCollection, openFiche, openTheme } from "@/components/rows";
import { Later, Screen, useKeptScroll } from "@/components/screen";
import { Bar, Card, Chip, CollectionMedal, Icon, Medal, Press, SectionHead, SetIcon, SetRow, SwitchRow, T, useLarge } from "@/components/ui";
import { askAuto } from "@/lib/ask";
import { autoAvailable } from "@/lib/auto";
import { subsLabel, useGame } from "@/lib/game";
import { useLoad } from "@/lib/load";
import { useSouvenirs } from "@/lib/photo";
import { reminderAvailable } from "@/lib/reminder";
import { useToSee } from "@/lib/report";
import { invite } from "@/lib/share";
import { useAppearance, type Mode } from "@/lib/appearance";
import { store } from "@/lib/store";
import { C } from "@/lib/theme";
import { asPicked } from "@/lib/voice";
import { useAccess } from "@/lib/where";

/** Une ville visitée : sa médaille (ou la couronne de sa Légende) et où en est sa collection. */
function CityLine({ city, last }: { city: string; last?: boolean }) {
  const { S, byId, spotsCity } = useGame();
  const [spots, setSpots] = useState<Spot[] | null>(null);
  const load = useLoad(async () => { const r = await spotsCity(city); if (r.sure) setSpots(r.list); return r.sure; }, city);
  const c = cityByName(city);
  const col = c && spots ? cityCollection(c, spots, byId, S) : null;
  const legend = legends(S).some((x) => x.city === city), large = useLarge();
  return (
    <Press onPress={() => openCollection(city)} accessibilityRole="button"
      accessibilityLabel={"Collection " + ofCity(city) + (col ? ", " + col.all.got + " sur " + col.all.items.length : load.miss ? ", hors ligne" : "") + (legend ? ", Légende" : "")}
      style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }}>
      <CollectionMedal level={col ? col.all.medal : 0} icon="city" legend={legend} size={42} />
      <View style={{ flex: 1, gap: 6 }}>
        <View style={large ? null : { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
          <T w="semibold" size={16} numberOfLines={large ? 3 : 1} style={large ? null : { flex: 1 }}>{city}</T>
          {!col && load.miss ? <Icon name="cloudoff" size={16} color={C.muted} /> : <T size={13} color={C.muted}>{col ? col.all.got + " / " + col.all.items.length : "…"}</T>}
        </View>
        <Bar pct={col && col.all.items.length ? (col.all.got / col.all.items.length) * 100 : 0} height={5} />
      </View>
      <Icon name="chevron" size={18} color={C.faint} />
    </Press>
  );
}

const MEDAL_OF = ["", "de bronze", "d'argent", "d'or"];
/** La couleur des points bonus (le lilas de la Culture). */
const BONUS = "#C8B8F6";

/** Une collection par thème, en carte : sa médaille, son nom et où elle en est. */
function ThemeCard({ al }: { al: ThemeAlbum }) {
  const large = useLarge();
  return (
    <Press onPress={() => openTheme(al.k)} accessibilityRole="button"
      accessibilityLabel={"Collection " + al.title + ", " + al.got + " sur " + al.items.length + (al.medal ? ", médaille " + MEDAL_OF[al.medal] : "")}>
      <Card pad={14} style={{ width: large ? 272 : 150, gap: 10 }}>
        <CollectionMedal level={al.medal} icon={al.icon} size={44} />
        <T w="bold" size={15} numberOfLines={large ? 3 : 2} maxFontSizeMultiplier={2} style={{ minHeight: 38, lineHeight: 19 }}>{al.title}</T>
        <View style={{ gap: 6 }}>
          <T size={13} color={C.muted}>{al.got} / {al.items.length}</T>
          <Bar pct={(al.got / al.items.length) * 100} height={5} />
        </View>
      </Card>
    </Press>
  );
}

/** D'où viennent tes points : trois médailles, comme un tableau des scores (prouvés, sur l'honneur, bonus). */
function PointsCard({ b }: { b: PointsBreakdown }) {
  const parts = [
    { k: "p", icon: "pin", col: C.lemon, v: b.proven, label: "Prouvés", sub: "par GPS ou ton téléphone" },
    { k: "h", icon: "hand", col: C.honor, v: b.honor, label: "Sur l'honneur", sub: b.daily.n ? "dont " + b.daily.n + (b.daily.n > 1 ? " défis" : " défi") + " du jour" : "ta parole suffit" },
    { k: "b", icon: "spark", col: BONUS, v: b.other, label: "Bonus", sub: "liste, secrets, saison" },
  ].filter((p) => p.v > 0);
  // Trois colonnes ; l'une sous l'autre avec les plus grandes lettres
  const large = useLarge(), lines = large ? undefined : 1;
  return (
    <Card style={{ gap: 16 }}>
      <T w="bold" size={17} accessibilityRole="header">D&apos;où viennent tes points</T>
      <View style={large ? { gap: 22 } : { flexDirection: "row", gap: 6 }}>
        {parts.map((p) => (
          <View key={p.k} style={large ? { gap: 2 } : { flex: 1, alignItems: "center", gap: 4 }} accessible accessibilityLabel={p.label + " : " + fmt(p.v) + " points, " + p.sub}>
            <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: p.col, alignItems: "center", justifyContent: "center", marginBottom: 4 }}>
              <Icon name={p.icon} size={27} color={C.on} stroke={2.2} />
            </View>
            <T w="black" size={23} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{fmt(p.v)}</T>
            <T w="semibold" size={14} numberOfLines={lines} adjustsFontSizeToFit={!large} minimumFontScale={0.85}>{p.label}</T>
            <T size={13} color={C.muted} numberOfLines={large ? undefined : 2} style={large ? null : { textAlign: "center", lineHeight: 16 }}>{p.sub}</T>
          </View>
        ))}
      </View>
      <View style={{ backgroundColor: C.s2, borderRadius: 16, paddingVertical: 11, paddingHorizontal: 14 }}>
        <T size={13} color={C.ink2} style={{ lineHeight: 18, textAlign: "center" }}>Au classement, seuls tes points prouvés comptent. Ton rang, lui, compte tout.</T>
      </View>
    </Card>
  );
}

/** Apparence : Auto (comme le téléphone), Clair ou Sombre. */
function Appearance() {
  const { mode, setMode } = useAppearance(), large = useLarge();
  const opts: [Mode, string][] = [["auto", "Auto"], ["light", "Clair"], ["dark", "Sombre"]];
  return (
    <View style={{ paddingVertical: 12, gap: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <SetIcon name={mode === "light" ? "sun" : "moon"} />
        <View style={{ flex: 1 }}>
          <T w="semibold" size={16}>Apparence</T>
          <T size={13} color={C.muted}>{mode === "auto" ? "Comme ton téléphone" : mode === "light" ? "Toujours claire" : "Toujours sombre"}</T>
        </View>
      </View>
      <View style={{ flexDirection: large ? "column" : "row", backgroundColor: C.s2, borderRadius: 14, padding: 4 }}>
        {opts.map(([k, l]) => (
          <Press key={k} onPress={() => { if (k !== mode) setMode(k); }} {...asPicked(mode === k)}
            style={{ flex: large ? undefined : 1, minHeight: 44, paddingVertical: large ? 6 : 0, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: mode === k ? C.ink : "transparent" }}>
            <T w="semibold" size={14} color={mode === k ? C.bg : C.muted}>{l}</T>
          </Press>
        ))}
      </View>
    </View>
  );
}

/** « Modifier » est ouvert. Gardé hors de l'écran : choisir une couleur redessine toute l'app, et le panneau doit rester ouvert
 *  pour en essayer une autre. */
const editing = store(false);

/** Une rangée de choix (avatars, couleurs), qui garde sa place elle aussi. */
function Choices({ name, children }: { name: string; children: ReactNode }) {
  const [start, moved] = useKeptScroll(name);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentOffset={{ x: start, y: 0 }} onScroll={(e) => moved(e.nativeEvent.contentOffset.x)}
      scrollEventThrottle={32} contentContainerStyle={{ gap: 8 }}>
      {children}
    </ScrollView>
  );
}

export default function Profil() {
  return <Later turn={3}><ProfilPage /></Later>;
}

function ProfilPage() {
  const { S, T: tot, R, F, byId, plus, ctx, publicMe, setProfile, remind, setReminder, auto, setAuto, say, boardPts, points, youtube, account } = useGame();
  const access = useAccess();
  const edit = editing.useValue(), large = useLarge();
  const [allCities, setAllCities] = useState(false);
  const toSee = useToSee(); // administrateurs : les lieux signalés à regarder
  const me = publicMe();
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
    <Screen title="Profil" keep="profil" right={<Press onPress={() => editing.set(!edit)} hitSlop={14} accessibilityRole="button"><T w="semibold" size={15} color={C.tint}>{edit ? "Terminé" : "Modifier"}</T></Press>}>
      <View accessible accessibilityRole="header" style={{ alignItems: "center", gap: 8, paddingVertical: 6 }}
        accessibilityLabel={[S.pseudo, me.title, "rang " + R.cur[1], R.nxt ? "encore " + fmt(R.nxt[0] - tot.pts) + " points pour devenir " + R.nxt[1] : "le plus haut"].filter(Boolean).join(", ")}>
        <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: me.color, alignItems: "center", justifyContent: "center" }}>
          <T size={50}>{me.avatar}</T>
        </View>
        <T w="black" size={26}>{S.pseudo}</T>
        <T size={15} color={C.muted} style={{ textAlign: "center" }}>{me.title ? me.title + " · " : ""}{R.cur[1]}</T>
        {/* Le but proche : combien il manque pour le rang suivant */}
        <T size={14} color={C.muted} style={{ textAlign: "center" }}>{R.nxt ? "Encore " + fmt(R.nxt[0] - tot.pts) + " pts pour devenir " + R.nxt[1] : "Tu as atteint le rang le plus haut"}</T>
      </View>

      {edit ? (
        <Card style={{ gap: 14 }}>
          <T w="semibold" size={14} color={C.muted}>Avatar</T>
          <Choices name="avatars">
            {AVATARS.map((a) => (
              <Press key={a} onPress={() => setProfile({ avatar: a })} accessibilityRole="button" accessibilityLabel={"Avatar " + a} accessibilityState={{ selected: me.avatar === a }}
                style={{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: me.avatar === a ? C.ink : C.s2 }}>
                <T size={26}>{a}</T>
              </Press>
            ))}
          </Choices>
          <T w="semibold" size={14} color={C.muted}>Couleur</T>
          <Choices name="couleurs">
            {COLORS.map(([n, c]) => (
              <Press key={c} onPress={() => setProfile({ color: c })} accessibilityRole="button" accessibilityLabel={"Couleur " + n} accessibilityState={{ selected: me.color === c }}
                style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c, borderWidth: 3, borderColor: me.color === c ? C.ink : "transparent" }} />
            ))}
          </Choices>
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
      <View style={{ flexDirection: "row", flexWrap: large ? "wrap" : "nowrap", gap: 8 }}>
        {[[fmt(tot.pts), "points"], [String(tot.got), "hauts faits"], [String(F.cities), F.cities > 1 ? "villes" : "ville"], [String(F.countries), "pays"]].map(([v, l]) => (
          <Card key={l} accessible accessibilityLabel={v + " " + l} pad={0} style={{ ...(large ? { width: "48%", flexGrow: 1 } : { flex: 1 }), alignItems: "center", justifyContent: "center", gap: 2, paddingVertical: 12, paddingHorizontal: 4 }}>
            <T w="bold" size={20} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ alignSelf: "stretch", textAlign: "center" }}>{v}</T>
            <T size={13} color={C.muted} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={large ? 0.5 : 0.8} style={{ alignSelf: "stretch", textAlign: "center" }}>{l}</T>
          </Card>
        ))}
      </View>

      {points.total ? <PointsCard b={points} /> : null}

      {vitrine.length ? (
        <>
          <SectionHead title="Vitrine" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {vitrine.map((a) => (
              <Press key={a.id} onPress={() => openFiche(a.id)} accessibilityRole="button" style={{ width: large ? "100%" : "31%", flexGrow: 1 }}>
                <Card pad={12} style={{ flexDirection: large ? "row" : "column", alignItems: "center", gap: large ? 14 : 8 }}>
                  <Medal a={a} on size={48} />
                  <T w="semibold" size={13} numberOfLines={large ? 4 : 2} style={large ? { flex: 1 } : { textAlign: "center" }}>{a.title}</T>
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
              <T w="semibold" size={14} color={C.tint}>{allCities ? "Réduire" : "Voir tes " + cities.length + " villes"}</T>
            </Press>
          ) : null}
        </Card>
      ) : null}

      <Card pad={4} style={{ paddingHorizontal: 16 }}>
        <SetRow icon="trophy" label="Classement" detail={fmt(boardPts) + " pts"} onPress={() => router.push("/classement")} />
        <SetRow icon="people" label="Inviter un ami" onPress={invite} />
        <SetRow icon="camera" label="Tes souvenirs" detail={souvenirs ? souvenirs + (souvenirs > 1 ? " photos" : " photo") : "Défis du jour"} onPress={() => router.push("/souvenirs")} />
        <SetRow icon="play" label="Ta chaîne YouTube" detail={youtube ? subsLabel(youtube.subs) : "À relier"} onPress={() => router.push("/youtube")} last />
      </Card>

      <Card pad={4} style={{ paddingHorizontal: 16 }}>
        <Appearance />
        {autoAvailable ? (
          <SwitchRow icon="pin" label="Validation automatique" value={auto === "on"} onChange={(v) => { if (v) askAuto(setAuto, say); else setAuto(false); }}
            detail={auto === "on" && access === "coarse" ? "Il manque « Position exacte » : active-la dans les Réglages" : "Tes hauts faits se débloquent quand tu arrives, même app fermée"} />
        ) : null}
        {reminderAvailable ? (
          <SwitchRow icon="bell" label="Rappel du soir" detail="À 19 h, une sortie pour garder ta série" value={remind === "on"} onChange={(v) => { setReminder(v); }} />
        ) : null}
        <SetRow icon="user" label="Ton compte" detail={account.lost ? "À reconnecter" : account.trouble ? { net: "Hors ligne", server: "En attente", refused: "Sauvegarde en panne" }[account.trouble] : account.email || "Ajoute ton e-mail"} onPress={() => router.push("/compte")} />
        {account.admin ? <SetRow icon="flag" label="Signalements" detail={toSee ? (toSee.length ? toSee.length + " à voir" : "Aucun") : ""} onPress={() => router.push("/signalements")} /> : null}
        <SetRow icon="info" label="À propos" onPress={() => router.push("/apropos")} last />
      </Card>
    </Screen>
  );
}
