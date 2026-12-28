// La fiche d'un lieu ou d'un haut fait : photos créditées, mission, résumé Wikipédia, mini-carte, et l'itinéraire en bas.
import {
  CATS, HONOR_PER_DAY, TIER_NAME, TITLES, atCity, canReport, cityByName, cityCollection, colOf, fmt, iconKey, inList, km, fmtDist, legends, ofCity, placeOf, rarity, spotAch, themesOf, universe, universeFor, ytNeed,
  type Achievement, type MedalLevel, type Spot,
} from "@dehors/core";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, ScrollView, View } from "react-native";
import MapView, { Marker } from "@/components/map";
import { Empty, MissPill, Partly, SettingsLink } from "@/components/empty";
import { AchRow, openCollection, openTheme } from "@/components/rows";
import { Bar, Button, Card, CollectionMedal, Fade, Glyph, Icon, Medal, Press, RoundButton, SectionHead, T, useLarge } from "@/components/ui";
import { Photos, UNDER } from "@/components/photos";
import { Bone, SkelText } from "@/components/skeleton";
import { useDaily, useRelever } from "@/lib/daily";
import { useEdges } from "@/lib/edges";
import { useGame } from "@/lib/game";
import { useLoad } from "@/lib/load";
import { directions, openGmaps, openLink } from "@/lib/nav";
import { useRarity } from "@/lib/rarity";
import { useReported } from "@/lib/report";
import { C } from "@/lib/theme";
import { voiceOver } from "@/lib/voice";
import { keptInfo, placeInfo, type PlaceInfo } from "@/lib/wiki";

function Tag({ label, lemon }: { label: string; lemon?: boolean }) {
  return (
    <View style={{ minHeight: 30, paddingHorizontal: 12, borderRadius: 15, backgroundColor: lemon ? C.lemon : C.s2, justifyContent: "center" }}>
      <T w="semibold" size={13} color={lemon ? C.on : C.ink}>{label}</T>
    </View>
  );
}

/** Une collection dont fait partie ce haut fait : sa médaille, son nom et où elle en est. */
function CollectionCard({ level, icon, legend, label, title, name, got, total, onPress }: {
  level: MedalLevel; icon: string; legend?: boolean; label: string; title: string; got: number; total: number; onPress: () => void;
  /** Le nom lu par VoiceOver (« Lieux mythiques, collection de Marseille »). */
  name: string;
}) {
  const lines = useLarge() ? 3 : 1;
  return (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={name + ", " + got + " sur " + total}>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <CollectionMedal level={level} icon={icon} legend={legend} size={48} />
        <View style={{ flex: 1, gap: 4 }}>
          <T size={13} w="semibold" color={C.muted} side={166} numberOfLines={lines}>{label}</T>
          <T w="bold" size={16} side={166} numberOfLines={lines}>{title}</T>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2 }}>
            <View style={{ flex: 1 }}><Bar pct={(got / total) * 100} height={5} /></View>
            <T w="semibold" size={13} color={C.muted}>{got} / {total}</T>
          </View>
        </View>
        <Icon name="chevron" size={18} color={C.faint} />
      </Card>
    </Press>
  );
}

/** Sous la carte du lieu : dire ce qui ne va pas. Déjà fait : la ligne le rappelle, et permet de corriger. */
function ReportLine({ id }: { id: string }) {
  const { ctx } = useGame();
  const done = !!useReported(id, ctx.now);
  return (
    <Press onPress={() => router.push({ pathname: "/signaler", params: { id } })} accessibilityRole="button"
      style={{ minHeight: 44, paddingTop: 4, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
      <Icon name={done ? "check" : "flag"} size={17} color={C.muted} />
      <T w="semibold" size={14} color={C.muted} style={{ flexShrink: 1 }}>{done ? "Problème signalé, merci" : "Signaler un problème"}</T>
    </Press>
  );
}

/** La mission d'un grand accomplissement, d'après ses étapes : des villes, des lieux, des défis sur l'honneur, ou un peu de tout. */
function stepsMission(steps: Achievement[], left: number): string {
  const n = steps.length, all = (p: string) => steps.every((x) => x.id.startsWith(p));
  const how = all("ville:") ? "Visite ces " + n + " villes : dans chacune, appuie sur « Je suis là » pour la valider."
    : all("site:") ? "Va voir ces " + n + " lieux : sur place, appuie sur « Je suis là »."
      : all("honneur:") ? "Relève ces " + n + " défis, chacun depuis sa fiche (sur l'honneur)."
        : "Valide ces " + n + " étapes : touche-en une pour savoir comment.";
  return how + " " + (left === n ? "Le haut fait se débloque tout seul à la dernière." : left === 1 ? "Plus qu'une !" : "Il t'en reste " + left + ".");
}

export default function Fiche() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const g = useGame();
  const { S, L, byId, ctx, venues, honor, honorLeft, youtube, toggleList, setProfile, spotsCity, showSpots } = g;
  const { insets, width, height, sides } = useEdges(), foot = useEdges(16).sides, large = useLarge(), aloud = voiceOver.useValue();
  const photoH = Math.min(width * 0.86, height * 0.5); // sur un écran large, la photo ne prend pas toute la hauteur
  const a: Achievement | undefined = byId[id || ""];
  // Le défi du jour se relève en photo, ici comme sur l'accueil
  const daily = useDaily();
  const isDaily = !!a && !!daily.a && daily.a.id === a.id && daily.kind === "photo" && !daily.looking && !daily.done;
  const shoot = useRelever(daily.day, () => g.say("Défi du jour relevé ! Ta photo est dans tes souvenirs."));
  // Combien de joueurs l'ont (« 12 % des joueurs l'ont »)
  const counts = useRarity(a ? [a.id] : []);
  const place = useMemo(() => (a ? placeOf(a, venues) : null), [a, venues]);
  const [info, setInfo] = useState<PlaceInfo | null>(() => keptInfo(place?.key));
  const [citySpots, setCitySpots] = useState<Spot[]>([]);
  const [cityAll, setCityAll] = useState<Spot[] | null>(null);
  const home = universeFor(a || ({ id: "" } as Achievement), venues);

  // Les photos et le résumé, et les lieux de la ville. Sans réseau : un seul « Réessayer », à la place des photos ; pas de
  // collection tant qu'il manque des lieux, son compte serait faux
  const load = useLoad(async () => {
    const wiki = async () => {
      if (!place || place.nowiki) return true;
      const r = await placeInfo(place);
      setInfo(r);
      return !r.miss;
    };
    const city = async () => {
      if (!home || !cityByName(home)) return true;
      const { list, sure } = await spotsCity(home), top = list.slice(0, 8);
      setCitySpots(top); setCityAll(sure ? list : null); showSpots(top);
      return sure;
    };
    const [a1, a2] = await Promise.all([wiki(), city()]);
    return a1 && a2;
  }, (place?.key || "") + "|" + (home || ""));

  if (!a) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top + 8, ...sides, gap: 20 }}>
        <RoundButton icon="back" label="Retour" onPress={() => router.back()} />
        <Empty icon="search" text="Ce haut fait n'est plus dans Dehors." action="Voir les hauts faits" onAction={() => router.dismissTo("/hauts-faits")} />
      </View>
    );
  }

  const done = !!S.unlocked[a.id], hidden = a.hidden && !done, listed = inList(S, a.id), ytN = ytNeed(a.id);
  // Les hauts faits de la liste elle-même (Rêveur, Coché !…) ne s'ajoutent pas à la liste
  const listable = !done && !a.id.startsWith("liste:");
  const last = S.checkins[S.checkins.length - 1];
  const dist = place && last ? km(last.lat, last.lng, place.lat, place.lng) : null;
  const cat = CATS.find((c) => c.id === a.cat);
  // Photos et résumé en route : leur place est déjà prise, rien ne saute quand ils arrivent
  const coming = !!place && !place.nowiki && !info;
  const onShow = (S.profile.showcase || []).includes(a.id);
  const showMax = g.publicMe().plus ? 6 : 3;
  // Le titre que ce haut fait rapporte, et la collection de la ville dont il fait partie
  const reward = TITLES.find((t) => t[0] === a.id)?.[1];
  const homeCity = home ? cityByName(home) : null;
  const col = homeCity && cityAll ? cityCollection(homeCity, cityAll, byId, S) : null;
  const album = col
    ? a.id.startsWith("ville:") ? col.all : col.albums.find((al) => al.items.some((x) => x.id === a.id)) || (col.all.items.some((x) => x.id === a.id) ? col.all : null)
    : null;
  const isLegend = !!homeCity && legends(S).some((x) => x.city === homeCity[0]);
  // Les collections par thème dont il fait partie (Stades de légende, Saveurs de France…)
  const themes = themesOf(a.id, byId, S);
  // Un grand accomplissement : ses étapes (les 7 villes du tour de la Normandie…), et où tu en es
  const steps = (a.crit || []).map((x) => byId[x]).filter((x): x is Achievement => !!x);
  const stepsLeft = steps.filter((x) => !S.unlocked[x.id]).length;
  const pr = !done && a.prog ? a.prog(g.F) : null;
  const rar = counts && !hidden ? rarity(counts.n[a.id] ?? 0, counts.total, done) : null;
  const stepDist = (x: Achievement) => {
    const p = last ? placeOf(x, venues) : null;
    return p && last ? km(last.lat, last.lng, p.lat, p.lng) : undefined;
  };

  // Ce qu'on peut faire d'autre dans la même ville (ou le même pays)
  const around: Achievement[] = (() => {
    if (!home) return [];
    const c = cityByName(home);
    const base = universe(c ? "city" : "country", c || home, L, byId, ctx).filter((x) => x.id !== a.id && !S.unlocked[x.id] && !x.hidden);
    const sp = citySpots.map((s) => byId["spot:" + s.qid] || spotAch(s)).filter((x) => x.id !== a.id && !S.unlocked[x.id]);
    return sp.slice(0, 4).concat(base.filter((x) => !x.id.startsWith("ville:") && !x.id.startsWith("pays:")).slice(0, 4));
  })();

  const mission = done
    ? "Dans ta collection depuis le " + new Date(S.unlocked[a.id].at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) + "."
    : a.gps || a.id.startsWith("ville:") || a.id.startsWith("pays:")
      ? g.auto === "on" ? "Va sur place : il se débloque tout seul quand tu arrives, même si Dehors est fermée." : "Va sur place et appuie sur « Je suis là » : ton téléphone valide le haut fait."
      : a.phone ? "Le moment venu, appuie sur « Je suis là » : ton téléphone fait le reste."
        : ytN ? "Relie ta chaîne YouTube : ce palier se débloque tout seul dès qu'elle a " + fmt(ytN) + " abonnés. Il compte alors au classement."
          : isDaily && honorLeft ? "C'est le défi du jour ! Quand c'est fait, prends ta photo : elle reste sur ton téléphone, en souvenir. Ça compte pour ton rang, pas au classement."
          : a.honor ? (honorLeft
            ? "Sur l'honneur : quand c'est fait, valide-le ici (" + HONOR_PER_DAY + " par jour au plus). Ça compte pour ton rang, pas au classement."
            : "Tu as déjà validé " + HONOR_PER_DAY + " hauts faits sur l'honneur aujourd'hui. Celui-ci attendra demain.")
            : hidden ? "C'est un secret. Continue d'explorer."
              : steps.length ? stepsMission(steps, stepsLeft)
                : a.id === "coffre" ? "Ajoute ton e-mail : tu retrouves tout, même si tu changes de téléphone."
                  // La description est juste au-dessus, et la barre dit où on en est : ici, seulement comment faire
                  : (/^(liste|lieux):/.test(a.id) || /^Débloquer \d+ hauts faits/.test(a.desc) ? "" : "Quand tu sors, appuie sur « Je suis là ». ") + "Il se débloque tout seul quand c'est fait.";

  const askHonor = () => Alert.alert("Tu l'as fait ?", a.title, [{ text: "Pas encore", style: "cancel" }, { text: "Oui, c'est fait", onPress: () => honor(a.id) }]);
  const toggleShow = () => {
    const cur = (S.profile.showcase || []).filter((x) => S.unlocked[x]);
    if (onShow) setProfile({ showcase: cur.filter((x) => x !== a.id) });
    else if (cur.length >= showMax) g.say("Ta vitrine est pleine (" + showMax + "). Retire d'abord un haut fait.", true);
    else setProfile({ showcase: cur.concat(a.id) });
  };

  // « Retour » et « Garder pour plus tard », posés sur la photo. VoiceOver lirait toute la page avant d'y arriver : pour lui, ils
  // passent en tête de la page
  const bar = (
    <View pointerEvents="box-none" style={[{ flexDirection: "row", justifyContent: "space-between" }, aloud ? { paddingTop: insets.top + 8, ...foot, paddingBottom: 8 } : { position: "absolute", top: insets.top + 8, left: 16 + insets.left, right: insets.right ? insets.right + 8 : 16 }]}>
      <RoundButton icon="back" label="Retour" onPress={() => router.back()} />
      {listable ? <RoundButton icon={listed ? "check" : "bookmark"} label={listed ? "Retirer de ma liste de rêves" : "Ajouter à ma liste de rêves"} onPress={() => toggleList(a)} /> : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + (place ? (large ? 190 : 110) : 40) }}>
        {aloud ? bar : null}
        {info?.photos.length ? (
          <Photos key={width} photos={info.photos} w={width} h={photoH} />
        ) : coming ? <Bone w={width} h={photoH + UNDER} r={0} /> : place && !place.nowiki ? (
          // Pas de photo libre : une bannière à la couleur de sa catégorie, à la même place
          <View style={{ width, height: photoH + UNDER, backgroundColor: colOf(a)[0], alignItems: "center", justifyContent: "center", paddingTop: insets.top }}>
            <Glyph name={iconKey(a)} size={120} bg={colOf(a)[0]} />
            {load.miss && info?.miss ? <MissPill load={load} text="Photos pas chargées" style={{ position: "absolute", bottom: 20 }} /> : null}
          </View>
        ) : aloud ? null : <View style={{ height: insets.top + 64 }} />}

        <View style={{ ...sides, paddingTop: 16, gap: 16 }}>
          {/* Avec les plus grandes lettres, le nom passe sous la médaille et prend toute la largeur */}
          <View style={large ? { gap: 12 } : { flexDirection: "row", alignItems: "center", gap: 14 }}>
            <Medal a={a} done={done} size={56} />
            <View style={large ? undefined : { flex: 1 }}>
              <T w="black" size={26} side={40} style={{ letterSpacing: -0.4 }} accessibilityRole="header">{hidden ? "Secret" : a.title}</T>
              {!hidden ? <T size={14} color={C.muted} side={40} numberOfLines={large ? undefined : 2}>{a.desc}</T> : null}
            </View>
          </View>

          <View accessible style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Tag label={done ? "Fait" : "+" + a.pts + " pts"} lemon={!done} />
            {a.tier ? <Tag label={TIER_NAME[a.tier]} /> : null}
            {cat ? <Tag label={cat.label} /> : null}
            {dist != null ? <Tag label={"à " + fmtDist(dist)} /> : null}
            {a.plus ? <Tag label="Dehors+" /> : null}
            {reward ? <Tag label={"Titre « " + reward + " »"} /> : null}
          </View>

          <Card style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
              <Icon name={done ? "check" : "target"} color={C.tint} size={20} />
              <T w="bold" size={16} accessibilityRole="header">{done ? "Réussi" : "Ta mission"}</T>
            </View>
            <T size={16} color={C.ink2} style={{ lineHeight: 23 }}>{mission}</T>
            {pr && pr[1] > 1 ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }} accessible accessibilityLabel={"Progression : " + pr[0] + " sur " + pr[1]}>
                <View style={{ flex: 1 }}><Bar pct={(pr[0] / pr[1]) * 100} /></View>
                <T w="bold" size={14} color={C.tint}>{pr[0]} / {pr[1]}</T>
              </View>
            ) : null}
            {rar ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }} accessible accessibilityLabel={rar.line + (rar.detail ? " " + rar.detail : "")}>
                <Icon name="people" size={18} color={C.muted} />
                <T size={14} color={C.ink2} style={{ flex: 1, lineHeight: 19 }}>
                  {rar.line}{rar.detail ? <T size={13} color={C.muted}>{"  " + rar.detail}</T> : null}
                </T>
                {rar.tag ? <Tag label={rar.tag} lemon /> : null}
              </View>
            ) : null}
            {a.id.startsWith("liste:") ? <Button label="Ouvrir ma liste de rêves" icon="star" onPress={() => router.push("/liste")} /> : null}
            {a.id === "coffre" && !done ? <Button label="Ajouter mon e-mail" icon="mail" onPress={() => router.push("/connexion")} /> : null}
            {a.honor && !done && ytN ? <Button label={youtube ? "Voir ma chaîne YouTube" : "Relier ma chaîne YouTube"} icon="play" onPress={() => router.push("/youtube")} /> : null}
            {a.honor && !done && !ytN && !isDaily ? <Button label={honorLeft ? "Je l'ai fait" : "Reviens demain"} icon="check" onPress={askHonor} disabled={!honorLeft} /> : null}
            {isDaily ? (
              <Button label={shoot.step === "photo" ? "Ouverture de l'appareil photo…" : shoot.step === "check" ? "Je regarde ta photo…" : done ? "Relever le défi du jour en photo" : honorLeft ? "C'est fait ? Prends ta photo" : "Reviens demain"}
                icon="camera" onPress={() => shoot.go(a)} busy={!!shoot.step} disabled={!done && !honorLeft} />
            ) : null}
            {isDaily && shoot.fail ? <View><T size={15} color={C.err} style={{ lineHeight: 21 }}>{shoot.fail}</T>{shoot.blocked ? <SettingsLink /> : null}</View> : null}
            {done ? <Button kind="dark" label={onShow ? "Retirer de la vitrine" : "Mettre en vitrine"} icon="star" onPress={toggleShow} /> : null}
            {listable ? <Button kind="dark" label={listed ? "Dans ta liste de rêves" : "Ajouter à ma liste de rêves"} icon={listed ? "check" : "bookmark"} onPress={() => toggleList(a)} /> : null}
          </Card>

          {steps.length ? (
            <View>
              <SectionHead title={"Les étapes · " + (steps.length - stepsLeft) + " / " + steps.length} />
              {steps.map((x, i) => (
                <AchRow key={x.id} a={x} dist={stepDist(x)} last={i === steps.length - 1}
                  onLongPress={x.honor && !S.unlocked[x.id] ? () => honor(x.id) : undefined} />
              ))}
            </View>
          ) : null}

          {album && homeCity ? (
            <CollectionCard level={album.medal} icon={album.k === "tout" ? "city" : album.icon} legend={album.k === "tout" && isLegend}
              label={album.k === "tout" ? "Collection" : "Collection " + ofCity(homeCity[0])} title={album.k === "tout" ? homeCity[0] : album.title}
              name={album.k === "tout" ? "Collection " + ofCity(homeCity[0]) : album.title + ", collection " + ofCity(homeCity[0])}
              got={album.got} total={album.items.length} onPress={() => openCollection(homeCity[0], album.k === "tout" ? undefined : album.k)} />
          ) : null}
          {themes.map((al) => (
            <CollectionCard key={al.k} level={al.medal} icon={al.icon} label="Collection par thème" title={al.title} name={"Collection " + al.title}
              got={al.got} total={al.items.length} onPress={() => openTheme(al.k)} />
          ))}

          {coming ? <View style={{ gap: 12 }}><SectionHead title="À savoir" /><SkelText /></View> : null}
          {load.miss && info?.miss && !info.text && info.photos.length ? <View style={{ gap: 8 }}><SectionHead title="À savoir" /><Partly load={load} text="Pas de réponse de Wikipédia." /></View> : null}
          {info?.text ? (
            <View style={{ gap: 8 }}>
              <SectionHead title="À savoir" />
              <T size={15} color={C.ink2} style={{ lineHeight: 22 }} numberOfLines={9}>{info.text}</T>
              {info.url ? (
                <Press haptic={false} onPress={() => openLink(info.url)} accessibilityRole="link">
                  <T size={13} color={C.muted}>Source : Wikipédia{info.lang === "en" ? " (en anglais)" : ""}, licence CC BY-SA · Lire la suite</T>
                </Press>
              ) : null}
            </View>
          ) : null}

          {place ? (
            <View>
            {/* Une image pour les yeux : VoiceOver a « Itinéraire » et « Google Maps », en bas */}
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ borderRadius: 24, overflow: "hidden", height: 180 }}>
              <MapView style={{ flex: 1 }} userInterfaceStyle="dark" scrollEnabled={false} zoomEnabled={false} rotateEnabled={false} pitchEnabled={false}
                initialRegion={{ latitude: place.lat, longitude: place.lng, latitudeDelta: [0.01, 0.01, 0.04, 0.3][place.zoom], longitudeDelta: [0.01, 0.01, 0.04, 0.3][place.zoom] }}
                onPress={() => openGmaps(place)}>
                <Marker coordinate={{ latitude: place.lat, longitude: place.lng }} pinColor={C.lemon} />
              </MapView>
            </View>
            {canReport(a.id) ? <ReportLine id={a.id} /> : null}
            </View>
          ) : null}

          {around.length ? (
            <View>
              <SectionHead title={cityByName(home!) ? "Aussi " + atCity(home!) : "Aussi en " + home} />
              {around.map((x, i) => <AchRow key={x.id} a={x} last={i === around.length - 1} />)}
            </View>
          ) : null}
        </View>
      </ScrollView>

      {aloud ? null : bar}

      {/* Avec les grandes lettres, les deux boutons s'empilent : leurs mots ne se coupent pas */}
      {place ? (
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, ...foot, paddingTop: 4, paddingBottom: insets.bottom + 10, backgroundColor: C.bg, flexDirection: large ? "column-reverse" : "row", gap: 10 }}>
          {/* La page s'efface avant la barre, au lieu de se deviner derrière les boutons */}
          <Fade color={C.bg} />
          <Button kind="dark" label="Google Maps" style={large ? undefined : { flex: 1 }} onPress={() => openGmaps(place)} />
          <Button label="Itinéraire" icon="navigate" style={large ? undefined : { flex: 1.3 }} onPress={() => directions(place)} />
        </View>
      ) : null}
    </View>
  );
}
