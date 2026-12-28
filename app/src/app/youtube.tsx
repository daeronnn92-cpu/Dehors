// Ta chaîne YouTube : tu prouves qu'elle est à toi, en te connectant avec Google (un toucher) ou en mettant un code
// dans sa description. Ensuite, ses paliers d'abonnés se débloquent tout seuls et comptent au classement.
// Tout se vérifie sur le serveur (fonction youtube).
import { YT_SUBS, fmt } from "@dehors/core";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Alert, Platform, Share, TextInput, View } from "react-native";
import { Failed } from "@/components/empty";
import { AchRow } from "@/components/rows";
import { Screen, useReveal } from "@/components/screen";
import { SkelText } from "@/components/skeleton";
import { Button, Card, Icon, SectionHead, T } from "@/components/ui";
import { inputStyle } from "@/components/signin";
import { useGame, type YtAction, type YtPending } from "@/lib/game";
import { useLoad } from "@/lib/load";
import { C } from "@/lib/theme";
import { speak } from "@/lib/voice";

const ERRORS: Record<string, string> = {
  channel: "Colle le lien de ta chaîne (youtube.com/@…) ou ton @pseudo YouTube.",
  notfound: "Aucune chaîne trouvée. Vérifie le lien ou le @pseudo.",
  hidden: "Ta chaîne cache son nombre d'abonnés. Affiche-le dans les réglages de ta chaîne sur YouTube, puis réessaie.",
  already: "Cette chaîne est déjà reliée à ton compte.",
  wait: "Attends quelques secondes avant de réessayer.",
  nocode: "Le code n'est pas encore dans la description. YouTube peut mettre quelques minutes à la mettre à jour : réessaie un peu plus tard.",
  expired: "Ce code a expiré. Recommence pour en avoir un nouveau.",
  state: "Rien à vérifier pour l'instant. Recommence depuis le début.",
  quota: "Trop de vérifications aujourd'hui. Réessaie demain.",
  config: "La vérification YouTube n'est pas encore ouverte. Réessaie bientôt.",
  youtube: "YouTube ne répond pas. Réessaie dans un moment.",
  denied: "Google n'a pas donné l'accès à ta chaîne. Réessaie et accepte, ou relie-la avec un code.",
  nochannel: "Ce compte Google n'a pas de chaîne YouTube. Réessaie et choisis le compte de ta chaîne.",
  google: "Google ne répond pas. Réessaie dans un moment.",
  account: "Ton compte n'est pas encore prêt. Vérifie ta connexion et réessaie.",
  key: "Ton compte n'est pas encore prêt. Vérifie ta connexion et réessaie.",
  net: "Connexion impossible. Vérifie ton réseau et réessaie.",
};
const errText = (e?: string) => (e && ERRORS[e]) || "Un souci est survenu. Réessaie dans un moment.";
const googleErr = (e?: string) =>
  e === "expired" ? "Ça a pris trop de temps. Touche à nouveau « Relier avec Google »."
    : e === "config" ? "La connexion avec Google n'est pas encore ouverte. En attendant, relie ta chaîne avec un code."
      : errText(e);
const one = (v: unknown) => String((Array.isArray(v) ? v[0] : v) ?? "");
// La connexion avec Google revient dans l'app (dehors://, ou exp:// avec Expo Go) : pas sur le web
const GOOGLE = Platform.OS !== "web";

/** La réponse à un bouton, juste sous sa carte. L'écran défile s'il le faut, et VoiceOver la lit. */
function Said({ text, bad }: { text: string; bad: boolean }) {
  const reveal = useReveal(), box = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => { reveal(box.current); speak(text); }, [text, reveal]);
  return <View ref={box}><T size={16} color={bad ? C.err : C.tint} style={{ lineHeight: 23 }}>{text}</T></View>;
}

export default function YouTube() {
  const { youtube, ytAction, byId } = useGame();
  const [pending, setPending] = useState<YtPending | null>(null);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [news, setNews] = useState("");
  const [other, setOther] = useState(false);
  const [byCode, setByCode] = useState(!GOOGLE);

  // Une vérification commencée plus tôt : on retrouve son code. Sans réponse, on ne propose pas de tout recommencer
  const load = useLoad(async () => {
    const r = await ytAction("state");
    if (r.ok) setPending(r.pending || null);
    setLoading(false);
    return r.ok || (r.error !== "net" && r.error !== "account");
  });

  const run = async (action: YtAction, extra?: Record<string, string>) => {
    setBusy(true); setErr(""); setNews("");
    const r = await ytAction(action, extra);
    setBusy(false);
    if (!r.ok) setErr(errText(r.error));
    else if ("pending" in r) setPending(r.pending || null);
    return r;
  };
  const start = async () => {
    if (!input.trim() || busy) return;
    const r = await run("start", { channel: input.trim() });
    if (r.ok) { setInput(""); setOther(false); }
  };
  const check = async () => {
    const r = await run("check");
    if (r.ok && r.yt) setNews("C'est fait : ta chaîne est reliée. Tu peux retirer le code de ta description.");
  };
  const refresh = async () => {
    const r = await run("refresh");
    if (r.ok && r.yt) setNews("Abonnés relus : " + fmt(r.yt.subs) + ".");
  };
  const unlink = () => Alert.alert("Délier ta chaîne ?", "Ses paliers restent dans ta collection, mais ne comptent plus au classement.", [
    { text: "Annuler", style: "cancel" },
    { text: "Délier", style: "destructive", onPress: () => { run("unlink").then((r) => r.ok && setNews("Ta chaîne n'est plus reliée.")); } },
  ]);

  // Avec Google : le serveur donne l'adresse de Google, Google revient vers le serveur, qui revient dans l'app avec un
  // jeton à usage unique. On le renvoie avec la clé du joueur, et la chaîne est reliée.
  const viaGoogle = async () => {
    if (busy) return;
    setBusy(true); setErr(""); setNews("");
    try {
      const back = Linking.createURL("youtube");
      const r = await ytAction("google", { back });
      if (!r.ok || !r.url) {
        setErr(googleErr(r.ok ? "server" : r.error));
        if (r.error === "config") setByCode(true);
        return;
      }
      const res = await WebBrowser.openAuthSessionAsync(r.url, back);
      if (res.type !== "success") { setErr("Connexion annulée. Si Google bloque l'accès, relie ta chaîne avec un code."); return; }
      const q = Linking.parse(res.url).queryParams || {};
      if (q.yt_error) { setErr(googleErr(one(q.yt_error))); return; }
      const f = await ytAction("google_finish", { token: one(q.yt) });
      if (!f.ok) { setErr(googleErr(f.error)); return; }
      setPending(null); setOther(false);
      setNews("C'est fait : ta chaîne est reliée.");
    } catch {
      setErr(errText("net"));
    } finally {
      setBusy(false);
    }
  };

  const best = youtube ? youtube.best : 0;
  const tiers = Object.entries(YT_SUBS).sort((p, q) => p[1] - q[1])
    .map(([k, n]) => ({ a: byId["honneur:createurs:" + k], n })).filter((x) => !!x.a);
  const askChannel = !loading && !load.miss && !pending && (!youtube || other);
  const link = (url: string) => () => { WebBrowser.openBrowserAsync(url).catch(() => {}); };

  return (
    <Screen back title="Ta chaîne YouTube">
      {load.miss ? <Failed load={load} /> : loading ? <Card><SkelText /></Card> : null}

      {youtube ? (
        <Card style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Icon name="play" color={C.tint} size={28} />
            <View style={{ flex: 1 }}>
              <T w="bold" size={17} numberOfLines={1}>{youtube.title || "Ta chaîne"}</T>
              <T size={14} color={C.muted}>{fmt(youtube.subs)} abonnés{youtube.best > youtube.subs ? " · record : " + fmt(youtube.best) : ""}</T>
            </View>
          </View>
          <T size={14} color={C.ink2} style={{ lineHeight: 20 }}>Chaîne vérifiée : ses paliers d’abonnés comptent au classement. Ses abonnés sont relus une fois par jour.</T>
          <Button kind="dark" label={busy ? "Un instant…" : "Relire mes abonnés"} onPress={refresh} busy={busy} />
        </Card>
      ) : null}

      {!loading && pending ? (
        <Card style={{ gap: 12 }}>
          <T w="bold" size={17}>Dernière étape</T>
          <T size={14} color={C.ink2} style={{ lineHeight: 20 }}>Pour prouver que « {pending.title} » est à toi, mets ce code dans la description de ta chaîne :</T>
          <View style={{ backgroundColor: C.s2, borderRadius: 16, paddingVertical: 18, alignItems: "center" }}>
            <T w="bold" size={24} selectable style={{ letterSpacing: 1.5 }}>{pending.code}</T>
          </View>
          <Button kind="dark" label="Copier ou envoyer le code" icon="share" onPress={() => Share.share({ message: pending.code }).catch(() => {})} />
          <T size={14} color={C.ink2} style={{ lineHeight: 20 }}>Sur ton téléphone : ouvre ta chaîne dans l’app YouTube, touche le crayon, colle le code dans la description et enregistre. Sur ordinateur : YouTube Studio, puis Personnalisation.</T>
          <Button label={busy ? "Vérification…" : "Vérifier"} icon="check" onPress={check} busy={busy} />
          <T size={13} color={C.muted}>Le code reste valable 24 h. Une fois la chaîne reliée, tu pourras le retirer.</T>
        </Card>
      ) : null}

      {askChannel ? (
        <Card style={{ gap: 12 }}>
          <T w="bold" size={17}>{youtube ? "Relier une autre chaîne" : "Relie ta chaîne"}</T>
          <T size={14} color={C.ink2} style={{ lineHeight: 20 }}>Tes paliers d’abonnés se débloquent tout seuls et comptent au classement.</T>
          {!byCode ? (
            <>
              <Button label={busy ? "Un instant…" : "Relier avec Google"} icon="play" onPress={viaGoogle} busy={busy} />
              <T size={13} color={C.muted} style={{ lineHeight: 18 }}>Connecte-toi avec le compte Google de ta chaîne. Dehors lit son nom et son nombre d’abonnés, une seule fois, puis rend l’accès.</T>
              <Button kind="dark" label="Avec un code dans ma description" onPress={() => { setByCode(true); setErr(""); }} disabled={busy} />
            </>
          ) : (
            <>
              <T size={14} color={C.ink2} style={{ lineHeight: 20 }}>Colle le lien de ta chaîne ou ton @pseudo. Tu recevras un code à mettre dans sa description.</T>
              <TextInput value={input} onChangeText={(t) => { setInput(t); setErr(""); }} autoCapitalize="none" autoCorrect={false} maxLength={200}
                placeholder="youtube.com/@tachaine" placeholderTextColor={C.faint} style={inputStyle} accessibilityLabel="Lien ou @pseudo de ta chaîne"
                returnKeyType="go" onSubmitEditing={start} />
              <Button label={busy ? "Un instant…" : "Continuer"} onPress={start} busy={busy} disabled={!input.trim()} />
              {GOOGLE ? <Button kind="dark" label="Plutôt avec Google" onPress={() => { setByCode(false); setErr(""); }} disabled={busy} /> : null}
            </>
          )}
        </Card>
      ) : null}

      {err || news ? <Said text={err || news} bad={!!err} /> : null}

      {tiers.length ? (
        <View>
          <SectionHead title="Les paliers" />
          {tiers.map(({ a, n }, i) => (
            <AchRow key={a.id} a={a} last={i === tiers.length - 1} sub={best >= n ? "Atteint par ta chaîne" : fmt(n) + " abonnés"} />
          ))}
        </View>
      ) : null}

      {!loading && (youtube || pending) ? (
        <View style={{ gap: 10 }}>
          {pending ? <Button kind="dark" label="Changer de chaîne" onPress={() => { setPending(null); setOther(true); setErr(""); }} /> : null}
          {youtube && !pending && !other ? <Button kind="dark" label="Relier une autre chaîne" onPress={() => setOther(true)} /> : null}
          {youtube ? <Button kind="dark" label="Délier ma chaîne" onPress={unlink} disabled={busy} /> : null}
        </View>
      ) : null}

      <T size={13} color={C.faint} style={{ lineHeight: 17 }}>
        Dehors lit seulement le nom et le nombre d’abonnés publics de ta chaîne (et sa description, pour le code). Rien n’est publié sur YouTube. En reliant ta chaîne, tu acceptes les{" "}
        <T size={13} color={C.muted} style={{ textDecorationLine: "underline" }} accessibilityRole="link" onPress={link("https://www.youtube.com/t/terms")}>conditions d’utilisation de YouTube</T>
        . Voir aussi les{" "}
        <T size={13} color={C.muted} style={{ textDecorationLine: "underline" }} accessibilityRole="link" onPress={link("https://policies.google.com/privacy")}>règles de confidentialité de Google</T>
        .
      </T>
    </Screen>
  );
}
