// Pourquoi Dehors demande ta position, juste avant la fenêtre de l'iPhone. Les règles d'Apple : un seul bouton, « Continuer »,
// qui mène droit à cette fenêtre ; ni croix, ni « plus tard », ni rien qui pousse à accepter. On refuse, si l'on veut, chez Apple.
import { View } from "react-native";
import { useWhy, type WhyKind } from "@/lib/why";
import { C } from "@/lib/theme";
import { Bottom } from "./bottom";
import { Button, Glyph, Icon, T, useLarge } from "./ui";

const WHY: Record<WhyKind, { icon: string; title: string; lead?: string; rows: [icon: string, text: string, sub: string][] }> = {
  here: {
    icon: "pin", title: "Ta position, ta preuve",
    rows: [
      ["trophy", "Tu débloques les lieux où tu passes", "Seulement quand Dehors est ouverte"],
      ["compass", "On te propose du facile tout près", "À quelques minutes à pied"],
      ["lock", "Ta position exacte reste sur ton téléphone", "En ligne, elle est arrondie à 1 km environ"],
    ],
  },
  always: {
    icon: "pin", title: "Tu arrives, c'est débloqué", lead: "Pour ça, Dehors a besoin de ta position même quand elle est fermée.",
    rows: [
      ["bell", "Une notification te le dit", "Seulement quand tu gagnes quelque chose"],
      ["bolt", "Ta batterie est ménagée", "Le GPS ne reste pas allumé"],
      ["lock", "Ta position exacte reste sur ton téléphone", "Et tu coupes tout quand tu veux, dans ton profil"],
    ],
  },
};

function Row({ icon, text, sub }: { icon: string; text: string; sub: string }) {
  const large = useLarge();
  return (
    <View accessible accessibilityLabel={text + ". " + sub} style={large ? { gap: 8 } : { flexDirection: "row", alignItems: "center", gap: 14 }}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.s2, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={22} color={C.tint} />
      </View>
      <View style={{ flex: large ? undefined : 1, gap: 1 }}>
        <T w="semibold" size={16} style={{ lineHeight: 21 }}>{text}</T>
        <T size={15} color={C.muted} style={{ lineHeight: 20 }}>{sub}</T>
      </View>
    </View>
  );
}

export function WhySheet() {
  const why = useWhy();
  if (!why) return null;
  const { icon, title, lead, rows } = WHY[why.kind];
  return (
    <Bottom key={why.kind} footer={<Button big label="Continuer" onPress={why.next} />}>
      <View style={{ alignItems: "center", gap: 12 }}>
        <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: C.accent, alignItems: "center", justifyContent: "center" }}>
          <Glyph name={icon} size={44} bg={C.accent} />
        </View>
        <T w="black" size={26} style={{ textAlign: "center", letterSpacing: -0.4 }} accessibilityRole="header">{title}</T>
        {lead ? <T size={16} color={C.ink2} style={{ textAlign: "center", lineHeight: 23 }}>{lead}</T> : null}
      </View>
      <View style={{ gap: 18, paddingVertical: 8 }}>
        {rows.map(([i, t, s]) => <Row key={i} icon={i} text={t} sub={s} />)}
      </View>
    </Bottom>
  );
}
