// Accueil épuré : ta série, ton rang, « Je suis là », 3 hauts faits faciles autour de toi et la saison.
import { daysLeft, easyAround, fmt, fmtDist, nearby, seasonInfo, spotAch, streakGoal, SEASON_SVG } from "@dehors/core";
import { router } from "expo-router";
import { useMemo } from "react";
import { ActivityIndicator, View } from "react-native";
import { AchRow } from "@/components/rows";
import { Screen } from "@/components/screen";
import { Bar, Button, Card, Icon, Press, SectionHead, T } from "@/components/ui";
import { useGame } from "@/lib/game";
import { reminderAvailable } from "@/lib/reminder";
import { C, R as RAD } from "@/lib/theme";

/** Le texte secondaire posé sur une couleur. */
const INK2 = "rgba(10,10,10,0.62)";

/** « 8 min à pied » jusqu'à une demi-heure de marche (4 km/h à vol d'oiseau, détours compris), sinon la distance. */
function onFoot(d: number) {
  const m = Math.max(1, Math.round(d * 15));
  return m <= 30 ? m + " min à pied" : fmtDist(d);
}

function hello(now: number) {
  const h = new Date(now).getHours();
  return h < 5 ? "Bonne nuit" : h < 18 ? "Salut" : "Bonsoir";
}

/** La flamme de la série : jaune quand aujourd'hui compte, grise quand il faut encore sortir. */
function StreakPill({ n, today }: { n: number; today: boolean }) {
  return (
    <View accessible accessibilityLabel={"Série de " + n + " jour" + (n > 1 ? "s" : "") + (today ? "" : ", à garder aujourd'hui")}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: today ? C.s2 : C.bg, borderWidth: today ? 0 : 1.5, borderColor: C.s3, marginBottom: 2 }}>
      <Icon name="flame" size={20} color={today ? C.lemon : C.muted} />
      <T w="bold" size={17} color={today ? C.ink : C.muted}>{n}</T>
    </View>
  );
}

/** Sous « Je suis là » : la série à sauver, l'offre du rappel du soir, ou le prochain palier. */
function StreakLine() {
  const { streak, remind, setReminder, byId } = useGame();
  const { n, today } = streak;
  if (!n) return null;
  if (!today)
    return (
      <View style={{ flexDirection: "row", gap: 10, alignItems: "center", paddingHorizontal: 4 }}>
        <Icon name="flame" size={18} color={C.lemon} />
        <T size={14} color={C.ink2} style={{ flex: 1, lineHeight: 20 }}>
          Ta série de {n} jour{n > 1 ? "s" : ""} s&apos;arrête à minuit : valide ta position aujourd&apos;hui pour la garder.
        </T>
      </View>
    );
  if (remind === null && reminderAvailable)
    return (
      <Press onPress={() => setReminder(true)} accessibilityRole="button" hitSlop={8} style={{ flexDirection: "row", gap: 10, alignItems: "center", paddingHorizontal: 4 }}>
        <Icon name="bell" size={18} color={C.lemon} />
        <T w="semibold" size={14} color={C.lemon} style={{ flex: 1 }}>Me prévenir à 19 h si ma série est en danger</T>
      </Press>
    );
  const goal = streakGoal(n);
  if (n < 2 || !goal || !byId[goal.id]) return null;
  return (
    <T size={13} color={C.muted} style={{ paddingHorizontal: 4 }}>
      {n} jours de suite. Encore {goal.n - n} pour « {byId[goal.id].title} ».
    </T>
  );
}

export default function Home() {
  const g = useGame();
  const { S, T: tot, R, L, byId, ctx, nearSpots, locating, checkinNow, honor, streak } = g;
  const around = useMemo(() => nearSpots.map((s) => ({ a: byId["spot:" + s.qid] || spotAch(s), lat: s.lat, lng: s.lng })), [byId, nearSpots]);
  // Des hauts faits faciles tout près, pour passer vite à l'action ; s'il n'y en a pas, les découvertes les plus proches
  const easy = useMemo(() => easyAround(L, byId, ctx, 3, around), [L, byId, ctx, around]);
  const near = useMemo(() => (easy && !easy.length ? nearby(S, byId, 3, around) : null), [easy, S, byId, around]);
  const si = seasonInfo(ctx.now);
  const season = L.filter((a) => a.season === si.key && !a.plus);
  const seasonGot = season.filter((a) => S.unlocked[a.id]).length;
  // L'encart du rang prend la couleur choisie dans le profil
  const col = g.publicMe().color;

  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12, marginTop: 8 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T size={16} color={C.muted}>{hello(ctx.now)}</T>
          <T w="black" size={32} style={{ letterSpacing: -0.5 }} numberOfLines={1}>{S.pseudo || "Explorateur"}</T>
        </View>
        {streak.n ? <StreakPill n={streak.n} today={streak.today} /> : null}
      </View>

      <Press onPress={() => router.navigate("/profil")} accessibilityRole="button" accessibilityLabel={"Rang " + R.cur[1] + ", " + fmt(tot.pts) + " points"}>
        <View style={{ backgroundColor: col, borderRadius: RAD.card, padding: 18, gap: 12 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
            <View>
              <T size={13} color={INK2} w="semibold">TON RANG</T>
              <T w="bold" size={22} color={C.on}>{R.cur[1]}</T>
            </View>
            <T w="bold" size={22} color={C.on}>{fmt(tot.pts)} <T size={14} color={INK2}>pts</T></T>
          </View>
          <Bar pct={R.p} track="rgba(0,0,0,0.14)" fill={C.on} />
          <T size={13} color={INK2}>
            {R.nxt ? "Encore " + fmt(R.nxt[0] - tot.pts) + " pts pour devenir " + R.nxt[1] : "Tu as atteint le rang le plus haut."}  ·  {tot.got} hauts faits
          </T>
        </View>
      </Press>

      <Button big label={locating ? "Je cherche où tu es…" : "Je suis là"} icon={locating ? undefined : "pin"} onPress={checkinNow} disabled={locating} />
      {locating ? <ActivityIndicator color={C.lemon} /> : <StreakLine />}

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
        <Press onPress={() => router.navigate({ pathname: "/hauts-faits", params: { cat: "saison", k: String(Date.now()) } })} accessibilityRole="button">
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
