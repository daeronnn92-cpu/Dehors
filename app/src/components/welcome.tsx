// Premier lancement, en trois écrans : l'accroche (« Tu as 100 envies en tête ? »), « Qu'est-ce que tu rêves de
// faire ? » (les rêves choisis vont dans Ma liste de rêves), puis le pseudo. « J'ai déjà un compte » mène tout de
// suite au code de récupération. Et le mot de la fin, quand on vient de supprimer son compte.
import { DREAMS, isKey, normKey, pseudoError } from "@dehors/core";
import { useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useGame } from "@/lib/game";
import { C, F } from "@/lib/theme";
import { useKeyboard } from "./search";
import { Button, Icon, Press, T } from "./ui";

/** Les couleurs sont relues à chaque affichage (get) : elles changent avec le thème clair ou sombre. */
export const inputStyle = {
  height: 54, borderRadius: 16, fontFamily: F.semibold, fontSize: 17, paddingHorizontal: 16,
  get backgroundColor() { return C.s2; },
  get color() { return C.ink; },
};

type Step = "hook" | "dreams" | "pseudo" | "code" | "bye";

/** Les trois points du haut : où on en est. */
function Dots({ at }: { at: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 6 }} accessible accessibilityLabel={"Étape " + (at + 1) + " sur 3"}>
      {[0, 1, 2].map((i) => <View key={i} style={{ width: i === at ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: i <= at ? C.lemon : C.s3 }} />)}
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
  const { S, choosePseudo, restore, addDreams, say, bye } = useGame();
  const insets = useSafeAreaInsets();
  // Une progression sans pseudo : le sien a été pris pendant que son compte n'existait plus (reopen, dans game.tsx)
  const kept = Object.keys(S.unlocked).length > 0;
  const [step, setStep] = useState<Step>(bye ? "bye" : kept ? "pseudo" : "hook");
  const [picked, setPicked] = useState<string[]>([]);
  const [own, setOwn] = useState("");
  const [v, setV] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const goTo = (s: Step) => { setStep(s); setV(""); setErr(""); };
  const pick = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const nDreams = picked.length + (own.trim() ? 1 : 0);

  const go = async () => {
    if (busy) return;
    if (step === "pseudo") {
      const p = v.trim(), e = pseudoError(p);
      if (e) return setErr(e);
      setBusy(true);
      const r = await choosePseudo(p);
      setBusy(false);
      if (!r.ok) return setErr(pseudoError(p, r.error || "net"));
      const n = addDreams(picked, own);
      say(n ? "Bienvenue, " + p + " ! " + (n > 1 ? "Tes " + n + " rêves sont" : "Ton rêve est") + " dans ta liste de rêves, dans l'onglet Hauts faits." : "Bienvenue, " + p + " ! Commence par le défi du jour.");
    } else if (step === "code") {
      const k = normKey(v);
      if (!isKey(k)) return setErr("Le code fait 16 caractères, par exemple ABCD-EFGH-JKMN-PQRS.");
      setBusy(true);
      const r = await restore(k);
      setBusy(false);
      if (!r.ok) setErr(r.error === "net" ? "Connexion impossible. Vérifie ton réseau et réessaie." : "Ce code ne correspond à aucun compte.");
    }
  };

  // accessibilityViewIsModal : VoiceOver ne doit pas lire l'accueil, qui est caché derrière
  const shell = { position: "absolute", inset: 0, backgroundColor: C.bg, zIndex: 40, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16, paddingHorizontal: 24 } as const;

  /* ---------- Le compte vient d'être supprimé : une fin claire, et un merci ---------- */
  if (step === "bye")
    return (
      <View accessibilityViewIsModal style={shell}>
        <View style={{ flex: 1, justifyContent: "center", gap: 16 }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.s2, alignItems: "center", justifyContent: "center" }}>
            <Icon name="check" size={32} color={C.ink} stroke={2.6} />
          </View>
          <T w="black" size={36} style={{ letterSpacing: -1, lineHeight: 40 }} accessibilityRole="header">C&apos;est fait</T>
          <T size={17} color={C.ink2} style={{ lineHeight: 24 }}>{bye}</T>
          <T size={17} color={C.ink2} style={{ lineHeight: 24 }}>Merci pour ce bout de chemin. Ce que tu as vécu dehors reste à toi.</T>
        </View>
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
        <Press onPress={() => goTo("code")} accessibilityRole="button" style={{ alignItems: "center", paddingVertical: 14 }}>
          <T w="semibold" size={15} color={C.ink2}>J&apos;ai déjà un compte</T>
        </Press>
      </View>
    );

  /* ---------- 2. Les rêves ---------- */
  if (step === "dreams")
    return (
      <Writing style={shell}>
        <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 16 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Dots at={1} />
          <T w="black" size={30} style={{ letterSpacing: -0.6, lineHeight: 34, marginTop: 6 }} accessibilityRole="header">Qu&apos;est-ce que tu rêves de faire ?</T>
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
    <Writing style={shell}>
      <View style={{ flex: 1, justifyContent: "center", gap: 14 }}>
        {code ? null : <Dots at={2} />}
        <T w="black" size={30} style={{ letterSpacing: -0.6, lineHeight: 34 }} accessibilityRole="header">{code ? "Bon retour !" : "Comment on t'appelle ?"}</T>
        <T size={16} color={C.muted} style={{ lineHeight: 22 }}>
          {code ? "Entre ton code de récupération. Tu le trouves dans Profil, puis Ton compte, sur ton autre téléphone."
            : kept ? "Ton ancien pseudo est déjà pris. Choisis-en un autre : ta progression est gardée." : "Ton pseudo apparaît au classement. Pas besoin d'e-mail ni de mot de passe."}
        </T>
        <TextInput value={v} onChangeText={(t) => { setV(t); setErr(""); }} onSubmitEditing={go} returnKeyType="go" autoFocus
          autoCapitalize={code ? "characters" : "words"} autoCorrect={false} maxLength={code ? 24 : 20}
          placeholder={code ? "ABCD-EFGH-JKMN-PQRS" : "Par exemple : Marco"} placeholderTextColor={C.faint}
          accessibilityLabel={code ? "Ton code de récupération" : "Ton pseudo"} style={inputStyle} />
        {err ? <T size={14} color={C.err}>{err}</T> : null}
      </View>
      <Button label={busy ? "Un instant…" : code ? "Retrouver ma progression" : "C'est parti"} big onPress={go} busy={busy} />
      <Press onPress={() => goTo(code ? "hook" : "dreams")} accessibilityRole="button" style={{ alignItems: "center", paddingVertical: 14 }}>
        <T w="semibold" size={15} color={C.ink2}>{code ? "Créer un nouveau compte" : "Retour"}</T>
      </Press>
    </Writing>
  );
}
