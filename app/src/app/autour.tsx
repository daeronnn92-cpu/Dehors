// Autour de toi : ce qu'il y a de facile à faire tout près, du plus proche au plus loin. Dans un village, de quoi sortir quand
// même : le prochain coucher de soleil avec ses heures, un défi d'ici et le lieu le plus proche.
import type { Outing } from "@dehors/core";
import { router } from "expo-router";
import { AchRow } from "@/components/rows";
import { Screen } from "@/components/screen";
import { Button, Card, T } from "@/components/ui";
import { onFoot, skyWords, useAround } from "@/lib/around";
import { useGame } from "@/lib/game";
import { C } from "@/lib/theme";

/** Un lieu et le temps pour y aller ; un moment du ciel et ses heures (« Je suis là » le prouvera) ; ou un défi sur l'honneur. */
function Idea({ x, last }: { x: Outing; last: boolean }) {
  const { ctx, honor } = useGame();
  if (x.d != null) return <AchRow a={x.a} where={onFoot(x.d)} last={last} />;
  if (!x.at) return <AchRow a={x.a} last={last} onLongPress={() => honor(x.a.id)} />;
  const s = skyWords(x, ctx.now);
  return <AchRow a={x.a} last={last} where={s.when} sub={s.now ? "Regarde " + s.what + ", puis appuie sur « Je suis là » avant " + s.to + "."
    : "Pendant " + s.what + ", de " + s.from + " à " + s.to + " : appuie sur « Je suis là »."} />;
}

export default function Autour() {
  const items = useAround();
  return (
    <Screen back title="Autour de toi">
      {items && items.length ? (
        <Card pad={6} style={{ paddingHorizontal: 14 }}>
          {items.map((x, i) => <Idea key={x.a.id} x={x} last={i === items.length - 1} />)}
        </Card>
      ) : (
        <Card><T size={16} color={C.ink2} style={{ lineHeight: 23 }}>Appuie sur « Je suis là », sur l&apos;accueil : on te montre ce qu&apos;il y a à faire tout près.</T></Card>
      )}
      <Button kind="dark" label="Voir la carte" icon="map" onPress={() => router.dismissTo("/carte")} />
    </Screen>
  );
}
