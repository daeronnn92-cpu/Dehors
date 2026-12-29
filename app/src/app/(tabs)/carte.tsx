// La vraie carte : lieux mythiques, villes et incontournables. Les filtres sont tout en haut ;
// la recherche est en bas, à portée de pouce (elle remonte avec le clavier, la croix le referme), avec une fiche rapide à la place quand on touche un lieu.
import { CITIES, SITES, colOf, fmtDist, km, missOf, nearby, normTxt, placeFit, placeOf, thin, type Achievement, type Spot } from "@dehors/core";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Keyboard, ScrollView, View } from "react-native";
import MapView, { Marker, type Region } from "@/components/map";
import { Partly } from "@/components/empty";
import { openFiche } from "@/components/rows";
import { Later } from "@/components/screen";
import { BAR_H, Dock, SearchField, useDock, useKeyboard } from "@/components/search";
import { Button, Card, Chip, Icon, Medal, Press, RoundButton, T, useLarge } from "@/components/ui";
import { tellMiss } from "@/lib/ask";
import { useEdges } from "@/lib/edges";
import { useGame } from "@/lib/game";
import { useLoad } from "@/lib/load";
import { still } from "@/lib/motion";
import { directions } from "@/lib/nav";
import { C } from "@/lib/theme";
import { speakNext, voiceOver, working } from "@/lib/voice";
import { allow, aroundMe, useAccess } from "@/lib/where";

type Filter = "tout" | "lieux" | "villes" | "afaire";
const FILTERS: [Filter, string][] = [["tout", "Tout"], ["lieux", "Lieux célèbres"], ["villes", "Villes"], ["afaire", "Pas encore faits"]];

interface Pin { a: Achievement; lat: number; lng: number }

const FRANCE: Region = { latitude: 46.6, longitude: 2.4, latitudeDelta: 9, longitudeDelta: 9 };

export default function Carte() {
  return <Later turn={1}><CartePage /></Later>;
}

function CartePage() {
  const { S, byId, nearSpots, venues, spotsSearch, showSpots, say } = useGame();
  const access = useAccess();
  const { insets, height } = useEdges(), dock = useDock(), aloud = voiceOver.useValue(), large = useLarge();
  const kb = useKeyboard();
  const map = useRef<MapView>(null);
  const [typing, setTyping] = useState(false);
  const [filter, setFilter] = useState<Filter>("tout");
  const [sel, setSel] = useState<Pin | null>(null);
  const [q, setQ] = useState("");
  // La dernière réponse du serveur, et les mots demandés. rows : null quand il n'a pas répondu
  const [net, setNet] = useState<{ q: string; rows: Spot[] | null }>({ q: "", rows: [] });
  const [word, setWord] = useState("");
  const last = S.checkins[S.checkins.length - 1];

  // Centrée sur toi. Hors des villes connues, assez large pour montrer les deux lieux à débloquer les plus proches : une carte
  // vide ne donne envie d'aller nulle part
  const around = (): Region => {
    if (!last) return FRANCE;
    const far = last.city ? 0 : nearby(S, byId, 2, nearSpots.flatMap((x) => (byId["spot:" + x.qid] ? [{ a: byId["spot:" + x.qid], lat: x.lat, lng: x.lng }] : [])))?.at(-1)?.d || 0;
    const delta = Math.min(9, Math.max(0.12, (far * 2.7) / (111 * Math.max(0.2, Math.cos((last.lat * Math.PI) / 180)))));
    return { latitude: last.lat, longitude: last.lng, latitudeDelta: delta, longitudeDelta: delta };
  };
  const [initial] = useState(around);
  // « Réduire les animations » : la carte arrive d'un coup, sans survol
  const go = (r: Region, ms = 450) => map.current?.animateToRegion(r, still() ? 0 : ms);
  // Dessinée avant de savoir où tu es, elle montre la France, ou la ville d'où tu viens : elle te rejoint quand tu l'ouvres (ou
  // si tu bouges de plus de 5 km pendant que tu la regardes), jamais pendant que tu la fais glisser vers ailleurs
  const from = useRef(last), touched = useRef(false);
  useFocusEffect(useCallback(() => {
    if (!last || touched.current || (from.current && km(from.current.lat, from.current.lng, last.lat, last.lng) < 5)) return;
    // Une carte qui n'est pas encore à l'écran ne bouge pas : lui laisser le temps d'y arriver
    const t = setTimeout(() => { if (!touched.current) { from.current = last; go(around(), 900); } }, 150);
    return () => clearTimeout(t);
  }, [last])); // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(useCallback(() => () => { touched.current = false; }, []));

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

  // Sans fouillis : le lieu choisi, ceux que tu as gagnés, puis les plus connus ; les autres apparaissent quand on zoome. De
  // loin, les villes passent avant leurs lieux
  const [look, setLook] = useState(initial);
  const [box, setBox] = useState({ w: 400, h: 850 });
  const shown = useMemo(() => {
    const wide = look.longitudeDelta > 1, id = sel?.a.id;
    const order = (p: Pin) => (p.a.id === id ? -1 : (S.unlocked[p.a.id] ? 0 : 2) + (p.a.id.startsWith("ville:") === wide ? 0 : 1));
    const L = pins.map((p) => ({ p, n: order(p) })).sort((a, b) => a.n - b.n).map((x) => x.p);
    return thin(sel && !L.some((p) => p.a.id === id) ? [sel, ...L] : L, look, box.w, box.h, 30);
  }, [pins, sel, look, box, S]);

  // Recherche : villes et lieux mythiques sur le téléphone, incontournables sur le serveur
  const local = useMemo(() => {
    if (normTxt(q).length < 2) return [];
    const fit = placeFit(q), seen = new Set<string>();
    return pins.concat(
      CITIES.map((c) => ({ a: byId["ville:" + c[0]], lat: c[2], lng: c[3] })),
      SITES.map((x) => ({ a: byId["site:" + x[0]], lat: x[3], lng: x[4] })),
    ).filter((p) => p.a && !seen.has(p.a.id) && seen.add(p.a.id)).map((p) => ({ p, n: fit(p.a.title) }))
      .filter((x) => x.n >= 0).sort((a, b) => a.n - b.n).slice(0, 6).map((x) => x.p);
  }, [q, pins, byId]);
  const online = normTxt(q).length >= 3;
  useEffect(() => {
    const t = setTimeout(() => setWord(online ? q : ""), 350);
    return () => clearTimeout(t);
  }, [q, online]);
  const asked = useRef("");
  const load = useLoad(async () => {
    asked.current = word;
    if (!word) return true;
    const r = await spotsSearch(word), rows = r && r.slice(0, 8);
    if (asked.current !== word) return true; // une réponse en retard ne remplace pas celle d'après
    setNet({ q: word, rows });
    if (rows) showSpots(rows);
    return !!r;
  }, word);
  // Après un échec, le message reste pendant qu'on tape : il ne clignote pas à chaque lettre
  const noNet = online && load.miss, waitNet = online && !noNet && net.q !== q;
  // En attendant la réponse, on garde ceux d'avant qui vont encore avec ce qui est tapé
  const rows = (online && net.rows) || [], goes = placeFit(q), fit = net.q === q ? rows : rows.filter((s) => goes(s.name) >= 0);
  const results: Pin[] = local.concat(fit.filter((s) => !local.some((p) => p.a.id === "spot:" + s.qid)).map((s) => ({ a: byId["spot:" + s.qid], lat: s.lat, lng: s.lng })).filter((p) => p.a));

  const pick = (p: Pin, zoom = 0.03) => {
    Keyboard.dismiss();
    setTyping(false);
    setQ("");
    setSel(p);
    if (voiceOver.get()) speakNext(p.a.title + ". Sa fiche est en bas de l'écran.");
    touched.current = true;
    // Le lieu reste au-dessus de sa fiche, plus haute avec les plus grandes lettres
    go({ latitude: p.lat - zoom * (large ? 0.4 : 0.18), longitude: p.lng, latitudeDelta: zoom, longitudeDelta: zoom });
  };

  // La flèche, comme dans Plans : où tu es maintenant. La première fois, on explique avant que l'iPhone demande.
  const [finding, setFinding] = useState(false);
  const locate = async () => {
    if (finding) return;
    setFinding(true);
    try {
      const why = await allow();
      if (why === "refused") return say("Pas de souci : cherche une ville ou un lieu, la carte marche sans ta position.");
      if (why) return tellMiss(why);
      const c = await aroundMe();
      if (!c) return say(missOf("none").text, true);
      touched.current = true;
      go({ latitude: c.latitude, longitude: c.longitude, latitudeDelta: 0.05, longitudeDelta: 0.05 });
    } finally {
      setFinding(false);
    }
  };

  // Hauteur des résultats : la place entre les filtres et la barre de recherche (au-dessus du clavier s'il est ouvert)
  const listMax = Math.max(150, Math.min(380, height - (insets.top + 8 + 36 + 12) - (kb.h ? kb.h + 10 : dock) - BAR_H - 20));

  // Les filtres, tout en haut. VoiceOver suit l'ordre de l'écran : pour lui, ils sont au-dessus de la carte, pas posés dessus,
  // sinon il lirait tous les lieux avant d'y arriver
  const filters = (
    <View key="filtres" pointerEvents="box-none" style={aloud ? { paddingTop: insets.top + 8, paddingBottom: 8, paddingRight: insets.right } : { position: "absolute", top: insets.top + 8, left: 0, right: insets.right }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
        {FILTERS.map(([k, l]) => <Chip key={k} label={l} on={filter === k} onPress={() => { setFilter(k); setSel(null); }} />)}
      </ScrollView>
    </View>
  );

  const place = sel ? placeOf(sel.a, venues) : null;
  const done = sel ? !!S.unlocked[sel.a.id] : false;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {aloud ? filters : null}
      <View key="carte" style={{ flex: 1 }} onTouchStart={() => { touched.current = true; }}
        onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <MapView ref={map} style={{ flex: 1 }} initialRegion={initial} userInterfaceStyle="dark" tintColor={C.accent} showsUserLocation={access === "ok" || access === "coarse"} showsCompass={false}
        showsPointsOfInterests={false} onRegionChangeComplete={setLook} onPress={(e) => { Keyboard.dismiss(); if (e.nativeEvent.action !== "marker-press") setSel(null); }}>
        {shown.map((p) => {
          const got = !!S.unlocked[p.a.id], city = p.a.id.startsWith("ville:");
          const size = city ? 14 : 22, on = sel?.a.id === p.a.id;
          return (
            <Marker key={p.a.id} coordinate={{ latitude: p.lat, longitude: p.lng }} tracksViewChanges={false} onPress={() => pick(p, city ? 0.25 : 0.03)}
              // Le nom que lit VoiceOver. Sinon rien : il ouvrirait une bulle à chaque toucher
              title={aloud ? p.a.title + (got ? ", débloqué" : "") : undefined} anchor={{ x: 0.5, y: 0.5 }}>
              <View style={{ width: size + 6, height: size + 6, borderRadius: (size + 6) / 2, backgroundColor: on ? "#FFFFFF" : "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" }}>
                <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: got ? C.lemon : colOf(p.a)[0], alignItems: "center", justifyContent: "center" }}>
                  {got && !city ? <Icon name="check" size={13} color={C.on} stroke={3} /> : null}
                </View>
              </View>
            </Marker>
          );
        })}
      </MapView>
      </View>

      {aloud ? null : filters}

      {sel ? (
        /* La fiche rapide du lieu touché, à la place de la recherche */
        <Dock>
          <View>
            <Card style={{ gap: 14, backgroundColor: C.float }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Medal a={sel.a} done={done} size={48} />
                <View style={{ flex: 1 }}>
                  <T w="bold" size={18} numberOfLines={large ? 3 : 1}>{sel.a.title}</T>
                  <T size={13} color={C.muted} numberOfLines={large ? 3 : 1}>
                    {last ? fmtDist(km(last.lat, last.lng, sel.lat, sel.lng)) + " · " : ""}{done ? "Dans ta collection" : "+" + sel.a.pts + " pts"}
                  </T>
                </View>
                <RoundButton icon="close" label="Fermer" onPress={() => setSel(null)} />
              </View>
              <View style={{ flexDirection: large ? "column-reverse" : "row", gap: 10 }}>
                <Button label="Voir la fiche" kind="dark" style={large ? undefined : { flex: 1 }} onPress={() => openFiche(sel.a.id)} />
                {place ? <Button label="Itinéraire" icon="navigate" style={large ? undefined : { flex: 1 }} onPress={() => directions(place)} /> : null}
              </View>
            </Card>
          </View>
        </Dock>
      ) : (
        /* La recherche, en bas : les résultats s'ouvrent au-dessus */
        <Dock>
          <View style={{ gap: 10 }}>
            {normTxt(q).length >= 2 ? (
              <Card pad={4} style={{ maxHeight: listMax, paddingHorizontal: 12, backgroundColor: C.float }}>
                <FlatList keyboardShouldPersistTaps="handled" data={results} keyExtractor={(p) => p.a.id}
                  ListEmptyComponent={noNet ? undefined : waitNet ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 }}><ActivityIndicator color={C.muted} /><T size={15} color={C.muted}>Je cherche…</T></View>
                  ) : <T size={15} color={C.ink2} style={{ paddingVertical: 14, lineHeight: 21 }}>{online ? "Rien trouvé. Vérifie l'orthographe, ou essaie le nom d'une ville." : "Encore une lettre…"}</T>}
                  ListFooterComponent={noNet ? <Partly load={load} text={results.length ? "Pas de réponse : il manque peut-être des lieux." : "Pas de réponse. Vérifie ton réseau et réessaie."} style={{ backgroundColor: "transparent", paddingLeft: 0 }} /> : undefined}
                  renderItem={({ item, index }) => (
                    <Press onPress={() => pick(item, item.a.id.startsWith("ville:") ? 0.25 : 0.03)} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderTopWidth: index ? 1 : 0, borderTopColor: C.line }}>
                      <Medal a={item.a} size={34} done={!!S.unlocked[item.a.id]} />
                      <View style={{ flex: 1 }}>
                        <T w="semibold" size={15} numberOfLines={large ? 3 : 1}>{item.a.title}</T>
                        <T size={13} color={C.muted} numberOfLines={large ? 3 : 1}>{item.a.desc}</T>
                      </View>
                    </Press>
                  )} />
              </Card>
            ) : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <SearchField value={q} onChangeText={setQ} placeholder="Une ville, un lieu célèbre…" label="Rechercher sur la carte"
                onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} style={{ flex: 1 }} />
              {!typing && !q ? (
                <Press onPress={locate} accessibilityRole="button" accessibilityLabel="Me situer sur la carte" {...working(finding)} hitSlop={4}
                  style={{ width: BAR_H, height: BAR_H, borderRadius: BAR_H / 2, backgroundColor: C.float, alignItems: "center", justifyContent: "center",
                    borderWidth: 1, borderColor: C.line2, shadowColor: "#000", shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } }}>
                  {finding ? <ActivityIndicator color={C.ink} /> : <Icon name="navigate" size={20} color={C.ink} />}
                </Press>
              ) : null}
            </View>
          </View>
        </Dock>
      )}
    </View>
  );
}

