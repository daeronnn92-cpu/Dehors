// Enregistre ta progression : le compte est relié à ton adresse e-mail (ou à Google), sans mot de passe, et le haut fait
// Coffre-fort se débloque. Si l'adresse a déjà un compte, on propose de le rejoindre. Le même écran sert à se reconnecter
// quand le serveur ne retrouve plus le compte de ce téléphone (LostAccount, dans _layout.tsx).
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";
import { Screen, useOpen } from "@/components/screen";
import { SignIn, useSignIn } from "@/components/signin";
import { Button, Card, Press, T } from "@/components/ui";
import { rpc } from "@/lib/api";
import { useGame } from "@/lib/game";
import { C } from "@/lib/theme";

const ERR: Record<string, string> = {
  net: "Connexion impossible. Vérifie ton réseau et réessaie.",
  auth: "Ta connexion a expiré. Reviens en arrière et recommence, c'est rapide.",
};
const errOf = (e?: string) => ERR[e || ""] || "Ça n'a pas marché. Réessaie dans un instant.";

export default function Connexion() {
  const { S, account, linkEmail, loginEmail, reopen, T: tot, R, say } = useGame();
  /** why : l'app propose d'elle-même (5e haut fait, nouveau rang…), voir SaveOffer dans _layout.tsx. */
  const { why } = useLocalSearchParams<{ why?: string }>();
  // other : l'adresse a déjà un compte, celui de ce pseudo. gone : cette adresse n'en a aucun, alors qu'on cherchait le sien.
  const [other, setOther] = useState<string | null>(null);
  const [gone, setGone] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const back = !account.ok || account.lost; // se reconnecter, au lieu de relier
  const open = useOpen();
  const home = () => { if (open.current) router.dismissTo("/"); };

  const sign = useSignIn(async (s) => {
    if (back) {
      const r = await loginEmail(s.token);
      if (r.ok) { home(); return null; }
      if (r.error === "none") { setGone(s.email); return null; }
      return r.error || "server";
    }
    const r = await linkEmail(s.token);
    if (r.ok) { say("C'est enregistré : ta progression te suit partout."); if (open.current) router.back(); return null; }
    if (r.error === "other") { setOther(r.pseudo || ""); return null; }
    if (r.error === "already") return "Ton compte est déjà relié à " + (r.email || "une autre adresse") + ".";
    return r.error || "server";
  }, (back && account.email) || "");
  useEffect(() => { if (!account.email) rpc("track", { p_step: "secure_view" }).catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const fail = (e?: string) => { const m = errOf(e); setErr(m); AccessibilityInfo.announceForAccessibility(m); };
  /** Revenir au choix de l'adresse. */
  const again = () => { setOther(null); setGone(""); setErr(""); sign.changeMail(); };

  const join = async () => {
    const s = sign.session();
    if (!s) return again();
    setBusy(true); setErr("");
    const r = await loginEmail(s.token, true);
    setBusy(false);
    if (r.ok) home(); else fail(r.error);
  };

  const recreate = async () => {
    const s = sign.session();
    setBusy(true); setErr("");
    const r = await reopen(true);
    if (r.ok) {
      const l = s ? await linkEmail(s.token) : { ok: false };
      say(l.ok ? "Ton nouveau compte est prêt : ta progression te suit partout." : "Ta progression est gardée. Pense à ajouter ton e-mail dans Ton compte.");
    }
    setBusy(false);
    // "taken" : l'écran d'accueil attend derrière, pour choisir un autre pseudo
    if (r.ok || r.error === "taken") home(); else fail(r.error);
  };

  const problem = err ? <T size={15} color={C.err} style={{ lineHeight: 21 }}>{err}</T> : null;

  if (account.email && !back)
    return (
      <Screen back sheet title="Ta progression">
        <Card style={{ gap: 10 }}>
          <T w="bold" size={19}>C&apos;est déjà enregistré</T>
          <T size={16} color={C.ink2} style={{ lineHeight: 23 }}>Ton compte est relié à {account.email}.</T>
        </Card>
      </Screen>
    );

  if (other != null)
    return (
      <Screen back onBack={again} sheet title="Tu as déjà un compte">
        <Card style={{ gap: 14 }}>
          <T w="bold" size={19} accessibilityRole="header">{other ? "C'est toi, « " + other + " » ?" : "C'est bien le tien ?"}</T>
          <T size={16} color={C.ink2} style={{ lineHeight: 23 }}>
            Cette adresse est déjà la sienne. Si tu le rejoins, tes hauts faits d&apos;ici s&apos;y ajoutent{account.admin ? ". Le compte « " + S.pseudo + " » reste : il gère Dehors." : ", puis le compte « " + S.pseudo + " » disparaît."}
          </T>
          {problem}
          <Button label={busy ? "Un instant…" : other ? "Rejoindre « " + other + " »" : "Rejoindre ce compte"} onPress={join} busy={busy} />
          <Button kind="dark" label="Utiliser une autre adresse" onPress={again} disabled={busy} />
        </Card>
      </Screen>
    );

  if (gone)
    return (
      <Screen back onBack={again} sheet title="Compte introuvable">
        <Card style={{ gap: 14 }}>
          <T size={16} color={C.ink2} style={{ lineHeight: 23 }}>
            Aucun compte Dehors n&apos;est relié à <T w="bold" size={16}>{gone}</T>. Ta progression, elle, est toujours sur ce téléphone.
          </T>
          {problem}
          <Button label={busy ? "Un instant…" : "Créer un nouveau compte"} onPress={recreate} busy={busy} />
          <Button kind="dark" label="Essayer une autre adresse" onPress={again} disabled={busy} />
        </Card>
      </Screen>
    );

  const title = back ? "On ne retrouve plus ton compte" : why === "rank" ? "Te voilà " + R.cur[1] + " !" : why === "first" ? "Déjà " + tot.got + " hauts faits !"
    : tot.pts ? tot.pts.toLocaleString("fr-FR") + " points à mettre à l'abri" : "Retrouve ta progression partout";
  return (
    <Screen back onBack={sign.step === "code" ? sign.changeMail : undefined} sheet title={back ? "Te reconnecter" : "Enregistre ta progression"}
      automaticallyAdjustKeyboardInsets>
      {sign.step === "mail" ? (
        <Card style={{ gap: 8 }}>
          <T w="bold" size={19} style={{ lineHeight: 25 }} accessibilityRole="header">{title}</T>
          <T size={16} color={C.ink2} style={{ lineHeight: 23 }}>
            {back ? (account.email ? "Vérifie ton adresse et reçois un code" : "Entre l'adresse de ton compte") + " : il revient aussitôt, et ta progression de ce téléphone s'y ajoute."
              : "Ajoute ton e-mail : tu retrouves tout, même si tu changes de téléphone. Et le haut fait Coffre-fort est pour toi."}
          </T>
        </Card>
      ) : null}
      <Card>
        <SignIn s={sign} />
      </Card>
      {why && sign.step === "mail" ? (
        <Press onPress={() => router.back()} accessibilityRole="button" style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}>
          <T w="semibold" size={16} color={C.ink2}>Plus tard</T>
        </Press>
      ) : null}
    </Screen>
  );
}
