// Une collection, avec ses médailles : celle d'une ville (tout ce que Dehors y connaît, rangé en albums par thème)
// ou une collection par thème (Stades de légende, Saveurs de France…). Les choses à faire d'abord, de la plus proche
// à la plus lointaine. Tout faire dans une ville donne le titre « Légende de… ».
import {
  cityByName, cityCollection, km, legendTitle, legends, localCities, nextMedal, placeOf, themeCollection, type Achievement, type Album, type Spot,
} from "@dehors/core";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import { AchRow } from "@/components/rows";
import { Screen } from "@/components/screen";
import { Bar, Card, Chip, CollectionMedal, SectionHead, T } from "@/components/ui";
import { useGame } from "@/lib/game";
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
  useEffect(() => {
    if (!c) return;
    spotsCity(c[0]).then((r) => { setSpots(r); showSpots(r); });
  }, [c?.[0]]); // eslint-disable-line react-hooks/exhaustive-deps
  const col = useMemo(() => (c && spots ? cityCollection(c, spots, byId, S) : null), [c, spots, byId, S]);
  const th = theme ? themeCollection(theme, byId, S) : null;

  if (theme && !th) return <Screen back title="Collection"><T size={16} color={C.muted}>Cette collection n&apos;existe pas encore dans ta version de Dehors.</T></Screen>;
  if (!theme && !c) return <Screen back title="Collection"><T size={16} color={C.muted}>Cette ville n&apos;est pas encore dans Dehors.</T></Screen>;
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
      {!album || (!th && !col) ? <ActivityIndicator color={C.lemon} style={{ marginTop: 40 }} /> : (
        <>
          <Card style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <CollectionMedal level={album.medal} icon={whole ? "city" : album.icon} legend={whole && legend} size={60} />
              <View style={{ flex: 1, gap: 2 }}>
                <T size={13} w="semibold" color={C.muted}>{th ? "COLLECTION PAR THÈME" : whole ? "TOUTE LA COLLECTION" : "ALBUM"}</T>
                <T w="bold" size={20} numberOfLines={2}>{whole ? c![0] : album.title}</T>
                <T size={14} color={C.muted}>{album.got} / {album.items.length} faits{album.medal ? " · médaille " + MEDAL_OF[album.medal] : ""}</T>
              </View>
            </View>
            {th ? <T size={14} color={C.muted} style={{ lineHeight: 20 }}>{th.desc}</T> : null}
            <Bar pct={(album.got / album.items.length) * 100} />
            <T size={14} color={C.ink2} style={{ lineHeight: 20 }}>{nextLine(album, c ? c[0] : null, legend)}</T>
          </Card>

          {col && col.albums.length ? (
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
              {todo.map((x, i) => (
                <AchRow key={x.a.id} a={x.a} dist={x.d ?? undefined} last={i === todo.length - 1}
                  where={x.d == null && x.a.honor ? "Sur l'honneur" : undefined}
                  sub={x.d == null && x.a.honor ? x.a.desc + " · appui long pour valider" : undefined}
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
