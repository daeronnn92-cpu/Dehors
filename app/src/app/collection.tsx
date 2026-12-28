// Une collection, avec ses médailles : celle d'une ville (tout ce que Dehors y connaît, rangé en albums par thème)
// ou une collection par thème (Stades de légende, Saveurs de France…). Les choses à faire d'abord, de la plus proche
// à la plus lointaine. Tout faire dans une ville donne le titre « Légende de… ».
import {
  cityByName, cityCollection, km, legendTitle, legends, localCities, nextMedal, ofCity, placeOf, themeCollection, type Achievement, type Album, type Spot,
} from "@dehors/core";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { Empty, Failed } from "@/components/empty";
import { AchRow, HandHint } from "@/components/rows";
import { Screen } from "@/components/screen";
import { SkelCollection } from "@/components/skeleton";
import { Bar, Card, Chip, CollectionMedal, SectionHead, T } from "@/components/ui";
import { useGame } from "@/lib/game";
import { useLoad } from "@/lib/load";
import { C } from "@/lib/theme";

const MEDAL_OF = ["", "de bronze", "d'argent", "d'or"];

/** Ce qui reste à faire, en une phrase. `city` : la ville de la collection (rien pour une collection par thème). */
function nextLine(al: Album, city: string | null, legend: boolean): string {
  const nx = nextMedal(al.got, al.items.length);
  if (city && al.k === "tout") {
    if (legend) return "Tu es la " + legendTitle(city) + ". Ce titre t'attend dans ton profil.";
    if (!nx) return "Tout est fait ici. Bravo !";
    return nx.level === 3
      ? "Encore " + nx.need + " pour tout finir et devenir « " + legendTitle(city) + " »."
      : "Encore " + nx.need + " pour la médaille " + MEDAL_OF[nx.level] + ". Fais tout pour devenir « " + legendTitle(city) + " ».";
  }
  if (nx) return "Encore " + nx.need + " pour la médaille " + MEDAL_OF[nx.level] + ".";
  return city ? "Album complet : médaille d'or !" : "Collection complète : médaille d'or !";
}

export default function Collection() {
  const { city, k, theme } = useLocalSearchParams<{ city?: string; k?: string; theme?: string }>();
  const { S, byId, venues, spotsCity, showSpots, honor } = useGame();
  const c = theme ? null : cityByName(city || "");
  const [spots, setSpots] = useState<Spot[] | null>(null);
  const [sel, setSel] = useState(k || "tout");
  // Pas de réseau, et une ville jamais vue : il manque des lieux. On montre ce que le téléphone connaît, sans total ni
  // médaille (ils seraient faux), et le reste vient quand le réseau revient
  const [part, setPart] = useState(false);
  const load = useLoad(async () => {
    if (!c) return true;
    const r = await spotsCity(c[0]);
    setSpots(r.list); setPart(!r.sure); showSpots(r.list);
    return r.sure;
  }, c?.[0]);
  const col = useMemo(() => (c && spots ? cityCollection(c, spots, byId, S) : null), [c, spots, byId, S]);
  const th = theme ? themeCollection(theme, byId, S) : null;

  if (theme && !th) return <Screen back title="Collection"><Empty icon="star" text="Mets Dehors à jour pour voir cette collection." /></Screen>;
  if (!theme && !c) return <Screen back title="Collection"><Empty icon="city" text="Cette ville n'est pas encore dans Dehors." action="Voir la carte" actionIcon="map" onAction={() => router.dismissTo("/carte")} /></Screen>;
  const legend = !!c && legends(S).some((x) => x.city === c[0]);
  const album: Album | null = th || (col ? (sel === "tout" ? col.all : col.albums.find((a) => a.k === sel) || col.all) : null);
  const whole = !th && album?.k === "tout";
  const last = S.checkins[S.checkins.length - 1];
  const dist = (a: Achievement) => {
    const p = last ? placeOf(a, venues) : null;
    return p && last ? km(last.lat, last.lng, p.lat, p.lng) : null;
  };
  // Une spécialité n'a pas d'adresse : on la range d'après la ville la plus proche où la goûter
  const near = (a: Achievement, d: number | null) => {
    if (d != null || !last) return d;
    const ds = localCities(a.id).map((n) => cityByName(n)).map((x) => (x ? km(last.lat, last.lng, x[2], x[3]) : Infinity));
    return ds.length ? Math.min(...ds) : null;
  };
  const rows = album ? album.items.map((a) => { const d = dist(a); return { a, d, near: near(a, d), done: !!S.unlocked[a.id] }; }) : [];
  const todo = rows.filter((x) => !x.done).sort((p, q) => (p.near ?? 1e9) - (q.near ?? 1e9));
  const done = rows.filter((x) => x.done);

  return (
    <Screen back title={th ? th.title : c![0]}>
      {!album || (!th && !col) ? (load.miss ? <Failed load={load} /> : <SkelCollection />) : (
        <>
          {part && !th ? <Failed load={load} text={"Pas de réponse : il manque les lieux " + ofCity(c![0]) + ". Vérifie ton réseau et réessaie."} /> : (
          <Card accessible style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <CollectionMedal level={album.medal} icon={whole ? "city" : album.icon} legend={whole && legend} size={60} />
              <View style={{ flex: 1, gap: 2 }}>
                <T size={13} w="semibold" color={C.muted}>{th ? "Collection par thème" : whole ? "Toute la collection" : "Album"}</T>
                <T w="bold" size={20} numberOfLines={2}>{whole ? c![0] : album.title}</T>
                <T size={14} color={C.muted}>{album.got} / {album.items.length} faits{album.medal ? " · médaille " + MEDAL_OF[album.medal] : ""}</T>
              </View>
            </View>
            {th ? <T size={14} color={C.muted} style={{ lineHeight: 20 }}>{th.desc}</T> : null}
            <Bar pct={(album.got / album.items.length) * 100} />
            <T size={14} color={C.ink2} style={{ lineHeight: 20 }}>{nextLine(album, c ? c[0] : null, legend)}</T>
          </Card>
          )}

          {col && col.albums.length && !part ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0, marginHorizontal: -20 }}
              contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
              {[col.all, ...col.albums].map((al) => (
                <Chip key={al.k} label={(al.k === "tout" ? "Tout" : al.title) + " · " + al.got + "/" + al.items.length} on={album.k === al.k} onPress={() => setSel(al.k)} />
              ))}
            </ScrollView>
          ) : null}

          {todo.length ? (
            <View>
              <SectionHead title="À faire" />
              {todo.some((x) => x.a.honor) ? <View style={{ paddingTop: 6 }}><HandHint /></View> : null}
              {todo.map((x, i) => (
                <AchRow key={x.a.id} a={x.a} dist={x.d ?? undefined} last={i === todo.length - 1}
                  onLongPress={x.a.honor ? () => honor(x.a.id) : undefined} />
              ))}
            </View>
          ) : null}

          {done.length ? (
            <View>
              <SectionHead title="Fait" />
              {done.map((x, i) => <AchRow key={x.a.id} a={x.a} last={i === done.length - 1} />)}
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}
