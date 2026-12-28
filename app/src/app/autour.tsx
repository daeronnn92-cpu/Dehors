// Autour de toi : ce qu'il y a de facile à faire tout près, du plus proche au plus loin. Dans un village, de quoi sortir quand
// même : le prochain coucher de soleil avec ses heures, un défi d'ici et le lieu le plus proche.
import type { Outing } from "@dehors/core";
import { router } from "expo-router";
import { Empty } from "@/components/empty";
import { AchRow } from "@/components/rows";
import { Screen } from "@/components/screen";
import { Button, Card } from "@/components/ui";
import { onFoot, skyWords, useAround } from "@/lib/around";
import { useGame } from "@/lib/game";
import { noPlace, useAccess } from "@/lib/where";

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
  const items = useAround(), access = useAccess();
  return (
    <Screen back title="Autour de toi">
      {items && items.length ? (
        <Card pad={6} style={{ paddingHorizontal: 14 }}>
          {items.map((x, i) => <Idea key={x.a.id} x={x} last={i === items.length - 1} />)}
        </Card>
      ) : noPlace(access) ? (
        <Empty icon="pin" text="Sans ta position, Dehors ne sait pas ce qu'il y a près de toi. Cherche plutôt ta ville." action="Chercher ma ville" actionIcon="search"
          onAction={() => router.dismissTo({ pathname: "/hauts-faits", params: { find: String(Date.now()) } })} />
      ) : items ? <Empty icon="check" text="Tu as tout fait par ici. Bravo ! Va voir un peu plus loin." />
        : <Empty icon="pin" text="Touche « Je suis là » sur l'accueil, et tout ce qu'il y a près de toi vient ici." action="Aller à l'accueil" onAction={() => router.dismissTo("/")} />}
      <Button kind="dark" label="Voir la carte" icon="map" onPress={() => router.dismissTo("/carte")} />
    </Screen>
  );
}
