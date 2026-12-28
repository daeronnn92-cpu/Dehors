// La connexion, la même partout : au premier lancement (« J'ai déjà un compte ») et dans Ton compte. Google quand il est
// ouvert, sinon son adresse e-mail et un code à 6 chiffres. Jamais de mot de passe.
// useSignIn garde l'étape et la session pour l'écran ; SignIn dessine les champs.
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, ActivityIndicator, TextInput, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { authErr, checkCode, closeSession, isEmail, lastSent, sendCode, useGoogle, WAIT, withGoogle, type Session } from "@/lib/signin";
import { C, F, scheme } from "@/lib/theme";
import { working } from "@/lib/voice";
import { Button, Press, T, useLarge } from "./ui";

/** Le style des champs où l'on écrit. Les couleurs sont relues à chaque affichage (get) : elles changent avec le thème. */
export const inputStyle = {
  height: 54, borderRadius: 16, fontFamily: F.semibold, fontSize: 17, paddingHorizontal: 16,
  get backgroundColor() { return C.s2; },
  get color() { return C.ink; },
};

/** Une phrase qui cite une adresse e-mail. Avec les plus grandes lettres, l'adresse prend sa ligne, et rapetisse au lieu de se
 *  couper en deux. */
export function WithMail({ before, mail, after, size = 16 }: { before: string; mail: string; after?: string; size?: number }) {
  const large = useLarge(), text = { lineHeight: Math.round(size * 1.43) };
  if (large)
    return (
      <View accessible style={{ gap: 4 }}>
        <T size={size} color={C.ink2}>{before}</T>
        <T w="bold" size={size} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.4}>{mail}</T>
        {after ? <T size={size} color={C.ink2}>{after}</T> : null}
      </View>
    );
  return <T size={size} color={C.ink2} style={text}>{before} <T w="bold" size={size}>{mail}</T>.{after ? " " + after : ""}</T>;
}

/** Ce qui peut arriver une fois connecté, en mots simples. Le reste vient de l'écran, déjà écrit. */
const AFTER: Record<string, string> = {
  net: "Connexion impossible. Vérifie ton réseau et réessaie.",
  auth: "Ta connexion a expiré. Recommence, c'est rapide.",
  server: "Ça n'a pas marché. Réessaie dans un instant.",
};

/**
 * onSession : la session est ouverte, à l'écran de relier ou de retrouver le compte. Il rend ce qui n'a pas marché ("net",
 * "auth", "server" ou une phrase), ou null. La session reste ouverte pour réessayer sans nouveau code ; elle se referme
 * toute seule avec l'écran, sauf s'il la garde (take). known : l'adresse qu'on connaît déjà, écrite d'avance.
 */
export function useSignIn(onSession: (s: Session) => Promise<string | null>, known = "") {
  const [step, setStep] = useState<"mail" | "code">(() => (lastSent() ? "code" : "mail"));
  const [sent, setSent] = useState(() => lastSent() || { to: "", at: 0, again: false });
  const [email, setMail] = useState(sent.to || known);
  const [code, setDigits] = useState("");
  const [busy, setBusy] = useState<"" | "google" | "mail" | "code">("");
  const [err, setErr] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const held = useRef<Session | null>(null);
  const drop = () => { closeSession(held.current); held.current = null; };
  useEffect(() => () => { closeSession(held.current); held.current = null; }, []);
  // Le compte à rebours avant de pouvoir redemander un code
  useEffect(() => {
    if (step !== "code") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [step]);

  const fail = (m: string) => { setErr(m); AccessibilityInfo.announceForAccessibility(m); };
  const hand = async (s: Session) => {
    held.current = s;
    const e = await onSession(s);
    if (!e) return;
    if (e === "auth") {
      drop();
      if (step === "code") { setDigits(""); return fail("Ce code a expiré. Demandes-en un nouveau."); }
    }
    fail(AFTER[e] || (e.includes(" ") ? e : AFTER.server)); // un code inconnu ne s'affiche jamais tel quel
  };

  /** typed : le texte du clavier, plus frais que celui de l'écran quand on touche « Envoyer » juste après l'avoir tapé. */
  const send = async (again = false, typed = email) => {
    const v = typed.trim().toLowerCase();
    if (busy) return;
    if (typed !== email) setMail(typed);
    if (!isEmail(v)) return fail("Vérifie ton adresse : il manque quelque chose, comme « @ » ou « .fr ».");
    // La même adresse, et un code encore tout frais : pas besoin d'en envoyer un autre
    if (!again && v === sent.to && Date.now() - sent.at < WAIT * 1000) { setNow(Date.now()); setErr(""); return setStep("code"); }
    drop();
    setBusy("mail"); setErr("");
    try {
      setSent(await sendCode(v, again));
      setMail(v); setDigits(""); setNow(Date.now()); setStep("code");
      if (again) AccessibilityInfo.announceForAccessibility("Nouveau code envoyé.");
    } catch (e) { fail(authErr(e)); } finally { setBusy(""); }
  };

  const verify = async (c: string) => {
    if (busy) return;
    if (c.length < 6) return fail("Le code compte 6 chiffres.");
    setBusy("code"); setErr("");
    let s = held.current;
    try { s = s || (await checkCode(sent.to, c)); } catch (e) {
      // Mauvais code : le champ se vide, prêt pour le bon. Sans réseau, il reste.
      if ((e as { status?: number })?.status) setDigits("");
      fail(authErr(e));
    }
    if (s) await hand(s);
    setBusy("");
  };

  const google = async () => {
    if (busy) return;
    setBusy("google"); setErr("");
    try {
      const s = held.current || (await withGoogle());
      if (s) await hand(s);
    } catch (e) { fail((e as { status?: number })?.status ? "Google n'a pas répondu comme prévu. Réessaie, ou utilise ton e-mail." : authErr(e)); } finally { setBusy(""); }
  };

  return {
    step, email, code, busy, err, sent, wait: Math.max(0, Math.ceil(WAIT - (now - sent.at) / 1000)), send, verify, google,
    setEmail: (t: string) => { setMail(t); setErr(""); },
    /** Validé tout seul au 6e chiffre : dans Supabase, « Email OTP length » doit rester à 6. */
    setCode: (t: string) => { const c = t.replace(/\D/g, "").slice(0, 6); setDigits(c); setErr(""); if (c.length === 6 && c !== code) verify(c); },
    /** Revenir à l'adresse. La session ouverte ne sert plus. */
    changeMail: () => { drop(); setErr(""); setDigits(""); setStep("mail"); },
    /** La session ouverte, pour la suite de l'écran. */
    session: () => held.current,
    /** Prend la session : c'est à l'écran de la refermer (closeSession), ou de la rendre (give). */
    take: () => { const s = held.current; held.current = null; return s; },
    give: (s: Session | null) => { held.current = s; },
  };
}

// Le « G » officiel, comme le demande Google sur ses boutons de connexion
const G = '<svg viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

function GoogleButton({ onPress, busy, disabled, big }: { onPress: () => void; busy: boolean; disabled: boolean; big?: boolean }) {
  const dark = scheme === "dark", ink = dark ? "#E3E3E3" : "#1F1F1F";
  return (
    <Press onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }} {...working(busy)}
      style={{ minHeight: big ? 64 : 50, borderRadius: big ? 20 : 16, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12,
        backgroundColor: dark ? "#131314" : "#FFFFFF", borderWidth: 1, borderColor: dark ? "#8E918F" : "#747775" }}>
      {busy ? <ActivityIndicator color={ink} /> : <SvgXml xml={G} width={20} height={20} />}
      <T w="semibold" size={big ? 18 : 16} color={ink} style={{ flexShrink: 1 }}>Continuer avec Google</T>
    </Press>
  );
}

/** Une action secondaire, en texte, avec 44 points à toucher. */
function Quiet({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Press onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }} style={{ minHeight: 44, justifyContent: "center" }}>
      <T w="semibold" size={15} color={disabled ? C.muted : C.tint}>{label}</T>
    </Press>
  );
}

/** Les champs de la connexion. autoFocus : le clavier s'ouvre tout de suite (sauf si Google est proposé au-dessus). */
export function SignIn({ s, autoFocus, big }: { s: ReturnType<typeof useSignIn>; autoFocus?: boolean; big?: boolean }) {
  const google = useGoogle();
  const problem = s.err ? <T size={15} color={C.err} style={{ lineHeight: 21 }}>{s.err}</T> : null;

  // key : deux champs bien distincts. Sans elle, React réutilise celui de l'adresse pour le code, et le curseur n'y va pas.
  if (s.step === "mail")
    return (
      <View key="mail" style={{ gap: 12 }}>
        {google ? (
          <>
            <GoogleButton onPress={s.google} busy={s.busy === "google"} disabled={!!s.busy} big={big} />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 2 }}>
              <View style={{ flex: 1, height: 1, backgroundColor: C.line2 }} />
              <T size={14} color={C.muted}>ou avec ton e-mail</T>
              <View style={{ flex: 1, height: 1, backgroundColor: C.line2 }} />
            </View>
          </>
        ) : null}
        <TextInput value={s.email} onChangeText={s.setEmail} placeholder="toi@exemple.fr" placeholderTextColor={C.faint} autoFocus={autoFocus && !google}
          keyboardType="email-address" autoCapitalize="none" autoCorrect={false} spellCheck={false} autoComplete="email" textContentType="emailAddress" maxLength={200}
          style={inputStyle} accessibilityLabel="Ton adresse e-mail" onSubmitEditing={(e) => s.send(false, e.nativeEvent.text)}
          submitBehavior="submit" returnKeyType="send" />
        {problem}
        <Button big={big} label={s.busy === "mail" ? "Envoi…" : "Recevoir mon code"} onPress={() => s.send()} busy={s.busy === "mail"} disabled={!s.email.trim() || s.busy === "google"} />
        <T size={14} color={C.muted} style={{ lineHeight: 20 }}>Pas de mot de passe : tu reçois un code à 6 chiffres.</T>
      </View>
    );

  return (
    <View key="code" style={{ gap: 12 }}>
      <WithMail before={s.sent.again ? "Nouveau code envoyé à" : "Code envoyé à"} mail={s.sent.to} after="Il arrive en moins d'une minute, parfois dans les indésirables." />
      {/* L'iPhone propose le code reçu dans Mail juste au-dessus du clavier. Pas de letterSpacing ici : iOS réutilise ses
          champs, et le suivant (le pseudo) garderait les lettres écartées. */}
      <TextInput value={s.code} onChangeText={s.setCode} autoFocus placeholder="– – – – – –" placeholderTextColor={C.faint} maxFontSizeMultiplier={1.5}
        keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={12}
        style={[inputStyle, { height: 64, fontSize: 28, textAlign: "center" }]} accessibilityLabel="Code à 6 chiffres reçu par e-mail" />
      {problem}
      <Button big={big} label={s.busy === "code" ? "Vérification…" : "Valider"} onPress={() => s.verify(s.code)} busy={s.busy === "code"} disabled={s.code.length < 6} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 16 }}>
        <Quiet label={s.busy === "mail" ? "Envoi…" : s.wait > 0 ? "Nouveau code dans " + s.wait + " s" : "Renvoyer un code"} onPress={() => s.send(true)} disabled={!!s.busy || s.wait > 0} />
        <Quiet label="Changer d'adresse" onPress={s.changeMail} disabled={!!s.busy} />
      </View>
    </View>
  );
}
