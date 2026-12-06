// Ma liste de rêves : ce que tu rêves de faire (écrit avec tes mots), les hauts faits et lieux gardés pour plus tard,
// et les packs d'idées. On avance une ligne après l'autre, même vers ce qui semble inaccessible.
import { LIST_PACKS, dreamsTitle, listStats, type ListItem } from "@dehors/core";
import { useState } from "react";
import { Alert, Share, TextInput, View } from "react-native";
import { AchRow } from "@/components/rows";
import { Screen } from "@/components/screen";
import { Bar, Button, Card, Icon, Press, RoundButton, SectionHead, T } from "@/components/ui";
import { inputStyle } from "@/components/welcome";
import { useGame } from "@/lib/game";
import { C } from "@/lib/theme";

export default function Liste() {
  const { S, byId, addIdea, toggleIdea, removeIdea, removeFromList, setListName, addPack, say } = useGame();
  const [idea, setIdea] = useState("");
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState(S.listName || "");
  const st = listStats(S, byId);
  const items = (S.list || []).filter((x) => (x.id ? byId[x.id] : x.t));
  const todo = items.filter((x) => (x.id ? !S.unlocked[x.id] : !x.done));
  const done = items.filter((x) => (x.id ? S.unlocked[x.id] : x.done));

  const add = () => { if (addIdea(idea)) setIdea(""); else if (idea.trim()) say("Ce rêve est déjà dans ta liste.", true); };
  const share = () => {
    const lines = items.map((x) => ((x.id ? S.unlocked[x.id] : x.done) ? "✅ " : "⬜ ") + (x.id ? byId[x.id].title : x.t));
    Share.share({ message: dreamsTitle(S) + "\n\n" + lines.join("\n") + "\n\nAvec Dehors" }).catch(() => {});
  };
  const rm = (x: ListItem) => Alert.alert("Retirer de ta liste ?", x.id ? byId[x.id].title : x.t, [
    { text: "Annuler", style: "cancel" },
    { text: "Retirer", style: "destructive", onPress: () => (x.id ? removeFromList(x.id) : removeIdea(x.t!)) },
  ]);

  const row = (x: ListItem, i: number, arr: ListItem[]) =>
    x.id ? (
      <AchRow key={x.id} a={byId[x.id]} last={i === arr.length - 1} onLongPress={() => rm(x)} />
    ) : (
      <Press key={"t" + x.t} onPress={() => toggleIdea(x.t!)} onLongPress={() => rm(x)} accessibilityRole="checkbox" accessibilityState={{ checked: !!x.done }}
        style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: i === arr.length - 1 ? 0 : 1, borderBottomColor: C.line }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: x.done ? C.lemon : C.s3, backgroundColor: x.done ? C.lemon : "transparent", alignItems: "center", justifyContent: "center" }}>
          {x.done ? <Icon name="check" color={C.on} stroke={3} size={20} /> : null}
        </View>
        <T w="semibold" size={16} style={{ flex: 1, textDecorationLine: x.done ? "line-through" : "none" }} color={x.done ? C.muted : C.ink}>{x.t}</T>
      </Press>
    );

  return (
    <Screen back title={dreamsTitle(S)} right={items.length ? <RoundButton icon="share" label="Partager ma liste" onPress={share} /> : undefined}>
      {naming ? (
        <View style={{ flexDirection: "row", gap: 10 }}>
          <TextInput value={name} onChangeText={setName} maxLength={60} autoFocus placeholder="100 choses à faire avant mes 30 ans" placeholderTextColor={C.faint}
            onSubmitEditing={() => { setListName(name); setNaming(false); }} style={[inputStyle, { flex: 1 }]} accessibilityLabel="Nom de ta liste" />
          <Button label="OK" onPress={() => { setListName(name); setNaming(false); }} />
        </View>
      ) : (
        <Press onPress={() => setNaming(true)} hitSlop={8}><T w="semibold" size={14} color={C.lemon}>Renommer ma liste</T></Press>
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
        <Press onPress={add} accessibilityLabel="Ajouter" style={{ width: 54, height: 54, borderRadius: 16, backgroundColor: C.lemon, alignItems: "center", justifyContent: "center" }}>
          <Icon name="plus" color={C.on} stroke={2.6} />
        </Press>
      </View>

      {todo.length ? <Card pad={4} style={{ paddingHorizontal: 14 }}>{todo.map(row)}</Card> : null}
      {!items.length ? <T size={15} color={C.muted} style={{ lineHeight: 21 }}>Qu&apos;est-ce que tu rêves de faire ? Écris-le, même si ça te semble loin. Tu peux aussi garder un lieu depuis sa fiche, ou piocher dans un pack. Tu cocheras chaque ligne le jour où tu l&apos;auras fait.</T> : null}
      {done.length ? (<><SectionHead title="Déjà fait" /><Card pad={4} style={{ paddingHorizontal: 14 }}>{done.map(row)}</Card></>) : null}

      <SectionHead title="Packs d'idées" />
      {LIST_PACKS.map((p) => {
        const n = p.ids.filter((id) => byId[id]).length, inL = p.ids.filter((id) => S.list.some((x) => x.id === id)).length;
        return (
          <Card key={p.k} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <T size={28}>{p.ic}</T>
            <View style={{ flex: 1 }}>
              <T w="bold" size={15}>{p.t}</T>
              <T size={13} color={C.muted} numberOfLines={2}>{p.d}</T>
            </View>
            {inL >= n ? <Icon name="check" color={C.lemon} /> : (
              <Press onPress={() => { const k = addPack(p.k); say(k ? k + " idées ajoutées à ta liste." : "Ta liste est pleine.", !k); }} accessibilityLabel={"Ajouter le pack " + p.t}
                style={{ height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: C.s2, justifyContent: "center" }}>
                <T w="semibold" size={13}>Ajouter</T>
              </Press>
            )}
          </Card>
        );
      })}
      {items.length ? <T size={12} color={C.faint}>Appui long sur une ligne pour la retirer.</T> : null}
    </Screen>
  );
}
