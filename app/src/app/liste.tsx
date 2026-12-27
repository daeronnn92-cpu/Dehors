// Ma liste de rêves : ce que tu rêves de faire (écrit avec tes mots), les hauts faits et lieux gardés pour plus tard,
// et les packs d'idées. On avance une ligne après l'autre, même vers ce qui semble inaccessible. Ouverte depuis
// l'onglet Hauts faits. Glisser une ligne vers la gauche la supprime. Cocher un rêve écrit avec tes mots lance le
// moment « Rêve réalisé » (components/dream.tsx).
import { CAT_COL, LIST_PACKS, dreamsTitle, listStats, type ListItem } from "@dehors/core";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Share, TextInput, View } from "react-native";
import { DreamParty } from "@/components/dream";
import { AchRow } from "@/components/rows";
import { Screen } from "@/components/screen";
import { SwipeToDelete, useSwiped } from "@/components/swipe";
import { Bar, Button, Card, Glyph, Icon, Press, RoundButton, SectionHead, T } from "@/components/ui";
import { inputStyle } from "@/components/welcome";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useGame, type GoneItem } from "@/lib/game";
import { C } from "@/lib/theme";

// Couleur de l'icône de chaque pack, comme dans la PWA (pa.ic est un nom d'icône, pas un emoji)
const PACK_CAT: Record<string, string> = { star: "defis", globe: "voyage", flag: "voyage", bowl: "food", moon: "secrets" };

/** Un rêve écrit avec tes mots : un toucher le coche (pas le toucher qui termine un glissement). */
function IdeaRow({ x, last, onToggle, onDelete }: { x: ListItem; last: boolean; onToggle: () => void; onDelete: () => void }) {
  const swiped = useSwiped();
  return (
    <Press onPress={() => { if (!swiped()) onToggle(); }} accessibilityRole="checkbox" accessibilityState={{ checked: !!x.done }}
      accessibilityActions={[{ name: "delete", label: "Supprimer" }]} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === "delete") onDelete(); }}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }}>
      <View style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: x.done ? C.accent : C.s3, backgroundColor: x.done ? C.lemon : "transparent", alignItems: "center", justifyContent: "center" }}>
        {x.done ? <Icon name="check" color={C.on} stroke={3} size={20} /> : null}
      </View>
      <T w="semibold" size={16} style={{ flex: 1, textDecorationLine: x.done ? "line-through" : "none" }} color={x.done ? C.muted : C.ink}>{x.t}</T>
    </Press>
  );
}

export default function Liste() {
  const { S, byId, addIdea, toggleIdea, removeIdea, removeFromList, putBack, setListName, addPack, say } = useGame();
  const [idea, setIdea] = useState("");
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState(S.listName || "");
  // Le rêve qu'on vient de cocher : l'écran fait la fête
  const [party, setParty] = useState<string | null>(null);
  const st = listStats(S, byId);
  const items = (S.list || []).filter((x) => (x.id ? byId[x.id] : x.t));
  const todo = items.filter((x) => (x.id ? !S.unlocked[x.id] : !x.done));
  const done = items.filter((x) => (x.id ? S.unlocked[x.id] : x.done));

  const add = () => { if (addIdea(idea)) setIdea(""); else if (idea.trim()) say("Ce rêve est déjà dans ta liste.", true); };
  const share = () => {
    const lines = items.map((x) => ((x.id ? S.unlocked[x.id] : x.done) ? "✅ " : "⬜ ") + (x.id ? byId[x.id].title : x.t));
    Share.share({ message: dreamsTitle(S) + "\n\n" + lines.join("\n") + "\n\nAvec Dehors" }).catch(() => {});
  };
  // Une ligne supprimée peut revenir pendant quelques secondes
  const insets = useSafeAreaInsets();
  const [gone, setGone] = useState<GoneItem | null>(null);
  useEffect(() => {
    if (!gone) return;
    const t = setTimeout(() => setGone(null), 8000);
    return () => clearTimeout(t);
  }, [gone]);
  const del = (x: ListItem) => {
    setGone({ x, i: S.list.indexOf(x), spot: x.id?.startsWith("spot:") ? S.spots?.[x.id.slice(5)] : undefined });
    if (x.id) removeFromList(x.id); else removeIdea(x.t!);
    AccessibilityInfo.announceForAccessibility("Supprimé. Le bouton Annuler est en bas de l'écran.");
  };

  // Chaque ligne glisse vers la gauche pour faire apparaître « Supprimer »
  const row = (x: ListItem, i: number, arr: ListItem[]) => (
    <SwipeToDelete key={x.id || "t" + x.t} onDelete={() => del(x)}>
      <View style={{ paddingHorizontal: 14 }}>
        {x.id ? <AchRow a={byId[x.id]} last={i === arr.length - 1} onDelete={() => del(x)} />
          : <IdeaRow x={x} last={i === arr.length - 1} onToggle={() => { const was = !!x.done; toggleIdea(x.t!); if (!was) setParty(x.t!); }} onDelete={() => del(x)} />}
      </View>
    </SwipeToDelete>
  );

  return (
    <View style={{ flex: 1 }}>
      <Screen back title={dreamsTitle(S)} right={items.length ? <RoundButton icon="share" label="Partager ma liste" onPress={share} /> : undefined}>
        <T size={16} color={C.ink2} style={{ lineHeight: 23 }}>
          Note ce dont tu rêves, même si ça te semble loin, puis avance une ligne après l&apos;autre. Les hauts faits se cochent tout seuls le jour où tu les gagnes ; tes idées à toi, tu les coches d&apos;un toucher.
        </T>
        {naming ? (
          <View style={{ flexDirection: "row", gap: 10 }}>
            <TextInput value={name} onChangeText={setName} maxLength={60} autoFocus placeholder="100 choses à faire avant mes 30 ans" placeholderTextColor={C.faint}
              onSubmitEditing={() => { setListName(name); setNaming(false); }} style={[inputStyle, { flex: 1 }]} accessibilityLabel="Nom de ta liste" />
            <Button label="OK" onPress={() => { setListName(name); setNaming(false); }} />
          </View>
        ) : (
          <Press onPress={() => setNaming(true)} hitSlop={14} accessibilityRole="button"><T w="semibold" size={14} color={C.tint}>Renommer ma liste</T></Press>
        )}

        {st.total ? (
          <Card style={{ gap: 10 }}>
            <T w="semibold" size={15}>{st.done} sur {st.total} déjà faits</T>
            <Bar pct={(st.done / st.total) * 100} />
          </Card>
        ) : null}

        <View style={{ flexDirection: "row", gap: 10 }}>
          <TextInput value={idea} onChangeText={setIdea} onSubmitEditing={add} maxLength={80} returnKeyType="done" placeholder="Un rêve : voir une aurore boréale…"
            placeholderTextColor={C.faint} style={[inputStyle, { flex: 1, fontSize: 15 }]} accessibilityLabel="Ajouter un rêve" />
          <Press onPress={add} accessibilityLabel="Ajouter" style={{ width: 54, height: 54, borderRadius: 16, backgroundColor: C.accent, alignItems: "center", justifyContent: "center" }}>
            <Icon name="plus" color={C.on} stroke={2.6} />
          </Press>
        </View>

        {todo.length ? <Card pad={0} style={{ overflow: "hidden" }}>{todo.map(row)}</Card> : null}
        {!items.length ? <T size={16} color={C.muted} style={{ lineHeight: 23 }}>Qu&apos;est-ce que tu rêves de faire ? Écris-le, même si ça te semble loin. Tu peux aussi garder un lieu depuis sa fiche, ou piocher dans un pack. Tu cocheras chaque ligne le jour où tu l&apos;auras fait.</T> : null}
        {done.length ? (<><SectionHead title="Déjà fait" /><Card pad={0} style={{ overflow: "hidden" }}>{done.map(row)}</Card></>) : null}

        <SectionHead title="Packs d'idées" />
        {LIST_PACKS.map((p) => {
          const n = p.ids.filter((id) => byId[id]).length, inL = p.ids.filter((id) => S.list.some((x) => x.id === id)).length;
          const pc = (CAT_COL[PACK_CAT[p.ic]] || CAT_COL.defis)[0];
          return (
            <Card key={p.k} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: pc, alignItems: "center", justifyContent: "center" }}>
                <Glyph name={p.ic} size={24} bg={pc} />
              </View>
              <View style={{ flex: 1 }}>
                <T w="bold" size={15}>{p.t}</T>
                <T size={13} color={C.muted} numberOfLines={2}>{p.d}</T>
              </View>
              {inL >= n ? <Icon name="check" color={C.tint} /> : (
                <Press onPress={() => { const k = addPack(p.k); say(k ? k + " idées ajoutées à ta liste." : "Ta liste est pleine.", !k); }} hitSlop={6} accessibilityLabel={"Ajouter le pack " + p.t}
                  style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: C.s2, justifyContent: "center" }}>
                  <T w="semibold" size={13}>Ajouter</T>
                </Press>
              )}
            </Card>
          );
        })}
        {items.length ? <T size={13} color={C.faint}>Fais glisser une ligne vers la gauche pour la supprimer.</T> : null}
      </Screen>
      {gone ? (
        <View style={{ position: "absolute", left: 16, right: 16, bottom: insets.bottom + 16, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: C.s2, borderRadius: 18, paddingLeft: 16, paddingRight: 6, borderWidth: 1, borderColor: C.line2 }}>
          <T w="medium" size={15} style={{ flex: 1 }} numberOfLines={1}>Supprimé : {gone.x.id ? byId[gone.x.id]?.title : gone.x.t}</T>
          <Press onPress={() => { putBack(gone); setGone(null); }} accessibilityRole="button" style={{ minHeight: 52, paddingHorizontal: 12, justifyContent: "center" }}>
            <T w="bold" size={15} color={C.tint}>Annuler</T>
          </Press>
        </View>
      ) : null}
      <DreamParty t={party} onClose={() => setParty(null)} />
    </View>
  );
}
