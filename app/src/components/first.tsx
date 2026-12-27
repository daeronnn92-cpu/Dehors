// La première minute d'un nouveau joueur. FirstStep : son accueil, tant qu'il n'a rien vécu, avec une seule chose à faire,
// « Je suis là », qui débloque toujours quelque chose, où qu'il soit. FirstParty : la fête quand ses tout premiers hauts
// faits arrivent, tous ensemble au lieu d'une annonce chacun. La règle est dans @dehors/core (isNew, firstWins).
import { colOf, iconKey, type Achievement } from "@dehors/core";
import { router } from "expo-router";
import { useEffect, type ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";
import { useGame } from "@/lib/game";
import { holdOffer } from "@/lib/offer";
import { C } from "@/lib/theme";
import { Party } from "./party";
import { AchRow } from "./rows";
import { Button, Card, Glyph, Icon, Medal, Press, SectionHead, T, useLarge } from "./ui";

const plural = (n: number, one: string, many: string) => n + " " + (n > 1 ? many : one);

/** here : le bouton « Je suis là » et sa réponse ; daily : le défi du jour, pour qui préfère commencer autrement. */
export function FirstStep({ here, daily }: { here: ReactNode; daily: Achievement | null }) {
  const { S } = useGame();
  const n = S.list.length;
  return (
    <>
      <Card pad={20} style={{ gap: 20 }}>
        <View style={{ alignItems: "center", gap: 12 }}>
          <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: C.accent, alignItems: "center", justifyContent: "center" }}>
            <Glyph name="pin" size={44} bg={C.accent} />
          </View>
          <T w="black" size={26} style={{ textAlign: "center", letterSpacing: -0.4 }} accessibilityRole="header">{Object.keys(S.unlocked).length ? "Ton prochain haut fait" : "Ton premier haut fait"}</T>
          <T size={16} color={C.ink2} style={{ textAlign: "center", lineHeight: 23 }}>Pas besoin d&apos;aller loin : l&apos;endroit où tu es en débloque déjà un.</T>
        </View>
        {here}
      </Card>
      <SectionHead title="Ensuite" />
      <Card pad={6} style={{ paddingHorizontal: 14 }}>
        <Press onPress={() => router.push("/liste")} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: daily ? 1 : 0, borderBottomColor: C.line }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.lemon, alignItems: "center", justifyContent: "center" }}>
            <Glyph name="star" size={23} bg={C.lemon} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <T w="semibold" size={16}>Ta liste de rêves</T>
            <T size={13} color={C.muted}>{n ? plural(n, "rêve à réaliser", "rêves à réaliser") + ", dans l'onglet Hauts faits" : "Note tout ce que tu as envie de vivre"}</T>
          </View>
          <Icon name="chevron" size={16} color={C.faint} />
        </Press>
        {daily ? <AchRow a={daily} sub={"Défi du jour : " + daily.desc.charAt(0).toLowerCase() + daily.desc.slice(1)} last /> : null}
      </Card>
    </>
  );
}


function Won({ a, last }: { a: Achievement; last: boolean }) {
  const large = useLarge();
  const pts = <T w="bold" size={15} color={C.tint}>+{a.pts} pts</T>;
  return (
    <View accessible accessibilityLabel={a.title + ", " + a.pts + " points"} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }}>
      {/* Un secret gagné n'en est plus un : son icône, pas le cadenas */}
      <Medal a={{ ...a, hidden: false }} size={40} />
      <View style={{ flex: 1, gap: 1 }}>
        <T w="semibold" size={16} numberOfLines={large ? undefined : 2}>{a.title}</T>
        <T size={13} color={C.muted} numberOfLines={large ? undefined : 2}>{a.desc}</T>
        {large ? pts : null}
      </View>
      {large ? null : pts}
    </View>
  );
}

export function FirstParty() {
  const { first, endFirst } = useGame();
  return first.length ? <Wins won={first} onClose={endFirst} /> : null;
}

function Wins({ won, onClose }: { won: Achievement[]; onClose: () => void }) {
  const { S } = useGame();
  useEffect(() => holdOffer(), []); // rien par-dessus la fête
  // Ce qui tient sans devoir faire défiler ; le reste : « et 2 autres »
  const shown = won.slice(0, useWindowDimensions().height < 750 ? 2 : 4), more = won.length - shown.length;
  const main = won[0], many = won.length > 1, pts = won.reduce((n, a) => n + a.pts, 0);
  // Déjà un e-mail relié ou dix rêves notés : ce n'est plus tout à fait le premier. « Haut fait » ne se coupe pas en fin de ligne
  const title = Object.keys(S.unlocked).length > won.length ? "Ça commence bien !" : many ? "Tes premiers hauts\u00a0faits !" : "Ton premier haut\u00a0fait !";
  const wild = main.id === "offmap";
  return (
    <Party icon={iconKey(main)} color={colOf(main)[0]} spoken={title + " " + won.map((a) => a.title).join(", ") + ". " + pts + " points."}
      footer={<Button big label="Continuer" onPress={onClose} />}>
      <T w="black" size={32} style={{ letterSpacing: -0.6, lineHeight: 37, textAlign: "center" }} accessibilityRole="header">{title}</T>
      <T size={16} color={C.ink2} style={{ textAlign: "center", lineHeight: 23 }}>
        {wild ? "Aucune ville connue à la ronde : c'est plus rare, alors ça rapporte plus." : "Un haut fait, c'est une chose vécue en vrai. Personne ne peut te l'enlever."}
      </T>
      <Card pad={6} style={{ alignSelf: "stretch", paddingHorizontal: 14, marginTop: 4 }}>
        {shown.map((a, i) => <Won key={a.id} a={a} last={i === shown.length - 1} />)}
      </Card>
      {more > 0 ? <T size={14} color={C.muted} style={{ textAlign: "center" }}>Et {plural(more, "autre", "autres")}, sur ton accueil.</T> : null}
    </Party>
  );
}
