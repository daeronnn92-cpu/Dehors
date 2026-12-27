// L'accueil, pour passer à l'action en un coup d'œil : ta série, ton rang, le défi du jour (un lieu tout près, prouvé
// par GPS ; sinon un défi en photo, le même pour tout le monde et compté à plusieurs) avec « Je suis là » juste dessous,
// tes derniers hauts faits (un toucher dit quand, comment et combien de joueurs l'ont) et la saison. Plus bas : les hauts faits faciles autour de toi, et de quoi
// inviter un ami.
import { colOf, daysLeft, easyAround, fmt, fmtDist, iconKey, km, nearby, placeOf, seasonInfo, spotAch, streakGoal, SEASON_SVG, type Miss } from "@dehors/core";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, Animated, Image, ScrollView, View } from "react-native";
import { AchRow, openFiche } from "@/components/rows";
import { Screen, useReveal } from "@/components/screen";
import { AchSheet } from "@/components/sheet";
import { Bar, Burst, Button, Card, Glyph, Icon, Press, SectionHead, T, useLarge } from "@/components/ui";
import { countLine, REROLLS, useDaily, useDailyCount, useRelever } from "@/lib/daily";
import { SkelDaily } from "@/components/skeleton";
import { useGame } from "@/lib/game";
import { askAuto, openSettings } from "@/lib/ask";
import { autoAvailable } from "@/lib/auto";
import { directions } from "@/lib/nav";
import { souvenirUri, useSouvenirs } from "@/lib/photo";
import { useRarity } from "@/lib/rarity";
import { reminderAvailable } from "@/lib/reminder";
import { SITE as LINK, shareText } from "@/lib/share";
import { still } from "@/lib/motion";
import { C } from "@/lib/theme";
import { useWaiting } from "@/lib/waiting";
import { noPlace, useAccess } from "@/lib/where";

/** Le texte secondaire posé sur une couleur. */
const INK2 = "rgba(10,10,10,0.8)";
const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/** Les avatars de ceux qui ont relevé le défi aujourd'hui, un peu les uns sur les autres. */
function Faces({ who }: { who: { avatar: string; color: string }[] }) {
  if (!who.length) return null;
  return (
    <View style={{ flexDirection: "row" }} accessible={false}>
      {who.map((p, i) => (
        <View key={i} style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: p.color || C.s3, alignItems: "center", justifyContent: "center", marginLeft: i ? -7 : 0, borderWidth: 2, borderColor: C.s1 }}>
          <T size={13}>{p.avatar || "🧭"}</T>
        </View>
      ))}
    </View>
  );
}

/** « Je suis là », le seul bouton pour valider où l'on est. Dessous : sa réponse (ce qui a manqué et quoi faire, ou combien il
 *  reste jusqu'au défi du jour, why : "far"), sinon la série et une proposition au plus. */
type Reply = Omit<Miss, "why"> & { why: Miss["why"] | "far" };
function Here({ onPress, reply }: { onPress: () => void; reply: Reply | null }) {
  const { locating } = useGame();
  const access = useAccess(), waiting = useWaiting(), reveal = useReveal(), box = useRef<ComponentRef<typeof View>>(null);
  // Dehors, sans réseau, un GPS met parfois une demi-minute : on dit que ça avance
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!locating) return;
    const t = setTimeout(() => setSlow(true), 6000);
    return () => { clearTimeout(t); setSlow(false); };
  }, [locating]);
  // Réglé entre-temps (dans les Réglages, ou parce que le réseau est revenu) : le message n'a plus lieu d'être
  const why = reply?.why;
  const fixed = (why === "refused" && access !== "denied") || (why === "offline" && !waiting) || ((why === "denied" || why === "off" || why === "coarse") && access !== why);
  const shown = locating || fixed ? null : reply;
  useEffect(() => { if (shown) reveal(box.current); }, [shown, reveal]);
  return (
    <View style={{ gap: 10 }}>
      <Button big label={!locating ? "Je suis là" : slow ? "Ça capte mal, encore un peu…" : "Je cherche où tu es…"} icon="pin" onPress={onPress} busy={locating} />
      {shown ? (
        <View ref={box}>
          <T size={15} color={C.ink2} style={{ lineHeight: 22 }}>{shown.text}</T>
          {shown.settings ? (
            <Press onPress={openSettings} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}>
              <T w="semibold" size={15} color={C.tint}>Ouvrir les Réglages</T>
            </Press>
          ) : null}
        </View>
      ) : <><AutoOffer /><StreakLine /></>}
    </View>
  );
}

/**
 * Le défi du jour et, juste dessous, « Je suis là » : le seul bouton pour valider où l'on est. Un lieu facile tout près de toi : tu y vas, le GPS le prouve. S'il n'y en a pas (ou
 * après « un autre »), un haut fait simple, faisable aujourd'hui, le même pour tout le monde. On le relève en photo
 * (l'appareil photo, jamais la galerie), vérifiée sur le téléphone puis gardée en souvenir. Le défi, c'est ce qu'on
 * fait ; une fois relevé, c'est un haut fait gagné, avec ses points. Le serveur compte combien l'ont relevé.
 */
function DailyBlock() {
  const { latest, auto, honorLeft, checkinNow, venues } = useGame();
  const large = useLarge();
  const { day, a, kind, dist, looking, done, wonToday, skip, nextSkip } = useDaily();
  const isPlace = kind === "place";
  const souvenirs = useSouvenirs();
  const [count, bump] = useDailyCount(day, isPlace || looking ? undefined : a?.id);
  const [reply, setReply] = useState<Reply | null>(null);
  const [burst, setBurst] = useState(0);
  const [pop] = useState(() => new Animated.Value(1));
  const party = () => {
    if (still()) return;
    setBurst((k) => k + 1);
    Animated.sequence([
      Animated.timing(pop, { toValue: 1.035, duration: 110, useNativeDriver: true }),
      Animated.spring(pop, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }),
    ]).start();
  };
  const { go, step, fail } = useRelever(day, (n) => { if (typeof n === "number") bump(n); party(); });
  const spot = a && isPlace ? placeOf(a, venues) : null;
  const answer = (r: Reply) => { setReply(r); AccessibilityInfo.announceForAccessibility(r.text); };
  // « Je suis là » : valide la ville et les lieux ; si le défi du jour est un lieu, dit aussi combien il reste
  const arrive = async () => {
    setReply(null);
    const open = !!a && isPlace && !latest().unlocked[a.id];
    const before = latest().checkins.at(-1)?.at;
    const miss = await checkinNow();
    if (miss) {
      answer(miss);
      if (miss.why !== "refused" && miss.why !== "offline") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    }
    if (!a || !open) return;
    const now = latest(), last = now.checkins.at(-1);
    if (now.unlocked[a.id]) party();
    else if (last && last.at !== before && spot) {
      const d = km(last.lat, last.lng, spot.lat, spot.lng);
      // Avec une position trop vague, la distance ne voudrait rien dire ; sans réseau, on n'en parle que tout près
      if (!miss || (miss.why === "offline" && d < 0.3))
        answer({ why: "far", settings: false, text: d < 0.3 ? "Tu y es presque ! Approche-toi encore un peu, puis réessaie." : "Encore " + fmtDist(d) + " jusqu'à ton défi du jour." });
    }
  };
  const here = <Here onPress={arrive} reply={reply && !(reply.why === "far" && done) ? reply : null} />;
  if (looking) return <><SkelDaily />{here}</>;
  if (!a) return here;
  const col = colOf(a)[0];
  const photo = done ? souvenirUri(souvenirs[day]) : null;
  const canShoot = wonToday || honorLeft > 0;
  const line = countLine(count, done);

  const share = () => shareText(isPlace
    ? (done ? "J'ai relevé mon défi du jour sur Dehors : aller voir « " + a.title + " ». À ton tour de sortir ! " : "Mon défi du jour sur Dehors : aller voir « " + a.title + " ». Tu viens avec moi ? ") + LINK
    : done
    ? "J'ai relevé le défi du jour sur Dehors : « " + a.title + " » (" + lowerFirst(a.desc) + "). À ton tour ! " + LINK
    : "Défi du jour sur Dehors : « " + a.title + " » (" + lowerFirst(a.desc) + "). Je te défie de le faire aujourd'hui ! " + LINK);

  return (
    <>
    <Animated.View style={{ transform: [{ scale: pop }] }}>
      <Card style={{ gap: 14 }}>
        <View style={large ? { alignItems: "flex-start", gap: 10 } : { flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Icon name={done ? "check" : "target"} size={20} color={col} stroke={done ? 2.6 : 2} />
          <T w="bold" size={16} style={{ flex: large ? undefined : 1 }}>{done ? "Haut fait gagné" : "Défi du jour"}</T>
          <View style={{ minHeight: 28, paddingHorizontal: 11, borderRadius: 14, backgroundColor: col, justifyContent: "center" }}>
            <T w="bold" size={13} color={C.on}>+{a.pts} pts</T>
          </View>
        </View>

        <Press onPress={() => openFiche(a.id)} accessibilityRole="button" accessibilityLabel={"Défi du jour : " + a.title + ". " + a.desc}
          style={large ? { gap: 14 } : { flexDirection: "row", gap: 14, alignItems: "center" }}>
          <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: col, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
            {photo ? <Image source={{ uri: photo }} style={{ width: 64, height: 64 }} accessibilityLabel="Ta photo du défi" />
              : done ? <Icon name="check" size={34} color={C.on} stroke={3} /> : <Glyph name={iconKey(a)} size={38} color={C.on} bg={col} />}
          </View>
          <View style={{ flex: large ? undefined : 1, gap: 3 }}>
            <T w="black" size={24} style={{ letterSpacing: -0.4, lineHeight: 28 }} numberOfLines={large ? undefined : 2}>{a.title}</T>
            <T size={15} color={C.muted} style={{ lineHeight: 20 }} numberOfLines={large ? undefined : 3}>{a.desc}</T>
          </View>
        </Press>

        {line ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }} accessible accessibilityLabel={line}>
            <Faces who={count ? count.who : []} />
            <T size={14} color={C.ink2} style={{ flex: 1, lineHeight: 19 }}>{line}</T>
          </View>
        ) : null}

        {done ? (
          <>
            <T size={16} color={C.ink2} style={{ lineHeight: 23 }}>Bien joué !{isPlace ? " Prouvé par GPS : ces points comptent au classement." : ""}{photo ? " Ta photo est dans tes souvenirs." : ""} Le prochain défi arrive demain : d&apos;ici là, défie un ami.</T>
            <Button kind="dark" label="Défier un ami" icon="share" onPress={share} />
          </>
        ) : (
          <>
            {wonToday ? <T size={16} color={C.ink2} style={{ lineHeight: 23 }}>Tu l&apos;as déjà validé. Prends ta photo pour relever le défi avec les autres.</T> : null}
            {isPlace ? (
              <>
                <T size={14} color={C.ink2} style={{ lineHeight: 19 }}>{dist == null ? "" : dist < 0.1 ? "Juste à côté de toi. " : "À " + onFoot(dist) + ". "}{auto === "on" ? "Vas-y : il se débloque tout seul quand tu arrives." : "Sur place, appuie sur « Je suis là » : ces points comptent au classement."}</T>
                {spot ? <Button kind="dark" label="Itinéraire" icon="navigate" onPress={() => directions(spot)} /> : null}
              </>
            ) : <Button label={step === "photo" ? "Ouverture de l'appareil photo…" : step === "check" ? "Je regarde ta photo…" : canShoot ? "C'est fait ? Prends ta photo" : "Reviens demain pour le relever"}
              icon="camera" color={col} onPress={() => go(a)} busy={!!step} disabled={!canShoot} />}
            {isPlace ? null : fail ? <T size={14} color={C.err} style={{ lineHeight: 20 }}>{fail}</T> : (
              <T size={13} color={C.muted} style={{ textAlign: "center" }}>Ta photo reste sur ton téléphone, en souvenir.</T>
            )}
            {/* Trop larges pour une ligne (grandes lettres) : ils passent l'un sous l'autre */}
            <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", columnGap: 16, rowGap: 20 }}>
              {wonToday ? <View /> : skip < REROLLS ? (
                <Press onPress={nextSkip} hitSlop={14} accessibilityRole="button" accessibilityHint={"Encore " + (REROLLS - skip) + " fois aujourd'hui"}>
                  <T w="semibold" size={14} color={C.muted}>Pas pour moi : un autre</T>
                </Press>
              ) : <T size={14} color={C.muted}>Celui-ci, c&apos;est le bon</T>}
              <Press onPress={share} hitSlop={14} accessibilityRole="button">
                <T w="semibold" size={14} color={C.tint}>Défier un ami</T>
              </Press>
            </View>
          </>
        )}
      </Card>
      <Burst play={burst} colors={[col, C.partyYellow, C.party]} />
    </Animated.View>
    {here}
    </>
  );
}

/** Tes derniers hauts faits, en médailles, du plus récent au plus ancien. Un toucher ouvre sa carte (AchSheet). */
function RecentRow({ onOpen }: { onOpen: (id: string) => void }) {
  const { S, byId, T: tot } = useGame();
  const recent = Object.entries(S.unlocked).filter(([id]) => byId[id]).sort((x, y) => y[1].at - x[1].at).slice(0, 12).map(([id]) => byId[id]);
  // La rareté est demandée tout de suite pour toute la rangée : la carte s'ouvre sans attendre
  useRarity(recent.map((a) => a.id));
  if (!recent.length) return null;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", columnGap: 10 }}>
        <T w="bold" size={16} accessibilityRole="header">Tes derniers hauts faits</T>
        <T size={13} color={C.muted}>{tot.got} en tout</T>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -20 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 20 }}>
        {recent.map((a) => {
          const col = colOf(a)[0];
          return (
            <Press key={a.id} onPress={() => onOpen(a.id)} accessibilityRole="button" accessibilityLabel={a.title} accessibilityHint="Quand tu l'as eu, et combien de joueurs l'ont"
              style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: col, alignItems: "center", justifyContent: "center" }}>
              <Glyph name={iconKey(a)} size={28} bg={col} />
            </Press>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Plus bas sur l'accueil : inviter un ami. */
function InviteCard() {
  const invite = () => shareText("Je collectionne des hauts faits dans la vraie vie avec Dehors : des villes, des lieux mythiques, un défi par jour… Viens, on sort ! " + LINK);
  return (
    <Card style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
        <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: C.s2, alignItems: "center", justifyContent: "center" }}>
          <Icon name="people" size={24} color={C.tint} />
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

/** « Salut » ; ou, à la même place pour que rien ne bouge, ce qui n'est pas encore enregistré en ligne. Un toucher explique. */
function Hello() {
  const { account, ctx } = useGame();
  if (!account.trouble) return <T size={15} color={C.muted}>{hello(ctx.now)}</T>;
  const bad = account.trouble === "refused", net = account.trouble === "net", col = bad ? C.err : C.ink2;
  return (
    <Press onPress={() => router.push("/compte")} accessibilityRole="button" accessibilityHint="Ouvre Ton compte" hitSlop={{ top: 14, bottom: 14, left: 8, right: 12 }}
      accessibilityLabel={bad ? "Ta progression ne s'enregistre plus en ligne" : (net ? "Hors ligne" : "Sauvegarde en attente") + " : tout est gardé sur ce téléphone"}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}>
      <Icon name={bad ? "alert" : "cloudoff"} size={17} color={col} stroke={2.2} />
      <T w="semibold" size={15} color={col} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.87} style={{ flexShrink: 1 }}>{bad ? "Sauvegarde en panne" : (net ? "Hors ligne" : "En attente") + " : tout est gardé ici"}</T>
      <Icon name="chevron" size={14} color={C.faint} stroke={2.4} />
    </Press>
  );
}

/** La flamme de la série : jaune quand aujourd'hui compte, grise quand il faut encore sortir. */
function StreakPill({ n, today }: { n: number; today: boolean }) {
  return (
    <View accessible accessibilityLabel={"Série de " + n + " jour" + (n > 1 ? "s" : "") + (today ? "" : ", à garder aujourd'hui")}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: today ? C.s2 : C.bg, borderWidth: today ? 0 : 1.5, borderColor: C.s3, marginBottom: 2 }}>
      <Icon name="flame" size={20} color={today ? C.tint : C.muted} />
      <T w="bold" size={17} color={today ? C.ink : C.muted}>{n}</T>
    </View>
  );
}

/** Une proposition sous « Je suis là » : une ligne, haute de 44 points pour le doigt. */
function Offer({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} accessibilityRole="button" style={{ minHeight: 44, marginVertical: -8, flexDirection: "row", gap: 10, alignItems: "center" }}>
      <Icon name={icon} size={18} color={C.tint} />
      <T w="semibold" size={14} color={C.tint} style={{ flex: 1 }}>{label}</T>
    </Press>
  );
}

/** Sous « Je suis là », tant que le joueur n'a pas choisi : proposer de tout valider sans bouton. */
function AutoOffer() {
  const { S, auto, setAuto, say } = useGame();
  const access = useAccess();
  if (!autoAvailable || auto !== null || !S.checkins.length || noPlace(access)) return null;
  return <Offer icon="pin" label="Tout valider sans appuyer, dès que j'arrive" onPress={() => askAuto(setAuto, say)} />;
}

/** Sous « Je suis là » : la série à sauver, l'offre du rappel du soir (après celle d'AutoOffer : une seule à la fois), ou le prochain palier. */
function StreakLine() {
  const { S, streak, auto, remind, setReminder, byId } = useGame();
  const { n, today } = streak;
  // De retour après une absence : aucun reproche, tout est encore là
  if (!n)
    return S.days.length ? <T size={14} color={C.ink2} style={{ lineHeight: 20 }}>Te revoilà ! Tout ce que tu as gagné est toujours là. Une sortie, et c&apos;est reparti.</T> : null;
  if (!today)
    return (
      <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
        <Icon name="flame" size={18} color={C.tint} />
        <T size={14} color={C.ink2} style={{ flex: 1, lineHeight: 20 }}>
          {n > 1 ? "Déjà " + n + " jours de suite !" : "Une sortie hier : bien joué !"} Une petite sortie aujourd&apos;hui, et ça fait {n + 1}.
        </T>
      </View>
    );
  if (remind === null && reminderAvailable && !(autoAvailable && auto === null))
    return <Offer icon="bell" label="Me proposer une sortie à 19 h pour garder ma série" onPress={() => setReminder(true)} />;
  const goal = streakGoal(n);
  if (n < 2 || !goal || !byId[goal.id]) return null;
  return (
    <T size={13} color={C.muted}>
      {n} jours de suite. Encore {goal.n - n} pour « {byId[goal.id].title} ».
    </T>
  );
}

export default function Home() {
  const g = useGame();
  const { S, T: tot, R, L, byId, ctx, nearSpots, honor, streak } = g;
  const access = useAccess();
  const large = useLarge();
  const around = useMemo(() => nearSpots.map((s) => ({ a: byId["spot:" + s.qid] || spotAch(s), lat: s.lat, lng: s.lng })), [byId, nearSpots]);
  // Des hauts faits faciles tout près, pour passer vite à l'action ; s'il n'y en a pas, les découvertes les plus proches
  const easy = useMemo(() => easyAround(L, byId, ctx, 3, around), [L, byId, ctx, around]);
  const near = useMemo(() => (easy && !easy.length ? nearby(S, byId, 3, around) : null), [easy, S, byId, around]);
  const si = seasonInfo(ctx.now);
  const season = L.filter((a) => a.season === si.key && !a.plus);
  const seasonGot = season.filter((a) => S.unlocked[a.id]).length;
  // L'encart du rang prend la couleur choisie dans le profil
  const col = g.publicMe().color;
  // Le haut fait dont la carte est ouverte
  const [sheet, setSheet] = useState<string | null>(null);

  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 4 }}>
        <View style={{ flex: 1 }}>
          <Hello />
          <T w="black" size={28} style={{ letterSpacing: -0.5 }} numberOfLines={1}>{S.pseudo || "Explorateur"}</T>
        </View>
        {streak.n ? <StreakPill n={streak.n} today={streak.today} /> : null}
      </View>

      <Press onPress={() => router.navigate("/profil")} accessibilityRole="button" accessibilityLabel={"Rang " + R.cur[1] + ", " + fmt(tot.pts) + " points"}>
        <View style={{ backgroundColor: col, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 14, gap: 9 }}>
          <View style={large ? undefined : { flexDirection: "row", alignItems: "baseline", gap: 10 }}>
            <T w="bold" size={19} color={C.on} style={{ flex: large ? undefined : 1 }} numberOfLines={large ? undefined : 1}>{R.cur[1]}</T>
            <T w="bold" size={19} color={C.on}>{fmt(tot.pts)} <T size={13} color={INK2}>pts</T></T>
          </View>
          <Bar pct={R.p} height={6} track="rgba(0,0,0,0.14)" fill={C.on} />
          <T size={13} color={INK2} numberOfLines={large ? undefined : 1}>
            {R.nxt ? "Encore " + fmt(R.nxt[0] - tot.pts) + " pts pour devenir " + R.nxt[1] : "Tu as atteint le rang le plus haut"}
          </T>
        </View>
      </Press>

      <DailyBlock />

      <RecentRow onOpen={setSheet} />

      {season.length ? (
        <Press onPress={() => router.navigate({ pathname: "/hauts-faits", params: { cat: "saison", k: String(Date.now()) } })} accessibilityRole="button"
          accessibilityLabel={si.label + ", " + seasonGot + (seasonGot > 1 ? " défis sur " : " défi sur ") + season.length + ", encore " + daysLeft(si, ctx.now)}>
          <Card pad={14} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.s2, alignItems: "center", justifyContent: "center" }}>
              <Icon name={SEASON_SVG[si.type] || "leaf"} size={24} color={C.tint} />
            </View>
            <View style={{ flex: 1, gap: 7 }}>
              <View style={large ? undefined : { flexDirection: "row", alignItems: "baseline", gap: 8 }}>
                <T w="bold" size={15} style={{ flex: large ? undefined : 1 }} numberOfLines={large ? undefined : 1}>{si.label}</T>
                <T size={13} color={C.muted} numberOfLines={large ? undefined : 1}>encore {daysLeft(si, ctx.now)}</T>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View style={{ flex: 1 }}><Bar pct={(seasonGot / season.length) * 100} height={6} /></View>
                <T w="semibold" size={13} color={C.muted}>{seasonGot} / {season.length}</T>
              </View>
            </View>
            <Icon name="chevron" size={16} color={C.faint} />
          </Card>
        </Press>
      ) : null}

      <SectionHead title={near ? "Le plus proche" : easy || !noPlace(access) ? "Faciles autour de toi" : "Des idées de sortie"} action="Voir la carte" onAction={() => router.navigate("/carte")} />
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
      ) : access === "denied" || access === "off" ? (
        /* Sans la position, la recherche fait le même travail : ce qu'il y a à faire dans sa ville */
        <Card style={{ gap: 14 }}>
          <T size={16} color={C.ink2} style={{ lineHeight: 23 }}>Dis-nous où tu veux sortir : ta ville, une région, une envie. On te montre quoi y faire.</T>
          <Button kind="dark" label="Chercher ma ville" icon="search" onPress={() => router.navigate({ pathname: "/hauts-faits", params: { find: String(Date.now()) } })} />
        </Card>
      ) : (
        <Card><T size={16} color={C.ink2} style={{ lineHeight: 23 }}>Appuie sur « Je suis là » : on te montre les hauts faits faciles autour de toi.</T></Card>
      )}

      <InviteCard />
      <AchSheet id={sheet} onClose={() => setSheet(null)} />
    </Screen>
  );
}
