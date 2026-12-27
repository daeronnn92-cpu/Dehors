// Sécurise ta progression : on relie le compte à une adresse e-mail, sans mot de passe.
// Supabase Auth envoie un code à 6 chiffres ; une fois validé, link_account relie le compte et la session est refermée.
// Ensuite, l'adresse permet de retrouver sa progression (comme sur le site), et le haut fait Coffre-fort se débloque.
import { router } from "expo-router";
import { useState } from "react";
import { TextInput } from "react-native";
import { Screen } from "@/components/screen";
import { Button, Card, T } from "@/components/ui";
import { inputStyle } from "@/components/welcome";
import { auth, NetError } from "@/lib/api";
import { useGame } from "@/lib/game";
import { C } from "@/lib/theme";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Les erreurs de Supabase Auth, en mots simples (comme sur le site). */
function authErr(e: unknown) {
  const er = e as NetError, c = String(er?.message || ""), st = er?.status || 0;
  if (!st) return "Connexion impossible. Vérifie ton réseau et réessaie.";
  if (st === 429 || /rate_limit/.test(c)) return "Trop de demandes d'un coup. Réessaie dans une minute.";
  if (/email_address_invalid|validation_failed/.test(c)) return "Cette adresse e-mail n'est pas valide.";
  if (/otp_expired|otp|invalid_grant|bad_code|flow_state/.test(c) || st === 403) return "Code incorrect ou expiré.";
  if (/not_authorized|smtp|email_send/.test(c) || st >= 500) return "L'envoi des e-mails ne marche pas pour l'instant. Réessaie plus tard.";
  return "Ça n'a pas marché. Réessaie dans un instant.";
}

export default function Securite() {
  const { account, linkEmail, T: tot, say } = useGame();
  const [step, setStep] = useState<"mail" | "code">("mail");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");

  const send = async () => {
    const v = email.trim().toLowerCase();
    if (!EMAIL_RE.test(v)) return setErr("Cette adresse e-mail n'est pas valide.");
    setBusy(true); setErr("");
    try {
      await auth("otp", { email: v, create_user: true });
      setEmail(v); setCode(""); setStep("code");
      setInfo("Code envoyé à " + v + ". Il arrive en moins d'une minute (regarde aussi dans les spams).");
    } catch (e) { setErr(authErr(e)); } finally { setBusy(false); }
  };

  const verify = async () => {
    const c = code.replace(/\D/g, "");
    if (c.length < 6) return setErr("Le code compte 6 chiffres.");
    setBusy(true); setErr("");
    let token = "";
    try {
      const s = await auth<{ access_token?: string }>("verify", { type: "email", email, token: c });
      token = s?.access_token || "";
    } catch (e) { setErr(authErr(e)); setBusy(false); return; }
    if (!token) { setErr("Ça n'a pas marché. Réessaie dans un instant."); setBusy(false); return; }
    const r = await linkEmail(token);
    setBusy(false);
    if (r.ok) { say("Compte sécurisé : ta progression te suit partout."); router.back(); return; }
    if (r.error === "other") setErr("Cette adresse est déjà reliée à un autre compte" + (r.pseudo ? " (« " + r.pseudo + " »)" : "") + ". Choisis une autre adresse.");
    else if (r.error === "already") setErr("Ton compte est déjà relié à " + (r.email || "une autre adresse") + ".");
    else if (r.error === "net") setErr("Connexion impossible. Vérifie ton réseau et réessaie.");
    else setErr("Impossible de sécuriser ton compte pour l'instant.");
  };

  if (account.email) {
    return (
      <Screen back sheet title="Ta progression">
        <Card style={{ gap: 10 }}>
          <T w="bold" size={17}>C’est déjà fait</T>
          <T size={14} color={C.ink2}>Ton compte est relié à {account.email}.</T>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen back sheet title="Sécurise ta progression" keyboardShouldPersistTaps="handled">
      <Card style={{ gap: 12 }}>
        <T w="bold" size={19}>{tot.pts.toLocaleString("fr-FR")} points qui ne tiennent qu’à ce téléphone</T>
        <T size={14} color={C.ink2} style={{ lineHeight: 20 }}>
          S’il casse, se perd ou se fait voler, tout s’envole. Relie ton e-mail : ta progression te suivra partout. Pas de mot de passe, juste un code. Et le haut fait Coffre-fort est pour toi.
        </T>
      </Card>

      {step === "mail" ? (
        <Card style={{ gap: 12 }}>
          <T w="bold" size={16}>Ton adresse e-mail</T>
          <TextInput value={email} onChangeText={(t) => { setEmail(t); setErr(""); }} placeholder="toi@exemple.fr" placeholderTextColor={C.faint}
            keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress"
            style={inputStyle} accessibilityLabel="Adresse e-mail" onSubmitEditing={send} returnKeyType="send" />
          {err ? <T size={14} color={C.err}>{err}</T> : null}
          <Button label={busy ? "Envoi…" : "Recevoir mon code"} onPress={send} busy={busy} disabled={!email.trim()} />
        </Card>
      ) : (
        <Card style={{ gap: 12 }}>
          <T w="bold" size={16}>Le code reçu par e-mail</T>
          {info ? <T size={14} color={C.ink2}>{info}</T> : null}
          <TextInput value={code} onChangeText={(t) => { setCode(t.replace(/\D/g, "").slice(0, 6)); setErr(""); }} placeholder="123456" placeholderTextColor={C.faint}
            keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6}
            style={[inputStyle, { letterSpacing: 6, textAlign: "center" }]} accessibilityLabel="Code à 6 chiffres" onSubmitEditing={verify} />
          {err ? <T size={14} color={C.err}>{err}</T> : null}
          <Button label={busy ? "Vérification…" : "Valider"} onPress={verify} busy={busy} disabled={code.length < 6} />
          <Button kind="dark" label="Renvoyer un code" onPress={send} disabled={busy} />
          <Button kind="dark" label="Changer d'adresse" onPress={() => { setStep("mail"); setErr(""); }} disabled={busy} />
        </Card>
      )}
    </Screen>
  );
}
