// La vraie carte : lieux mythiques, villes et incontournables, avec la recherche et une fiche rapide en bas.
import { CITIES, SITES, colOf, fmtDist, km, normTxt, placeOf, type Achievement, type Spot } from "@dehors/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Keyboard, ScrollView, TextInput, View } from "react-native";
import MapView, { Marker, type Region } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { openFiche } from "@/components/rows";
import { Button, Card, Chip, Icon, Medal, Press, RoundButton, T } from "@/components/ui";
import { useGame } from "@/lib/game";
import { directions } from "@/lib/nav";
import { C, F } from "@/lib/theme";

type Filter = "tout" | "lieux" | "villes" | "afaire";
const FILTERS: [Filter, string][] = [["tout", "Tout"], ["lieux", "Lieux célèbres"], ["villes", "Villes"], ["afaire", "Pas encore faits"]];

interface Pin { a: Achievement; lat: number; lng: number }

const FRANCE: Region = { latitude: 46.6, longitude: 2.4, latitudeDelta: 9, longitudeDelta: 9 };

export default function Carte() {
  const { S, byId, nearSpots, venues, spotsSearch, showSpots } = useGame();
  const insets = useSafeAreaInsets();
  const map = useRef<MapView>(null);
  const [filter, setFilter] = useState<Filter>("tout");
  const [sel, setSel] = useState<Pin | null>(null);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Spot[]>([]);
  const last = S.checkins[S.checkins.length - 1];

  const initial = useMemo<Region>(() => (last ? { latitude: last.lat, longitude: last.lng, latitudeDelta: 0.12, longitudeDelta: 0.12 } : FRANCE), []); // eslint-disable-line react-hooks/exhaustive-deps

  const pins = useMemo(() => {
    const out: Pin[] = [];
    const seen = new Set<string>();
    const add = (a: Achievement | undefined, lat: number, lng: number) => { if (a && !seen.has(a.id)) { seen.add(a.id); out.push({ a, lat, lng }); } };
    if (filter !== "villes") {
      SITES.forEach((x) => add(byId["site:" + x[0]], x[3], x[4]));
      Object.values(byId).forEach((a) => { if (a.spot) add(a, a.spot.lat, a.spot.lng); });
    }
    if (filter === "tout" || filter === "villes" || filter === "afaire") CITIES.forEach((c) => add(byId["ville:" + c[0]], c[2], c[3]));
    return filter === "afaire" ? out.filter((p) => !S.unlocked[p.a.id]) : out;
  }, [byId, filter, S, nearSpots]); // eslint-disable-line react-hooks/exhaustive-deps

  // Recherche : villes et lieux mythiques sur le téléphone, incontournables sur le serveur
  const local = useMemo(() => {
    const n = normTxt(q);
    if (n.length < 2) return [];
    return pins.concat(
      CITIES.map((c) => ({ a: byId["ville:" + c[0]], lat: c[2], lng: c[3] })),
      SITES.map((x) => ({ a: byId["site:" + x[0]], lat: x[3], lng: x[4] })),
    ).filter((p, i, arr) => p.a && normTxt(p.a.title).includes(n) && arr.findIndex((o) => o.a.id === p.a.id) === i).slice(0, 6);
  }, [q, pins, byId]);
  useEffect(() => {
    if (normTxt(q).length < 3) return;
    const t = setTimeout(() => spotsSearch(q).then((r) => { setFound(r.slice(0, 8)); showSpots(r.slice(0, 8)); }), 350);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const results: Pin[] = local.concat((normTxt(q).length >= 3 ? found : []).filter((s) => !local.some((p) => p.a.id === "spot:" + s.qid)).map((s) => ({ a: byId["spot:" + s.qid], lat: s.lat, lng: s.lng })).filter((p) => p.a));

  const pick = (p: Pin, zoom = 0.03) => {
    Keyboard.dismiss();
    setQ("");
    setSel(p);
    map.current?.animateToRegion({ latitude: p.lat - zoom * 0.18, longitude: p.lng, latitudeDelta: zoom, longitudeDelta: zoom }, 450);
  };

  const recenter = () => {
    if (last) map.current?.animateToRegion({ latitude: last.lat, longitude: last.lng, latitudeDelta: 0.08, longitudeDelta: 0.08 }, 450);
  };

  const place = sel ? placeOf(sel.a, venues) : null;
  const done = sel ? !!S.unlocked[sel.a.id] : false;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <MapView ref={map} style={{ flex: 1 }} initialRegion={initial} userInterfaceStyle="dark" showsUserLocation showsCompass={false}
        showsPointsOfInterests={false} onPress={(e) => { if (e.nativeEvent.action !== "marker-press") setSel(null); }}>
        {pins.map((p) => {
          const got = !!S.unlocked[p.a.id], city = p.a.id.startsWith("ville:");
          const size = city ? 14 : 22, on = sel?.a.id === p.a.id;
          return (
            <Marker key={p.a.id} coordinate={{ latitude: p.lat, longitude: p.lng }} tracksViewChanges={false} onPress={() => pick(p, city ? 0.25 : 0.03)}
              accessibilityLabel={p.a.title} anchor={{ x: 0.5, y: 0.5 }}>
              <View style={{ width: size + 6, height: size + 6, borderRadius: (size + 6) / 2, backgroundColor: on ? C.ink : "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" }}>
                <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: got ? C.lemon : colOf(p.a)[0], alignItems: "center", justifyContent: "center" }}>
                  {got && !city ? <Icon name="check" size={13} color={C.on} stroke={3} /> : null}
                </View>
              </View>
            </Marker>
          );
        })}
      </MapView>

      <View style={{ position: "absolute", top: insets.top + 8, left: 0, right: 0, gap: 10 }} pointerEvents="box-none">
        <View style={{ marginHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 10, height: 50, borderRadius: 16, backgroundColor: "rgba(18,18,18,0.96)", paddingHorizontal: 14 }}>
          <Icon name="search" size={20} color={C.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder="Une ville, un lieu célèbre…" placeholderTextColor={C.faint} returnKeyType="search"
            autoCorrect={false} accessibilityLabel="Rechercher sur la carte" style={{ flex: 1, color: C.ink, fontFamily: F.medium, fontSize: 16, height: 50 }} />
          {q ? <Press onPress={() => setQ("")} accessibilityLabel="Effacer" hitSlop={10}><Icon name="close" size={18} color={C.muted} /></Press> : null}
        </View>
        {q.length >= 2 ? (
          <Card pad={4} style={{ marginHorizontal: 16, maxHeight: 360, paddingHorizontal: 12, backgroundColor: "rgba(18,18,18,0.98)" }}>
            <FlatList keyboardShouldPersistTaps="handled" data={results} keyExtractor={(p) => p.a.id}
              ListEmptyComponent={<T size={14} color={C.muted} style={{ padding: 12 }}>Rien trouvé pour l’instant…</T>}
              renderItem={({ item, index }) => (
                <Press onPress={() => pick(item, item.a.id.startsWith("ville:") ? 0.25 : 0.03)} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderTopWidth: index ? 1 : 0, borderTopColor: C.line }}>
                  <Medal a={item.a} size={34} done={!!S.unlocked[item.a.id]} />
                  <View style={{ flex: 1 }}>
                    <T w="semibold" size={15} numberOfLines={1}>{item.a.title}</T>
                    <T size={12} color={C.muted} numberOfLines={1}>{item.a.desc}</T>
                  </View>
                </Press>
              )} />
          </Card>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
            {FILTERS.map(([k, l]) => <Chip key={k} label={l} on={filter === k} onPress={() => { setFilter(k); setSel(null); }} />)}
          </ScrollView>
        )}
      </View>

      {last && !sel ? <RoundButton icon="navigate" label="Revenir à ma position" onPress={recenter} style={{ position: "absolute", right: 16, bottom: insets.bottom + 100 }} /> : null}

      {sel ? (
        <View style={{ position: "absolute", left: 12, right: 12, bottom: insets.bottom + 92 }}>
          <Card style={{ gap: 14, backgroundColor: "rgba(18,18,18,0.98)" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Medal a={sel.a} done={done} size={48} />
              <View style={{ flex: 1 }}>
                <T w="bold" size={18} numberOfLines={1}>{sel.a.title}</T>
                <T size={13} color={C.muted} numberOfLines={1}>
                  {last ? fmtDist(km(last.lat, last.lng, sel.lat, sel.lng)) + " · " : ""}{done ? "Dans ta collection" : "+" + sel.a.pts + " pts"}
                </T>
              </View>
              <RoundButton icon="close" label="Fermer" onPress={() => setSel(null)} />
            </View>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Button label="Voir la fiche" kind="dark" style={{ flex: 1 }} onPress={() => openFiche(sel.a.id)} />
              {place ? <Button label="Itinéraire" icon="navigate" style={{ flex: 1 }} onPress={() => directions(place)} /> : null}
            </View>
          </Card>
        </View>
      ) : null}
    </View>
  );
}

