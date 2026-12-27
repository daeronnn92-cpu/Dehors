// Premier lancement, en trois écrans : l'accroche (« Tu as 100 envies en tête ? »), « Qu'est-ce que tu rêves de
// faire ? » (les rêves choisis vont dans Ma liste de rêves), puis le pseudo. Pas de compte à créer pour commencer.
// « J'ai déjà un compte » mène à la connexion (e-mail ou Google) ; le code de récupération n'est qu'un secours, en bas.
// Et le mot de la fin, quand on vient de supprimer son compte.
import { DREAMS, isKey, normKey, pseudoError } from "@dehors/core";
import { useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useGame } from "@/lib/game";
import { closeSession, useGoogle } from "@/lib/signin";
import { C } from "@/lib/theme";
import { useKeyboard } from "./search";
import { inputStyle, SignIn, useSignIn } from "./signin";
import { Button, Icon, Press, RoundButton, T } from "./ui";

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

function HowRow({ icon, text }: { icon: string; text: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
      <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: C.s2, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={21} color={C.tint} />
      </View>
      <T size={16} color={C.ink2} style={{ flex: 1, lineHeight: 22 }}>{text}</T>
    </View>
  );
}

/** Le cadre des écrans où l'on écrit : tout remonte avec le clavier. La marge du bas est sur un bloc à part, car
 *  KeyboardAvoidingView efface celle de son propre style : le bas touchait le bord de l'écran. */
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
  const { S, choosePseudo, restore, loginEmail, linkEmail, addDreams, say, bye } = useGame();
  const insets = useSafeAreaInsets();
  // Une progression sans pseudo : le sien a été pris pendant que son compte n'existait plus (reopen, dans game.tsx)
  const kept = Object.keys(S.unlocked).length > 0;
  const [step, setStep] = useState<Step>(bye ? "bye" : kept ? "pseudo" : "hook");
  const [picked, setPicked] = useState<string[]>([]);
  const [own, setOwn] = useState("");
  const [v, setV] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  // L'adresse prouvée qui n'avait pas de compte : celui qu'on crée lui sera relié
  const [mail, setMail] = useState("");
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

  const go = async (typed = v) => {
    if (busy) return;
    if (typed !== v) setV(typed);
    if (step === "pseudo") {
      const p = typed.trim(), e = pseudoError(p);
      if (e) return setErr(e);
      setBusy(true);
      // Prise avant : cet écran disparaît dès que le pseudo est accepté, et refermerait la session trop tôt
      const session = sign.take(), r = await choosePseudo(p);
      setBusy(false);
      if (!r.ok) { sign.give(session); return setErr(pseudoError(p, r.error || "net")); }
      const n = addDreams(picked, own);
      if (session) linkEmail(session.token).finally(() => closeSession(session));
      say(n ? "Bienvenue, " + p + " ! " + (n > 1 ? "Tes " + n + " rêves sont" : "Ton rêve est") + " dans ta liste de rêves, dans l'onglet Hauts faits." : "Bienvenue, " + p + " ! Commence par le défi du jour.");
    } else if (step === "code") {
      const k = normKey(typed);
      if (!isKey(k)) return setErr("Le code fait 16 caractères, par exemple ABCD-EFGH-JKMN-PQRS.");
      setBusy(true);
      const r = await restore(k);
      setBusy(false);
      if (!r.ok) setErr(r.error === "net" ? "Connexion impossible. Vérifie ton réseau et réessaie." : "Ce code ne correspond à aucun compte.");
    }
  };

  // accessibilityViewIsModal : VoiceOver ne doit pas lire l'accueil, qui est caché derrière
  const shell = { position: "absolute", inset: 0, backgroundColor: C.bg, zIndex: 40, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16, paddingHorizontal: 24 } as const;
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
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", gap: 16, paddingVertical: 12 }} showsVerticalScrollIndicator={false}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.s2, alignItems: "center", justifyContent: "center" }}>
            <Icon name="check" size={32} color={C.ink} stroke={2.6} />
          </View>
          <T w="black" size={36} style={{ letterSpacing: -1, lineHeight: 40 }} accessibilityRole="header">C&apos;est fait</T>
          <T size={17} color={C.ink2} style={{ lineHeight: 24 }}>{bye}</T>
          <T size={17} color={C.ink2} style={{ lineHeight: 24 }}>Merci pour ce bout de chemin. Ce que tu as vécu dehors reste à toi.</T>
        </ScrollView>
        <Button kind="dark" label="Revenir au début" big onPress={() => goTo("hook")} />
      </View>
    );

  /* ---------- 1. L'accroche ---------- */
  if (step === "hook")
    return (
      <View accessibilityViewIsModal style={shell}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", gap: 16, paddingVertical: 12 }} showsVerticalScrollIndicator={false}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.lemon, alignItems: "center", justifyContent: "center" }}>
            <Icon name="compass" size={34} color={C.on} />
          </View>
          <T w="black" size={36} style={{ letterSpacing: -1, lineHeight: 40 }} accessibilityRole="header">Tu as 100 envies en tête ?</T>
          <T size={17} color={C.ink2} style={{ lineHeight: 24 }}>Fais-en ta liste, puis avance, une envie après l&apos;autre. Chaque chose faite devient un haut fait : tu vois tout le chemin parcouru.</T>
          <View style={{ gap: 14, marginTop: 8 }}>
            <HowRow icon="star" text="Ta liste de rêves, à cocher une à une" />
            <HowRow icon="target" text="Un défi par jour, simple, tout près de toi" />
            <HowRow icon="pin" text="Les villes et les lieux où tu vas, validés par GPS" />
          </View>
        </ScrollView>
        <Button label="C'est parti" big onPress={() => goTo("dreams")} />
        <Press onPress={() => goTo("login")} accessibilityRole="button" style={{ alignItems: "center", paddingVertical: 14 }}>
          <T w="semibold" size={15} color={C.ink2} style={{ textAlign: "center" }}>J&apos;ai déjà un compte</T>
        </Press>
      </View>
    );

  /* ---------- « J'ai déjà un compte » ---------- */
  if (step === "login")
    return (
      <Writing style={form}>
        <Top onBack={sign.step === "code" ? sign.changeMail : () => goTo("hook")} />
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", gap: 14, paddingVertical: 12 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <T w="black" size={30} style={big} accessibilityRole="header">{sign.step === "code" ? "Regarde tes e-mails" : "Bon retour !"}</T>
          {sign.step === "mail" ? <T size={16} color={C.muted} style={{ lineHeight: 22 }}>{google ? "Connecte-toi" : "Entre l'adresse de ton compte"} : ta progression revient aussitôt.</T> : null}
          <SignIn s={sign} big autoFocus />
        </ScrollView>
        {sign.step === "mail" ? byCode : null}
      </Writing>
    );

  /* ---------- Cette adresse n'a pas de compte : en créer un, qui lui sera relié ---------- */
  if (step === "none")
    return (
      <View accessibilityViewIsModal style={form}>
        <Top onBack={otherMail} />
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", gap: 14, paddingVertical: 12 }} showsVerticalScrollIndicator={false}>
          <T w="black" size={30} style={big} accessibilityRole="header">Pas encore de compte ici</T>
          <T size={17} color={C.ink2} style={{ lineHeight: 24 }}>Aucun compte Dehors n&apos;est relié à <T w="bold" size={17}>{mail}</T>. Crée le tien : il ne manque qu&apos;un pseudo.</T>
        </ScrollView>
        <Button label="Créer mon compte" big onPress={() => goTo("dreams")} />
        <Button kind="dark" label="Essayer une autre adresse" big style={{ marginTop: 10 }} onPress={otherMail} />
        {byCode}
      </View>
    );

  /* ---------- 2. Les rêves ---------- */
  if (step === "dreams")
    return (
      <Writing style={form}>
        <Top at={1} onBack={() => goTo(mail ? "none" : "hook")} />
        <ScrollView contentContainerStyle={{ gap: 14, paddingVertical: 12 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <T w="black" size={30} style={big} accessibilityRole="header">Qu&apos;est-ce que tu rêves de faire ?</T>
          <T size={16} color={C.muted} style={{ lineHeight: 22 }}>Choisis-en autant que tu veux, même ceux qui te semblent loin.</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {DREAMS.map((d) => {
              const on = picked.includes(d.id);
              return (
                <Press key={d.id} onPress={() => pick(d.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={d.label} hitSlop={{ top: 2, bottom: 2 }}
                  style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: 20, backgroundColor: on ? C.lemon : C.s2 }}>
                  <T size={16}>{d.emoji}</T>
                  <T w="semibold" size={14} color={on ? C.on : C.ink}>{d.label}</T>
                </Press>
              );
            })}
          </View>
          <TextInput value={own} onChangeText={setOwn} maxLength={80} returnKeyType="done" placeholder="Un autre rêve ? Écris-le ici" placeholderTextColor={C.faint}
            accessibilityLabel="Un autre rêve" style={[inputStyle, { fontSize: 16, marginTop: 4 }]} />
        </ScrollView>
        <Button label={nDreams ? (nDreams > 1 ? "Garder mes " + nDreams + " rêves" : "Garder mon rêve") : "Continuer"} big onPress={() => goTo("pseudo")} />
        <T size={13} color={C.muted} style={{ textAlign: "center", paddingTop: 12 }}>Tu pourras en ajouter quand tu veux.</T>
      </Writing>
    );

  /* ---------- 3. Le pseudo, ou le code de récupération ---------- */
  const code = step === "code";
  return (
    <Writing style={form}>
      <Top at={code || kept ? undefined : 2} onBack={code ? () => goTo("login") : kept ? undefined : () => goTo("dreams")} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", gap: 14, paddingVertical: 12 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <T w="black" size={30} style={big} accessibilityRole="header">{code ? "Ton code de récupération" : "Comment on t'appelle ?"}</T>
        <T size={16} color={C.muted} style={{ lineHeight: 22 }}>
          {code ? "Il fait 16 caractères. Sur ton autre téléphone, il est dans Profil, puis Ton compte."
            : kept ? "Ton ancien pseudo est déjà pris. Choisis-en un autre : ta progression est gardée."
              : mail ? "Ton pseudo apparaît au classement. Ton compte sera relié à " + mail + "." : "Ton pseudo apparaît au classement. Pas besoin d'e-mail ni de mot de passe."}
        </T>
        <TextInput value={v} onChangeText={(t) => { setV(t); setErr(""); }} onSubmitEditing={(e) => go(e.nativeEvent.text)} submitBehavior="submit" returnKeyType="go" autoFocus
          autoCapitalize={code ? "characters" : "words"} autoCorrect={false} maxLength={code ? 24 : 20}
          placeholder={code ? "ABCD-EFGH-JKMN-PQRS" : "Par exemple : Marco"} placeholderTextColor={C.faint}
          accessibilityLabel={code ? "Ton code de récupération" : "Ton pseudo"} style={inputStyle} />
        {err ? <T size={15} color={C.err} style={{ lineHeight: 21 }}>{err}</T> : null}
      </ScrollView>
      <Button label={busy ? "Un instant…" : code ? "Retrouver ma progression" : "C'est parti"} big onPress={() => go()} busy={busy} />
    </Writing>
  );
}
