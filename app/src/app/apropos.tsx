// À propos : la version, comment nous écrire, et à qui Dehors doit ses textes, ses photos et ses calculs. Une seule page.
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { View } from "react-native";
import { Screen } from "@/components/screen";
import { Card, Glyph, Icon, Press, SectionHead, SetIcon, T } from "@/components/ui";
import { CONTACT, writeUs } from "@/lib/contact";
import { useGame } from "@/lib/game";
import { C } from "@/lib/theme";
import { VERSION } from "@/lib/version";

const open = (url: string) => { WebBrowser.openBrowserAsync(url).catch(() => {}); };

/** Ce dont Dehors se sert, à quoi, et sous quelle licence. */
const THANKS = [
  { icon: "book", name: "Wikipédia", text: "Les textes sur les lieux", url: "https://fr.wikipedia.org" },
  { icon: "camera", name: "Wikimedia Commons", text: "Les photos des lieux", url: "https://commons.wikimedia.org" },
  { icon: "pin", name: "Wikidata", text: "La liste des lieux", url: "https://www.wikidata.org" },
  { icon: "sun", name: "SunCalc", text: "Les heures du soleil et de la lune", url: "https://github.com/mourner/suncalc" },
  { icon: "edit", name: "Onest", text: "Le dessin des lettres", url: "https://github.com/googlefonts/onest" },
];

/** Un nom et, dessous, une ligne plus petite. Une adresse e-mail se lit d'un coup : avec de très grandes lettres, elle rapetisse
 *  pour rester en un seul morceau. */
function Line({ icon, name, text, onPress, link, last }: { icon: string; name: string; text: string; onPress: () => void; link?: boolean; last?: boolean }) {
  return (
    <Press onPress={onPress} accessibilityRole={link ? "link" : "button"} accessibilityLabel={name + ", " + text}
      style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 11, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }}>
      <SetIcon name={icon} />
      <View style={{ flex: 1 }}>
        <T w="semibold" size={16}>{name}</T>
        <T size={13} color={C.muted} numberOfLines={text.includes(" ") ? undefined : 1} adjustsFontSizeToFit={!text.includes(" ")} minimumFontScale={0.4}>{text}</T>
      </View>
      <Icon name="chevron" size={18} color={C.faint} />
    </Press>
  );
}

export default function APropos() {
  const { S } = useGame();
  return (
    <Screen back title="À propos">
      <View accessible accessibilityLabel={"Dehors, le jeu qui te fait sortir. Version " + VERSION} style={{ alignItems: "center", gap: 4, paddingVertical: 12 }}>
        <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: C.lemon, alignItems: "center", justifyContent: "center", marginBottom: 10 }}>
          <Glyph name="star" size={46} bg={C.lemon} />
        </View>
        <T w="black" size={28} style={{ letterSpacing: -0.5 }}>Dehors</T>
        <T size={16} color={C.muted} style={{ textAlign: "center" }}>Le jeu qui te fait sortir</T>
        <T size={14} color={C.faint} style={{ textAlign: "center" }}>Version {VERSION}</T>
      </View>

      {CONTACT ? (
        <Card pad={4} style={{ paddingHorizontal: 16 }}>
          <Line icon="mail" name="Nous écrire" text={CONTACT} onPress={() => writeUs(S.pseudo)} last />
        </Card>
      ) : null}

      <SectionHead title="Merci à" />
      <Card pad={4} style={{ paddingHorizontal: 16 }}>
        {THANKS.map((x) => <Line key={x.name} icon={x.icon} name={x.name} text={x.text} onPress={() => open(x.url)} link />)}
        <Line icon="heart" name="Logiciels libres" text="Offerts par leurs auteurs" onPress={() => router.push("/licences")} last />
      </Card>
      <Press onPress={() => open("https://creativecommons.org/licenses/by-sa/4.0/deed.fr")} accessibilityRole="link" haptic={false} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 4 }}>
        <T size={13} color={C.muted} style={{ lineHeight: 18 }}>Les textes de Wikipédia sont sous licence <T size={13} color={C.muted} style={{ textDecorationLine: "underline" }}>Creative Commons BY-SA 4.0</T>.</T>
      </Press>
    </Screen>
  );
}
