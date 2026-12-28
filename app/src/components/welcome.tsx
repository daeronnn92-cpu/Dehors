// Premier lancement, en trois écrans : l'accroche (« Tu as 100 envies en tête ? », et trois hauts faits pour montrer ce que
// c'est), « Qu'est-ce que tu rêves de faire ? » (les rêves choisis vont dans Ma liste de rêves), puis le pseudo
// (pseudo.tsx). Pas de compte à créer pour commencer. Ensuite, l'accueil mène au premier haut fait (first.tsx).
// « J'ai déjà un compte » mène à la connexion (e-mail ou Google) ; le code de récupération n'est qu'un secours, en bas.
// Et le mot de la fin, quand on vient de supprimer son compte.
import { colOf, DREAMS, iconKey, isKey, normKey, type Achievement } from "@dehors/core";
import { useEffect, useState, type ReactNode } from "react";
import { Animated, KeyboardAvoidingView, Platform, ScrollView, TextInput, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useEdges } from "@/lib/edges";
import { useGame } from "@/lib/game";
import { still } from "@/lib/motion";
import { closeSession, useGoogle } from "@/lib/signin";
import { C } from "@/lib/theme";
import { asPicked } from "@/lib/voice";
import { PseudoStep } from "./pseudo";
import { useKeyboard } from "./search";
import { inputStyle, SignIn, useSignIn, WithMail } from "./signin";
import { Button, Card, FADE, Foot, Glyph, Icon, Press, RoundButton, T, useLarge } from "./ui";

/** login : se connecter ; none : l'adresse n'a pas encore de compte ; code : le code de récupération. */
type Step = "hook" | "dreams" | "pseudo" | "login" | "none" | "code" | "bye";

/** Les trois points du haut : où on en est. */
function Dots({ at }: { at: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 6 }} accessible accessibilityLabel={"Étape " + (at + 1) + " sur 3"}>
      {[0, 1, 2].map((i) => <View key={i} style={{ width: i === at ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: i <= at ? C.tint : C.s3 }} />)}
    </View>
  );
}

/** Le haut d'une étape : revenir en arrière, comme dans toutes les apps, et où on en est. */
function Top({ onBack, at }: { onBack?: () => void; at?: number }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 44 }}>
      {onBack ? <RoundButton icon="back" label="Retour" onPress={onBack} /> : null}
      {at != null ? <Dots at={at} /> : null}
    </View>
  );
}

/** Trois hauts faits, du coin de la rue au bout du monde : les montrer dit ce que c'est, mieux qu'une explication. */
const SHOW = ["site:eiffel", "honneur:sport:5km", "honneur:nature:aurore"];

/** n : son rang ; les médailles arrivent l'une après l'autre. */
function Example({ a, n, last }: { a: Achievement; n: number; last: boolean }) {
  const large = useLarge(), col = colOf(a)[0];
  const [pop] = useState(() => new Animated.Value(still() ? 1 : 0));
  useEffect(() => {
    if (!still()) Animated.spring(pop, { toValue: 1, delay: 250 + n * 160, friction: 5, tension: 110, useNativeDriver: true }).start();
  }, [pop, n]);
  const pts = <T w="bold" size={15} color={C.tint}>+{a.pts} pts</T>;
  return (
    <View accessible accessibilityLabel={a.title + " : " + a.desc + ", " + a.pts + " points"}
      style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 10, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }}>
      <Animated.View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: col, alignItems: "center", justifyContent: "center", opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
        <Glyph name={iconKey(a)} size={25} bg={col} />
      </Animated.View>
      <View style={{ flex: 1, gap: 1 }}>
        <T w="bold" size={16}>{a.title}</T>
        <T size={14} color={C.muted} style={{ lineHeight: 19 }}>{a.desc}</T>
        {large ? pts : null}
      </View>
      {large ? null : pts}
    </View>
  );
}

/** Le cadre des écrans où l'on écrit : tout remonte avec le clavier. La marge du bas est sur un bloc à part, car
 *  KeyboardAvoidingView efface celle de son propre style : le bas touchait le bord de l'écran. Dedans, la place du fondu
 *  est un `contentInset` : l'iPhone en tient compte quand il amène le champ au-dessus du clavier. */
function Writing({ children, style }: { children: ReactNode; style: ViewStyle }) {
  const insets = useSafeAreaInsets();
  const typing = useKeyboard().h > 0;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} accessibilityViewIsModal style={[style, { paddingBottom: 0 }]}>
      <View style={{ flex: 1, paddingBottom: typing ? 8 : insets.bottom + 16 }}>{children}</View>
    </KeyboardAvoidingView>
  );
}

export default function Welcome() {
  const { S, byId, choosePseudo, restore, loginEmail, linkEmail, addDreams, say, bye, taken } = useGame();
  const { insets, sides } = useEdges(24);
  // Une progression sans pseudo : le sien a été pris pendant que son compte n'existait pas en ligne (reopen, ou un début sans réseau)
  const kept = !!taken || Object.keys(S.unlocked).length + S.list.length + S.checkins.length > 0;
  const [step, setStep] = useState<Step>(bye ? "bye" : kept ? "pseudo" : "hook");
  const [picked, setPicked] = useState<string[]>([]);
  const [own, setOwn] = useState("");
  const [v, setV] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  // L'adresse prouvée qui n'avait pas de compte : celui qu'on crée lui sera relié
  const [mail, setMail] = useState("");
  const large = useLarge();
  const google = useGoogle(); // demandé dès l'accroche : le bouton Google ne surgit pas après coup

  const goTo = (s: Step) => { setStep(s); setV(""); setErr(""); };
  const sign = useSignIn(async (s) => {
    const r = await loginEmail(s.token);
    if (r.ok) return null; // le compte est ouvert : l'accueil prend la place
    if (r.error === "none") { setMail(s.email); goTo("none"); return null; }
    return r.error || "server";
  });
  const otherMail = () => { sign.changeMail(); setMail(""); goTo("login"); };
  const pick = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const nDreams = picked.length + (own.trim() ? 1 : 0);

  /** Le pseudo est choisi : l'accueil prend la place. Renvoie ce qui l'empêche. */
  const choose = async (p: string) => {
    // Prise avant : cet écran disparaît dès que le pseudo est accepté, et refermerait la session trop tôt.
    // Sans e-mail à relier, on commence même sans réseau : le compte se crée dès qu'il revient.
    const session = sign.take(), r = await choosePseudo(p, !session);
    if (!r.ok) { sign.give(session); return r.error || "net"; }
    addDreams(picked, own);
    if (session) linkEmail(session.token).finally(() => closeSession(session));
    if (r.later) say("Pas de réseau pour l'instant. Commence quand même : ton compte se créera tout seul dès que ça revient.");
    return null;
  };

  const go = async (typed = v) => {
    if (busy) return;
    if (typed !== v) setV(typed);
    const k = normKey(typed);
    if (!isKey(k)) return setErr("Le code fait 16 caractères, par exemple ABCD-EFGH-JKMN-PQRS.");
    setBusy(true);
    const r = await restore(k);
    setBusy(false);
    if (!r.ok) setErr(r.error === "net" ? "Connexion impossible. Vérifie ton réseau et réessaie." : "Ce code ne correspond à aucun compte.");
  };

  // accessibilityViewIsModal : VoiceOver ne doit pas lire l'accueil, qui est caché derrière
  const shell = { position: "absolute", inset: 0, backgroundColor: C.bg, zIndex: 40, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16, ...sides } as const;
  const form = { ...shell, paddingTop: insets.top + 8 };
  const big = { letterSpacing: -0.6, lineHeight: 34 };
  const byCode = (
    <Press onPress={() => goTo("code")} accessibilityRole="button" style={{ alignItems: "center", justifyContent: "center", minHeight: 44, marginTop: 6 }}>
      <T w="semibold" size={15} color={C.muted} style={{ textAlign: "center" }}>J&apos;ai un code de récupération</T>
    </Press>
  );

  /* ---------- Le compte vient d'être supprimé : une fin claire, et un merci ---------- */
  if (step === "bye")
    return (
      <View accessibilityViewIsModal style={shell}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", gap: 16, paddingTop: 12, paddingBottom: FADE }} showsVerticalScrollIndicator={false}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.s2, alignItems: "center", justifyContent: "center" }}>
            <Icon name="check" size={32} color={C.ink} stroke={2.6} />
          </View>
          <T w="black" size={36} style={{ letterSpacing: -1, lineHeight: 40 }} accessibilityRole="header">C&apos;est fait</T>
          <T size={17} color={C.ink2} style={{ lineHeight: 24 }}>{bye}</T>
          <T size={17} color={C.ink2} style={{ lineHeight: 24 }}>Merci pour ce bout de chemin. Ce que tu as vécu dehors reste à toi.</T>
        </ScrollView>
        <Foot><Button kind="dark" label="Revenir au début" big onPress={() => goTo("hook")} /></Foot>
      </View>
    );

  /* ---------- 1. L'accroche ---------- */
  if (step === "hook")
    return (
      <View accessibilityViewIsModal style={shell}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", gap: 16, paddingTop: 12, paddingBottom: FADE }} showsVerticalScrollIndicator={false}>
          {/* La médaille de l'icône de l'app, et son nom */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.lemon, alignItems: "center", justifyContent: "center" }}>
              <Glyph name="star" size={24} bg={C.lemon} />
            </View>
            <T w="black" size={24} style={{ letterSpacing: -0.4 }}>Dehors</T>
          </View>
          <T w="black" size={36} style={{ letterSpacing: -1, lineHeight: 40 }} accessibilityRole="header">Tu as 100 envies en tête ?</T>
          <T size={17} color={C.ink2} style={{ lineHeight: 24 }}>Dehors, c&apos;est le jeu qui te fait sortir. Chaque chose faite en vrai devient un haut fait :</T>
          <Card pad={4} style={{ paddingHorizontal: 14 }}>
            {SHOW.map((id, i) => <Example key={id} a={byId[id]} n={i} last={i === SHOW.length - 1} />)}
          </Card>
        </ScrollView>
        <Foot>
          <Button label="C'est parti" big onPress={() => goTo("dreams")} />
          <Press onPress={() => goTo("login")} accessibilityRole="button" style={{ alignItems: "center", paddingVertical: 14 }}>
            <T w="semibold" size={15} color={C.ink2} style={{ textAlign: "center" }}>J&apos;ai déjà un compte</T>
          </Press>
        </Foot>
      </View>
    );

  /* ---------- « J'ai déjà un compte » ---------- */
  if (step === "login")
    return (
      <Writing style={form}>
        <Top onBack={sign.step === "code" ? sign.changeMail : () => goTo("hook")} />
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", gap: 14, paddingTop: 12 }} contentInset={{ bottom: FADE }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <T w="black" size={30} style={big} accessibilityRole="header">{sign.step === "code" ? "Regarde tes e-mails" : "Bon retour !"}</T>
          {sign.step === "mail" ? <T size={16} color={C.muted} style={{ lineHeight: 22 }}>{google ? "Connecte-toi" : "Entre l'adresse de ton compte"} : ta progression revient aussitôt.</T> : null}
          <SignIn s={sign} big autoFocus />
        </ScrollView>
        {sign.step === "mail" ? <Foot>{byCode}</Foot> : null}
      </Writing>
    );

  /* ---------- Cette adresse n'a pas de compte : en créer un, qui lui sera relié ---------- */
  if (step === "none")
    return (
      <View accessibilityViewIsModal style={form}>
        <Top onBack={otherMail} />
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", gap: 14, paddingTop: 12, paddingBottom: FADE }} showsVerticalScrollIndicator={false}>
          <T w="black" size={30} style={big} accessibilityRole="header">Pas encore de compte ici</T>
          <WithMail size={17} before="Aucun compte Dehors n'est relié à" mail={mail} after="Crée le tien : il ne manque qu'un pseudo." />
        </ScrollView>
        <Foot>
          <Button label="Créer mon compte" big onPress={() => goTo("dreams")} />
          <Button kind="dark" label="Essayer une autre adresse" big style={{ marginTop: 10 }} onPress={otherMail} />
          {byCode}
        </Foot>
      </View>
    );

  /* ---------- 2. Les rêves ---------- */
  const later = <T size={13} color={C.muted} style={{ textAlign: "center", paddingTop: 12 }}>Tu pourras en ajouter quand tu veux.</T>;
  if (step === "dreams")
    return (
      <Writing style={form}>
        <Top at={1} onBack={() => goTo(mail ? "none" : "hook")} />
        {/* Tout tient sur un petit iPhone, le champ compris : à vérifier si l'on ajoute une ligne */}
        <ScrollView contentContainerStyle={{ gap: 10, paddingTop: 8 }} contentInset={{ bottom: FADE }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <T w="black" size={30} style={big} accessibilityRole="header">Qu&apos;est-ce que tu rêves de faire ?</T>
          <T size={16} color={C.muted} style={{ lineHeight: 22 }}>Choisis-en trois, même les plus fous.</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {DREAMS.map((d) => {
              const on = picked.includes(d.id);
              return (
                <Press key={d.id} onPress={() => pick(d.id)} {...asPicked(on)} accessibilityLabel={d.label} hitSlop={{ top: 2, bottom: 2 }}
                  style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, maxWidth: "100%", paddingHorizontal: 12, borderRadius: 20, backgroundColor: on ? C.lemon : C.s2 }}>
                  <T size={16}>{d.emoji}</T>
                  <T w="semibold" size={14} side={132} style={{ flexShrink: 1 }} color={on ? C.on : C.ink}>{d.label}</T>
                </Press>
              );
            })}
          </View>
          <TextInput value={own} onChangeText={setOwn} maxLength={80} returnKeyType="done" placeholder="Un autre rêve ? Écris-le ici" placeholderTextColor={C.faint}
            accessibilityLabel="Un autre rêve" style={[inputStyle, { fontSize: 16 }]} />
          {large ? later : null}
        </ScrollView>
        <Foot>
          <Button label={nDreams ? (nDreams > 1 ? "Garder mes " + nDreams + " rêves" : "Garder mon rêve") : "Continuer"} big onPress={() => goTo("pseudo")} />
          {large ? null : later}
        </Foot>
      </Writing>
    );

  /* ---------- 3. Le pseudo ---------- */
  if (step === "pseudo")
    return (
      <Writing style={form}>
        <Top at={kept ? undefined : 2} onBack={kept ? undefined : () => goTo("dreams")} />
        <PseudoStep taken={taken} choose={choose}
          lead={kept ? (taken ? "« " + taken + " » est déjà pris." : "Ton ancien pseudo est déjà pris.") + " Choisis-en un autre : ta progression est gardée."
            : "Ton nom au classement. " + (mail ? "Ton compte sera relié à " + mail + "." : "Pas besoin d'e-mail ni de mot de passe.")} />
      </Writing>
    );

  /* ---------- Le code de récupération ---------- */
  return (
    <Writing style={form}>
      <Top onBack={() => goTo("login")} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", gap: 14, paddingTop: 12 }} contentInset={{ bottom: FADE }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <T w="black" size={30} style={big} accessibilityRole="header">Ton code de récupération</T>
        <T size={16} color={C.muted} style={{ lineHeight: 22 }}>Il fait 16 caractères. Sur ton autre téléphone, il est dans Profil, puis Ton compte.</T>
        <TextInput value={v} onChangeText={(t) => { setV(t); setErr(""); }} onSubmitEditing={(e) => go(e.nativeEvent.text)} submitBehavior="submit" returnKeyType="go" autoFocus
          autoCapitalize="characters" autoCorrect={false} maxLength={24} placeholder="ABCD-EFGH-JKMN-PQRS" placeholderTextColor={C.faint}
          accessibilityLabel="Ton code de récupération" style={inputStyle} />
        {err ? <T size={15} color={C.err} style={{ lineHeight: 21 }}>{err}</T> : null}
      </ScrollView>
      <Foot><Button label={busy ? "Un instant…" : "Retrouver ma progression"} big onPress={() => go()} busy={busy} /></Foot>
    </Writing>
  );
}
