// Accueil épuré : ton rang, « Je suis là », 3 hauts faits faciles autour de toi et la saison.
import { daysLeft, easyAround, fmt, fmtDist, nearby, seasonInfo, spotAch, SEASON_SVG } from "@dehors/core";
import { router } from "expo-router";
import { useMemo } from "react";
import { ActivityIndicator, View } from "react-native";
import { AchRow } from "@/components/rows";
import { Screen } from "@/components/screen";
import { Bar, Button, Card, Icon, Press, SectionHead, T } from "@/components/ui";
import { useGame } from "@/lib/game";
import { C } from "@/lib/theme";

/** « 8 min à pied » jusqu'à une demi-heure de marche (4 km/h à vol d'oiseau, détours compris), sinon la distance. */
function onFoot(d: number) {
  const m = Math.max(1, Math.round(d * 15));
  return m <= 30 ? m + " min à pied" : fmtDist(d);
}

function hello(now: number) {
  const h = new Date(now).getHours();
  return h < 5 ? "Bonne nuit" : h < 18 ? "Salut" : "Bonsoir";
}

export default function Home() {
  const g = useGame();
  const { S, T: tot, R, L, byId, ctx, nearSpots, locating, checkinNow, honor } = g;
  const around = useMemo(() => nearSpots.map((s) => ({ a: byId["spot:" + s.qid] || spotAch(s), lat: s.lat, lng: s.lng })), [byId, nearSpots]);
  // Des hauts faits faciles tout près, pour passer vite à l'action ; s'il n'y en a pas, les découvertes les plus proches
  const easy = useMemo(() => easyAround(L, byId, ctx, 3, around), [L, byId, ctx, around]);
  const near = useMemo(() => (easy && !easy.length ? nearby(S, byId, 3, around) : null), [easy, S, byId, around]);
  const si = seasonInfo(ctx.now);
  const season = L.filter((a) => a.season === si.key && !a.plus);
  const seasonGot = season.filter((a) => S.unlocked[a.id]).length;

  return (
    <Screen>
      <View style={{ gap: 2, marginTop: 8 }}>
        <T size={16} color={C.muted}>{hello(ctx.now)}</T>
        <T w="black" size={32} style={{ letterSpacing: -0.5 }} numberOfLines={1}>{S.pseudo || "Explorateur"}</T>
      </View>

      <Press onPress={() => router.navigate("/profil")} accessibilityRole="button" accessibilityLabel={"Rang " + R.cur[1] + ", " + fmt(tot.pts) + " points"}>
        <Card style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
            <View>
              <T size={13} color={C.muted} w="semibold">TON RANG</T>
              <T w="bold" size={22}>{R.cur[1]}</T>
            </View>
            <T w="bold" size={22} color={C.lemon}>{fmt(tot.pts)} <T size={14} color={C.muted}>pts</T></T>
          </View>
          <Bar pct={R.p} />
          <T size={13} color={C.muted}>
            {R.nxt ? "Encore " + fmt(R.nxt[0] - tot.pts) + " pts pour devenir " + R.nxt[1] : "Tu as atteint le rang le plus haut."}  ·  {tot.got} hauts faits
          </T>
        </Card>
      </Press>

      <Button big label={locating ? "Je cherche où tu es…" : "Je suis là"} icon={locating ? undefined : "pin"} onPress={checkinNow} disabled={locating} />
      {locating ? <ActivityIndicator color={C.lemon} /> : null}

      <SectionHead title={near ? "Le plus proche" : "Faciles autour de toi"} action="Voir la carte" onAction={() => router.navigate("/carte")} />
      {easy && easy.length ? (
        <Card pad={6} style={{ paddingHorizontal: 14 }}>
          {easy.map((x, i) => (
            <AchRow key={x.a.id} a={x.a} last={i === easy.length - 1} where={x.d == null ? "Sur l'honneur" : onFoot(x.d)}
              sub={x.d == null ? x.a.desc + " · appui long pour valider" : undefined}
              onLongPress={x.d == null ? () => honor(x.a.id) : undefined} />
          ))}
        </Card>
      ) : near && near.length ? (
        <Card pad={6} style={{ paddingHorizontal: 14 }}>
          {near.map((x, i) => <AchRow key={x.a.id} a={x.a} dist={x.d} last={i === near.length - 1} />)}
        </Card>
      ) : (
        <Card><T size={15} color={C.ink2} style={{ lineHeight: 21 }}>Appuie sur « Je suis là » : on te montre les hauts faits faciles autour de toi.</T></Card>
      )}

      {season.length ? (
        <Press onPress={() => router.navigate({ pathname: "/hauts-faits", params: { cat: "saison" } })} accessibilityRole="button">
          <Card style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
            <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: C.s2, alignItems: "center", justifyContent: "center" }}>
              <Icon name={SEASON_SVG[si.type] || "leaf"} size={28} color={C.lemon} />
            </View>
            <View style={{ flex: 1, gap: 6 }}>
              <T w="bold" size={16}>{si.label}</T>
              <Bar pct={(seasonGot / season.length) * 100} height={6} />
              <T size={13} color={C.muted}>{seasonGot} / {season.length} défis · encore {daysLeft(si, ctx.now)}</T>
            </View>
          </Card>
        </Press>
      ) : null}
    </Screen>
  );
}
