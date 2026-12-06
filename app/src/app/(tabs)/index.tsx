// L'accueil, pour passer à l'action en un coup d'œil : ta série, ton rang, le défi du jour (le même pour tout le monde,
// à valider en gardant le doigt appuyé, à partager), « Je suis là » et la saison. Plus bas : les hauts faits faciles
// autour de toi, et de quoi inviter un ami.
import { colOf, dailyPick, dayKey, daysLeft, easyAround, fmt, fmtDist, iconKey, nearby, seasonInfo, spotAch, streakGoal, SEASON_SVG, type Achievement } from "@dehors/core";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Animated, Share, View } from "react-native";
import { AchRow, openFiche } from "@/components/rows";
import { Screen } from "@/components/screen";
import { Bar, Burst, Button, Card, Glyph, HoldButton, Icon, Press, SectionHead, T } from "@/components/ui";
import { useGame } from "@/lib/game";
import { reminderAvailable } from "@/lib/reminder";
import { C } from "@/lib/theme";

/** Le texte secondaire posé sur une couleur. */
const INK2 = "rgba(10,10,10,0.62)";
/** L'adresse donnée quand on partage Dehors. */
const LINK = "https://dehors-sandy.vercel.app";
/** Combien de fois on peut demander un autre défi du jour. */
const REROLLS = 2;
const DEFI_KEY = "dehors_defi";

/** Partage un texte (la feuille de partage d'iOS). Sur le web, sans partage, rien ne se passe. */
async function shareText(message: string) {
  try { await Share.share({ message }); } catch { /* partage refusé ou indisponible */ }
}
const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/** « Un autre défi » : combien de fois aujourd'hui, gardé sur le téléphone jusqu'au lendemain. */
function useDailySkip(day: string): [number, () => void] {
  const [skip, setSkip] = useState(0);
  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(DEFI_KEY).then((v) => {
      let n = 0;
      try { const o = JSON.parse(v || "null"); if (o && o.d === day) n = Math.max(0, Math.min(REROLLS, o.n | 0)); } catch { /* valeur abîmée */ }
      if (live) setSkip(n);
    }).catch(() => {});
    return () => { live = false; };
  }, [day]);
  const next = () => setSkip((n) => {
    const v = Math.min(REROLLS, n + 1);
    AsyncStorage.setItem(DEFI_KEY, JSON.stringify({ d: day, n: v })).catch(() => {});
    return v;
  });
  return [skip, next];
}

/** Le défi du jour : un geste simple, faisable aujourd'hui, à valider en gardant le doigt appuyé. */
function DailyCard() {
  const { L, S, ctx, honor, honorLeft } = useGame();
  const [skip, nextSkip] = useDailySkip(dayKey(ctx.now));
  const [burst, setBurst] = useState(0);
  const [pop] = useState(() => new Animated.Value(1));
  const a: Achievement | null = dailyPick(L, S, ctx.now, skip);
  if (!a) return null;
  const done = !!S.unlocked[a.id];
  const col = colOf(a)[0];

  const share = () => shareText(done
    ? "J'ai relevé le défi du jour sur Dehors : « " + a.title + " » (" + lowerFirst(a.desc) + "). À ton tour ! " + LINK
    : "Défi du jour sur Dehors : « " + a.title + " » (" + lowerFirst(a.desc) + "). Je te défie de le faire aujourd'hui ! " + LINK);
  const win = () => {
    honor(a.id);
    setBurst((n) => n + 1);
    Animated.sequence([
      Animated.timing(pop, { toValue: 1.035, duration: 110, useNativeDriver: true }),
      Animated.spring(pop, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }),
    ]).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale: pop }] }}>
      <View style={{ backgroundColor: col, borderRadius: 28, padding: 18, gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <T size={12} w="bold" color={INK2} style={{ flex: 1, letterSpacing: 0.8 }}>{done ? "DÉFI RÉUSSI" : "DÉFI DU JOUR"}</T>
          <View style={{ height: 28, paddingHorizontal: 11, borderRadius: 14, backgroundColor: "rgba(10,10,10,0.88)", justifyContent: "center" }}>
            <T w="bold" size={13} color={col}>+{a.pts} pts</T>
          </View>
          <Press onPress={share} hitSlop={8} accessibilityRole="button" accessibilityLabel={done ? "Partager ma réussite" : "Partager le défi avec un ami"}
            style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(10,10,10,0.1)", alignItems: "center", justifyContent: "center" }}>
            <Icon name="share" size={17} color={C.on} stroke={2.2} />
          </Press>
        </View>

        <Press onPress={() => openFiche(a.id)} accessibilityRole="button" accessibilityLabel={"Défi du jour : " + a.title + ". " + a.desc}
          style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
          <View style={{ width: 68, height: 68, borderRadius: 22, backgroundColor: "rgba(10,10,10,0.1)", alignItems: "center", justifyContent: "center" }}>
            {done ? <Icon name="check" size={36} color={C.on} stroke={3} /> : <Glyph name={iconKey(a)} size={40} color={C.on} bg={col} />}
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <T w="black" size={25} color={C.on} style={{ letterSpacing: -0.5, lineHeight: 29 }} numberOfLines={2}>{a.title}</T>
            <T size={15} color={INK2} style={{ lineHeight: 20 }} numberOfLines={3}>{a.desc}</T>
          </View>
        </Press>

        {done ? (
          <>
            <T size={15} w="semibold" color={C.on} style={{ lineHeight: 21 }}>Bien joué ! Le prochain défi arrive demain. D&apos;ici là, défie un ami de le relever aussi.</T>
            <Press onPress={share} accessibilityRole="button"
              style={{ height: 54, borderRadius: 18, backgroundColor: "rgba(10,10,10,0.9)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 }}>
              <Icon name="share" size={19} color={C.ink} stroke={2.2} />
              <T w="bold" size={16}>Défier un ami</T>
            </Press>
          </>
        ) : (
          <>
            <HoldButton label={honorLeft ? "Fait ? Maintiens pour valider" : "Reviens demain pour le valider"} disabled={!honorLeft} onDone={win} />
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              {skip < REROLLS ? (
                <Press onPress={nextSkip} hitSlop={10} accessibilityRole="button" accessibilityHint={"Encore " + (REROLLS - skip) + " fois aujourd'hui"}>
                  <T w="semibold" size={14} color={INK2}>Pas pour moi : un autre</T>
                </Press>
              ) : <T size={14} color={INK2}>Celui-ci, c&apos;est le bon</T>}
              <Press onPress={share} hitSlop={10} accessibilityRole="button">
                <T w="bold" size={14} color={C.on}>Défier un ami</T>
              </Press>
            </View>
          </>
        )}
      </View>
      <Burst play={burst} />
    </Animated.View>
  );
}

/** Plus bas sur l'accueil : inviter un ami. */
function InviteCard() {
  const invite = () => shareText("Je collectionne des hauts faits dans la vraie vie avec Dehors : des villes, des lieux mythiques, un défi par jour… Viens, on sort ! " + LINK);
  return (
    <Card style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
        <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: C.s2, alignItems: "center", justifyContent: "center" }}>
          <Icon name="people" size={24} color={C.lemon} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T w="bold" size={16}>Plus on est, plus on sort</T>
          <T size={14} color={C.muted} style={{ lineHeight: 19 }}>Invite un ami : relevez le défi du jour ensemble, c&apos;est plus drôle à deux.</T>
        </View>
      </View>
      <Button kind="dark" label="Inviter un ami" icon="share" onPress={invite} />
    </Card>
  );
}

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
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 4 }}>
        <View style={{ flex: 1 }}>
          <T size={15} color={C.muted}>{hello(ctx.now)}</T>
          <T w="black" size={28} style={{ letterSpacing: -0.5 }} numberOfLines={1}>{S.pseudo || "Explorateur"}</T>
        </View>
        {streak.n ? <StreakPill n={streak.n} today={streak.today} /> : null}
      </View>

      <Press onPress={() => router.navigate("/profil")} accessibilityRole="button" accessibilityLabel={"Rang " + R.cur[1] + ", " + fmt(tot.pts) + " points"}>
        <View style={{ backgroundColor: col, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 14, gap: 9 }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10 }}>
            <T w="bold" size={19} color={C.on} style={{ flex: 1 }} numberOfLines={1}>{R.cur[1]}</T>
            <T w="bold" size={19} color={C.on}>{fmt(tot.pts)} <T size={13} color={INK2}>pts</T></T>
          </View>
          <Bar pct={R.p} height={6} track="rgba(0,0,0,0.14)" fill={C.on} />
          <T size={12} color={INK2} numberOfLines={1}>
            {R.nxt ? "Encore " + fmt(R.nxt[0] - tot.pts) + " pts pour devenir " + R.nxt[1] : "Tu as atteint le rang le plus haut"}
          </T>
        </View>
      </Press>

      <DailyCard />

      <Button big label={locating ? "Je cherche où tu es…" : "Je suis là"} icon={locating ? undefined : "pin"} onPress={checkinNow} disabled={locating} />
      {locating ? <ActivityIndicator color={C.lemon} /> : <StreakLine />}

      {season.length ? (
        <Press onPress={() => router.navigate({ pathname: "/hauts-faits", params: { cat: "saison", k: String(Date.now()) } })} accessibilityRole="button"
          accessibilityLabel={si.label + ", " + seasonGot + " défis sur " + season.length + ", encore " + daysLeft(si, ctx.now)}>
          <Card pad={14} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.s2, alignItems: "center", justifyContent: "center" }}>
              <Icon name={SEASON_SVG[si.type] || "leaf"} size={24} color={C.lemon} />
            </View>
            <View style={{ flex: 1, gap: 7 }}>
              <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
                <T w="bold" size={15} style={{ flex: 1 }} numberOfLines={1}>{si.label}</T>
                <T size={12} color={C.muted} numberOfLines={1}>encore {daysLeft(si, ctx.now)}</T>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View style={{ flex: 1 }}><Bar pct={(seasonGot / season.length) * 100} height={6} /></View>
                <T w="semibold" size={12} color={C.muted}>{seasonGot} / {season.length}</T>
              </View>
            </View>
            <Icon name="chevron" size={16} color={C.faint} />
          </Card>
        </Press>
      ) : null}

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

      <InviteCard />
    </Screen>
  );
}
