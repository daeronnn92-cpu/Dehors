// Le moment « Rêve réalisé » : quand tu coches un rêve écrit avec tes mots, l'écran fait la fête (party.tsx). Ton rêve
// s'affiche en grand avec depuis quand il attendait (dreamSince), le combien-tième c'est, et ce qu'il manque pour le
// prochain haut fait de la liste (dreamGoal, dans @dehors/core).
import { dreamGoal, dreamSince, ordinal } from "@dehors/core";
import { View } from "react-native";
import { useGame } from "@/lib/game";
import { shareText, SITE } from "@/lib/share";
import { C } from "@/lib/theme";
import { Party } from "./party";
import { Button, Icon, T } from "./ui";

/** t : le rêve qui vient d'être coché (null : rien à fêter). */
export function DreamParty({ t, onClose }: { t: string | null; onClose: () => void }) {
  const { S, F, byId } = useGame();
  const x = t ? S.list.find((i) => !i.id && i.t === t) : undefined;
  if (!t || !x) return null;
  // Le combien-tième (comme le haut fait « Coché ! » le compte), et depuis quand il attendait
  const n = F.listDone;
  const since = typeof x.done === "number" && x.done > 1 ? dreamSince(x.at, x.done) : null;
  const goal = dreamGoal(n, byId, S.unlocked);
  const share = () => shareText("J'ai réalisé un rêve de ma liste : « " + x.t + " » ✅ Et toi, c'est quoi le tien ? Note tes rêves et coche-les un à un avec Dehors : " + SITE);
  return (
    <Party key={t} icon="star" color={C.lemon} spoken={"Rêve réalisé : " + t}
      footer={<><Button big label="Continuer" onPress={onClose} /><Button kind="dark" icon="share" label="Partager" onPress={share} /></>}>
      <T w="black" size={36} color={C.tint} style={{ letterSpacing: -0.6, textAlign: "center" }} accessibilityRole="header">Rêve réalisé !</T>
      <T w="bold" size={24} style={{ textAlign: "center", lineHeight: 30 }}>« {x.t} »</T>
      {since ? <T size={16} color={C.ink2} style={{ textAlign: "center", lineHeight: 22 }}>{since}</T> : null}
      {n > 0 ? (
        <View style={{ marginTop: 6, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: C.s2, borderRadius: 18, paddingVertical: 9, paddingHorizontal: 14 }}>
          <Icon name="star" size={16} color={C.tint} />
          <T w="semibold" size={14} style={{ flexShrink: 1 }}>C&apos;est ton {ordinal(n)} rêve réalisé</T>
        </View>
      ) : null}
      {goal ? <T size={13} color={C.muted} style={{ textAlign: "center" }}>Plus que {goal.left} pour le haut fait « {goal.title} »</T> : null}
    </Party>
  );
}
