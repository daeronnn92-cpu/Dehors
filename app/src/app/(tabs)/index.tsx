// L'accueil : une chose à faire en grand, le reste en une ligne ou en icônes, et tout tient sur un écran d'iPhone. De haut en
// bas : ta série, ton rang, le défi du jour (un lieu tout près, prouvé par GPS ; sinon un défi en photo, le même pour tout le
// monde et compté à plusieurs), « Je suis là » juste dessous avec une ligne au plus, tes derniers hauts faits en médailles
// (recent.tsx), puis ce qu'il y a autour de toi (autour.tsx) et la saison. Avant d'y ajouter quoi que ce soit : est-ce qu'une
// icône suffit, et est-ce que ça tient encore ?
// Un nouveau joueur, lui, n'y trouve qu'une chose à faire : gagner son premier haut fait (first.tsx).
import { HONOR_PER_DAY, colOf, daysLeft, fmt, fmtDist, iconKey, isNew, km, placeOf, seasonInfo, streakGoal, SEASON_SVG, type Miss } from "@dehors/core";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Image, View } from "react-native";
import { SettingsLink } from "@/components/empty";
import { FirstStep } from "@/components/first";
import { Recent } from "@/components/recent";
import { openFiche } from "@/components/rows";
import { Screen, useReveal } from "@/components/screen";
import { SkelDaily } from "@/components/skeleton";
import { Bar, Burst, Button, Card, Glyph, Icon, Press, T, useLarge } from "@/components/ui";
import { onFoot, teaser, useAround } from "@/lib/around";
import { askAuto } from "@/lib/ask";
import { autoAvailable } from "@/lib/auto";
import { countLine, REROLLS, useDaily, useDailyCount, useRelever } from "@/lib/daily";
import { useGame } from "@/lib/game";
import { still } from "@/lib/motion";
import { directions } from "@/lib/nav";
import { souvenirUri, useSouvenirs } from "@/lib/photo";
import { reminderAvailable } from "@/lib/reminder";
import { SITE as LINK, shareText } from "@/lib/share";
import { C, readable, scheme } from "@/lib/theme";
import { useWaiting } from "@/lib/waiting";
import { noPlace, useAccess } from "@/lib/where";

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
 *  reste jusqu'au défi du jour, why : "far"), sinon une ligne au plus (Under). */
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
          {shown.settings ? <SettingsLink /> : null}
        </View>
      ) : <Under />}
    </View>
  );
}

/**
 * Le défi du jour et, juste dessous, « Je suis là » : le seul bouton de couleur, pour valider où l'on est. Un lieu facile tout
 * près : tu y vas, le GPS le prouve. S'il n'y en a pas (ou après « Un autre »), un haut fait simple, faisable aujourd'hui, le
 * même pour tout le monde, relevé en photo (l'appareil photo, jamais la galerie), vérifiée sur le téléphone puis gardée en
 * souvenir. Le défi, c'est ce qu'on fait ; une fois relevé, c'est un haut fait gagné. Ce qu'il faut pour se décider, rien de
 * plus : quoi, combien de points, combien de temps à pied ; le reste est sur sa fiche.
 * first : l'accueil d'un nouveau joueur. Le même bloc, pour que la réponse de « Je suis là » reste quand l'accueil change.
 */
function DailyBlock({ first }: { first: boolean }) {
  const { latest, honorLeft, checkinNow, venues } = useGame();
  const large = useLarge();
  const { day, a, kind, dist, looking, done, wonToday, skip, nextSkip } = useDaily();
  const isPlace = kind === "place";
  const souvenirs = useSouvenirs();
  const [count, bump] = useDailyCount(day, isPlace || looking ? undefined : a?.id);
  // of : le lieu dont parle « Encore 800 m jusqu'à ton défi ». Après un long trajet, le défi change : la phrase s'en va avec lui
  const [reply, setReply] = useState<(Reply & { of?: string }) | null>(null);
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
  const { go, step, fail, blocked } = useRelever(day, (n) => { if (typeof n === "number") bump(n); party(); });
  const spot = a && isPlace ? placeOf(a, venues) : null;
  const answer = (r: Reply & { of?: string }) => { setReply(r); AccessibilityInfo.announceForAccessibility(r.text); };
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
        answer({ why: "far", of: a.id, settings: false, text: d < 0.3 ? "Tu y es presque ! Approche-toi encore un peu, puis réessaie." : "Encore " + fmtDist(d) + " jusqu'à ton défi du jour." });
    }
  };
  const here = <Here onPress={arrive} reply={reply && !(reply.why === "far" && (done || reply.of !== a?.id)) ? reply : null} />;
  if (first) return <FirstStep here={here} daily={looking ? null : a} />;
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
        <View style={{ flexDirection: "row", flexWrap: large ? "wrap" : "nowrap", alignItems: "center", gap: 8 }}>
          <Icon name={done ? "check" : "target"} size={18} color={scheme === "light" ? readable(col, C.s1) : col} stroke={done ? 2.8 : 2.2} />
          <T w="bold" size={15} style={{ flex: large ? undefined : 1 }}>{done ? "Haut fait gagné" : "Défi du jour"}</T>
          {done || wonToday || skip >= REROLLS ? null : (
            <Press onPress={nextSkip} hitSlop={{ top: 14, bottom: 14, left: 14, right: 10 }} accessibilityRole="button" accessibilityLabel="Un autre défi"
              accessibilityHint={"Encore " + (REROLLS - skip) + " fois aujourd'hui"} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <T w="semibold" size={14} color={C.muted}>Un autre</T>
              <Icon name="again" size={16} color={C.muted} stroke={2.2} />
            </Press>
          )}
        </View>

        <Press onPress={() => openFiche(a.id)} accessibilityRole="button" accessibilityLabel={"Défi du jour : " + a.title + ". " + a.desc + ". " + a.pts + " points" + (dist == null || done ? "" : ", " + onFoot(dist))}
          style={large ? { gap: 14 } : { flexDirection: "row", gap: 14, alignItems: "center" }}>
          <View style={{ width: 60, height: 60, borderRadius: 18, backgroundColor: col, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
            {photo ? <Image source={{ uri: photo }} style={{ width: 60, height: 60 }} accessibilityLabel="Ta photo du défi" />
              : done ? <Icon name="check" size={32} color={C.on} stroke={3} /> : <Glyph name={iconKey(a)} size={36} color={C.on} bg={col} />}
          </View>
          <View style={{ flex: large ? undefined : 1, gap: 3 }}>
            <T w="black" size={22} style={{ letterSpacing: -0.4, lineHeight: 26 }} numberOfLines={large ? undefined : 2}>{a.title}</T>
            <T size={15} color={C.muted} style={{ lineHeight: 20 }} numberOfLines={large ? undefined : 2}>{a.desc}</T>
            {/* Ce que ça rapporte et ce que ça demande, côte à côte */}
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10, rowGap: 6, marginTop: 5 }}>
              <View style={{ minHeight: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: col, justifyContent: "center" }}>
                <T w="bold" size={13} color={C.on}>+{a.pts} pts</T>
              </View>
              {dist == null || done ? null : <T w="semibold" size={14}>{onFoot(dist)}</T>}
            </View>
          </View>
        </Press>

        {line ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }} accessible accessibilityLabel={line}>
            <Faces who={count ? count.who : []} />
            {/* À côté des visages, « personnes » se comprend tout seul */}
            <T size={14} color={C.ink2} style={{ flex: 1, lineHeight: 19 }}>{count?.who.length && !done ? line.replace(" personnes", "") : line}</T>
          </View>
        ) : null}

        {done ? (
          <>
            <T size={15} color={C.ink2} style={{ lineHeight: 21 }}>Bien joué ! Le prochain arrive demain.</T>
            <Button kind="dark" label="Défier un ami" icon="share" onPress={share} />
          </>
        ) : (
          <>
            {wonToday ? <T size={15} color={C.ink2} style={{ lineHeight: 21 }}>Déjà validé : il ne manque que ta photo.</T> : null}
            <View style={{ flexDirection: "row", gap: 10 }}>
              {isPlace ? (spot ? <Button kind="dark" label="Itinéraire" icon="navigate" onPress={() => directions(spot)} style={{ flex: 1 }} /> : null)
                : canShoot ? <Button kind="dark" label={step === "photo" ? "Un instant…" : step === "check" ? "Je regarde ta photo…" : wonToday ? "Prends ta photo" : "C'est fait ? Prends ta photo"}
                  icon="camera" onPress={() => go(a)} busy={!!step} style={{ flex: 1 }} />
                  // Demain, le défi aura changé : on ne promet pas de relever celui-ci
                  : <T size={15} color={C.ink2} style={{ flex: 1, alignSelf: "center", lineHeight: 21 }}>{"Déjà " + HONOR_PER_DAY + " hauts faits sur l'honneur aujourd'hui. Un autre défi arrive demain."}</T>}
              <Press onPress={share} accessibilityRole="button" accessibilityLabel="Défier un ami"
                style={{ width: 50, minHeight: 50, borderRadius: 16, backgroundColor: C.s2, alignItems: "center", justifyContent: "center" }}>
                <Icon name="share" size={20} stroke={2.2} />
              </Press>
            </View>
            {fail && !isPlace ? <View><T size={15} color={C.err} style={{ lineHeight: 21 }}>{fail}</T>{blocked ? <SettingsLink /> : null}</View> : null}
          </>
        )}
      </Card>
      <Burst play={burst} colors={[col, C.partyYellow, C.party]} />
    </Animated.View>
    {here}
    </>
  );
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

/** La flamme de la série : à ta couleur quand aujourd'hui compte, grise quand il faut encore sortir. */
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

/** Sous « Je suis là », une ligne au plus : la série à garder, sinon une proposition, sinon un palier tout proche. */
function Under() {
  const { S, byId, streak, auto, setAuto, say, remind, setReminder } = useGame();
  const access = useAccess();
  const { n, today } = streak, goal = streakGoal(n), left = goal ? goal.n - n : 0;
  const hint = (text: string) => <T size={14} color={C.ink2} style={{ lineHeight: 20, textAlign: "center" }}>{text}</T>;
  // De retour après une absence : aucun reproche, tout est encore là
  if (!n && S.days.length) return hint("Te revoilà ! Tout ce que tu as gagné est toujours là.");
  if (n && !today) return hint("Une sortie aujourd'hui, et ça fait " + (n + 1) + " jours de suite.");
  if (autoAvailable && auto === null && S.checkins.length && !noPlace(access))
    return <Offer icon="pin" label="Tout valider sans appuyer, dès que j'arrive" onPress={() => askAuto(setAuto, say)} />;
  if (n && remind === null && reminderAvailable) return <Offer icon="bell" label="Me proposer une sortie à 19 h" onPress={() => setReminder(true)} />;
  return n > 1 && goal && byId[goal.id] && left <= 2 ? hint("Plus que " + left + (left > 1 ? " jours" : " jour") + " pour « " + byId[goal.id].title + " ».") : null;
}

/** Ton rang en une ligne, à la couleur de ton profil. Un toucher ouvre le profil, qui dit combien il manque. */
function Rank() {
  const { T: tot, R } = useGame();
  const large = useLarge();
  return (
    <Press onPress={() => router.navigate("/profil")} accessibilityRole="button"
      accessibilityLabel={"Rang " + R.cur[1] + ", " + fmt(tot.pts) + " points" + (R.nxt ? ", encore " + fmt(R.nxt[0] - tot.pts) + " pour devenir " + R.nxt[1] : "")}
      style={{ backgroundColor: C.accent, borderRadius: 18, minHeight: 48, paddingHorizontal: 16, paddingVertical: 10, ...(large ? { gap: 8 } : { flexDirection: "row", alignItems: "center", gap: 12 }) }}>
      <T w="bold" size={16} color={C.on}>{R.cur[1]}</T>
      <View style={large ? undefined : { flex: 1 }}>{R.nxt ? <Bar pct={R.p} height={6} track="rgba(0,0,0,0.14)" fill={C.on} /> : null}</View>
      <T w="bold" size={15} color={C.on}>{fmt(tot.pts)}{R.nxt ? " / " + fmt(R.nxt[0]) : ""} <T size={13} color={C.on2}>pts</T></T>
    </Press>
  );
}

/** Une ligne qui ouvre le reste : son icône, son nom, et ce qu'on y trouve en un coup d'œil. */
function GoRow({ icon, title, label, onPress, last, children }: { icon: string; title: string; label: string; onPress: () => void; last?: boolean; children: ReactNode }) {
  return (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }}>
      <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: C.s2, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={22} color={C.tint} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <T w="semibold" size={16}>{title}</T>
        {children}
      </View>
      <Icon name="chevron" size={16} color={C.faint} />
    </Press>
  );
}

/** Le reste, une ligne chacun : l'idée la plus facile autour de toi (toutes sont dans autour.tsx) et la saison. */
function More() {
  const { S, L, ctx } = useGame();
  const access = useAccess(), large = useLarge();
  const around = useAround(), daily = useDaily().a?.id;
  const next = around?.find((x) => x.a.id !== daily), blind = noPlace(access);
  const si = seasonInfo(ctx.now), season = L.filter((a) => a.season === si.key && !a.plus), got = season.filter((a) => S.unlocked[a.id]).length;
  // Ses derniers jours seulement : le reste du temps, c'est une information de trop
  const soon = si.end - ctx.now < 15 * 864e5 ? "encore " + daysLeft(si, ctx.now) + " · " : "";
  const line = (t: string) => <T size={14} color={C.muted} numberOfLines={large ? undefined : 1}>{t}</T>;
  if (!blind && !next && !season.length) return null;
  return (
    <Card pad={4} style={{ paddingHorizontal: 14 }}>
      {blind ? (
        /* Sans la position, la recherche fait le même travail : ce qu'il y a à faire dans sa ville */
        <GoRow icon="search" title="Chercher ma ville" label="Chercher ma ville : des idées de sortie" last={!season.length}
          onPress={() => router.navigate({ pathname: "/hauts-faits", params: { find: String(Date.now()) } })}>{line("Des idées de sortie près de chez toi")}</GoRow>
      ) : next ? (
        <GoRow icon="compass" title="Autour de toi" label={"Autour de toi : " + teaser(next, ctx.now)} last={!season.length} onPress={() => router.push("/autour")}>{line(teaser(next, ctx.now))}</GoRow>
      ) : null}
      {season.length ? (
        <GoRow icon={SEASON_SVG[si.type] || "leaf"} title={si.label} label={si.label + ", " + got + (got > 1 ? " défis sur " : " défi sur ") + season.length + ", encore " + daysLeft(si, ctx.now)} last
          onPress={() => router.navigate({ pathname: "/hauts-faits", params: { cat: "saison", k: String(Date.now()) } })}>
          <View style={large ? { gap: 6 } : { flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={large ? undefined : { flex: 1 }}><Bar pct={(got / season.length) * 100} height={6} /></View>
            <T w="semibold" size={13} color={C.muted}>{soon}{got} / {season.length}</T>
          </View>
        </GoRow>
      ) : null}
    </Card>
  );
}

export default function Home() {
  const { S, streak } = useGame();
  const access = useAccess();
  const first = isNew(S) && access !== "denied" && access !== "off";
  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 4 }}>
        <View style={{ flex: 1 }}>
          <Hello />
          <T w="black" size={28} style={{ letterSpacing: -0.5 }} numberOfLines={1}>{S.pseudo || "Explorateur"}</T>
        </View>
        {streak.n ? <StreakPill n={streak.n} today={streak.today} /> : null}
      </View>
      {first ? null : <Rank />}
      <DailyBlock first={first} />
      {first ? null : <><Recent /><More /></>}
    </Screen>
  );
}
