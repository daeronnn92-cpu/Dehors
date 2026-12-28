// Les signalements des joueurs, pour les administrateurs : les lieux à regarder, les dangereux d'abord, sans savoir qui les
// signale. Le serveur ne répond rien aux autres comptes. Toucher un lieu ouvre sa fiche ; « C'est réglé » le retire.
import { countWhys, fmt, spotAch, spotFrom, whyOf, wonWhen, type Achievement, type ReportedPlace } from "@dehors/core";
import { AccessibilityInfo, View } from "react-native";
import { Empty, Failed, Partly } from "@/components/empty";
import { openFiche } from "@/components/rows";
import { Screen } from "@/components/screen";
import { SkelRows } from "@/components/skeleton";
import { Undo, useGone } from "@/components/undo";
import { Button, Card, Icon, Medal, Press, T } from "@/components/ui";
import { useGame } from "@/lib/game";
import { useLoad } from "@/lib/load";
import { loadToSee, settlePlace, useToSee } from "@/lib/report";
import { C } from "@/lib/theme";

function Place({ p, a, onOpen, onDone }: { p: ReportedPlace; a?: Achievement; onOpen: () => void; onDone: () => void }) {
  const { ctx } = useGame();
  const n = p.items.length, last = Math.max(...p.items.map((x) => Date.parse(x.at))), notes = p.items.filter((x) => x.note);
  return (
    <Card style={{ gap: 12 }}>
      <Press onPress={a ? onOpen : undefined} disabled={!a} accessibilityRole="button" accessibilityHint="Ouvre sa fiche" style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {a ? <Medal a={a} size={44} /> : null}
        <View style={{ flex: 1, gap: 1 }}>
          <T w="bold" size={17} side={158}>{a ? a.title : p.target}</T>
          <T size={13} color={C.muted} side={158}>{(n > 1 ? fmt(n) + " joueurs · " : "") + wonWhen(last, Math.max(last, ctx.now))}</T>
        </View>
        {a ? <Icon name="chevron" size={18} color={C.faint} /> : null}
      </Press>
      {countWhys(p.items).map(({ why, n: k }) => (
        <View key={why.k} style={{ gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Icon name={why.icon} size={18} color={why.k === "danger" ? C.err : C.tint} />
            <T w="semibold" size={15} style={{ flex: 1 }} color={why.k === "danger" ? C.err : C.ink}>{why.label + (k > 1 ? " (" + k + " fois)" : "")}</T>
          </View>
          {notes.filter((x) => whyOf(x.why).k === why.k).slice(0, 5).map((x, i) => (
            <T key={i} size={15} color={C.ink2} style={{ lineHeight: 21, paddingLeft: 28 }}>« {x.note} »</T>
          ))}
        </View>
      ))}
      <Button kind="dark" label="C'est réglé" icon="check" onPress={onDone} />
    </Card>
  );
}

export default function Signalements() {
  const { account, byId, showSpots, say } = useGame();
  const list = useToSee(), key = account.admin ? account.key : null;
  const load = useLoad(async () => !key || loadToSee(key), key || "");
  const [gone, setGone] = useGone<ReportedPlace>();

  const spot = (p: ReportedPlace) => spotFrom(p.spot);
  const ach = (p: ReportedPlace) => { const s = spot(p); return byId[p.target] || (s ? spotAch(s) : undefined); };
  const open = (p: ReportedPlace) => { const s = spot(p); if (s) showSpots([s]); openFiche(p.target); };
  const settle = async (p: ReportedPlace, done: boolean) => {
    setGone(done ? p : null);
    if (done) AccessibilityInfo.announceForAccessibility("Réglé. Le bouton Annuler est en bas de l'écran.");
    if (!(await settlePlace(key, p, done))) { setGone(null); say("Ça n'a pas marché. Vérifie ton réseau et réessaie.", true); }
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen back title="Signalements">
        {!key ? <T size={16} color={C.muted}>Cet écran est réservé à l&apos;équipe de Dehors.</T>
          : !list?.length && load.miss ? <Failed load={load} /> : !list ? <SkelRows n={4} />
            : list.length ? (
              <>
                {load.miss ? <Partly load={load} text="Pas de réponse : c'est la dernière liste vue." /> : null}
                {list.map((p) => <Place key={p.target} p={p} a={ach(p)} onOpen={() => open(p)} onDone={() => settle(p, true)} />)}
              </>
            )
              : <Empty icon="check" text="Rien à regarder pour l'instant." />}
      </Screen>
      {gone ? <Undo text={"Réglé : " + (ach(gone)?.title || gone.target)} onPress={() => settle(gone, false)} /> : null}
    </View>
  );
}
