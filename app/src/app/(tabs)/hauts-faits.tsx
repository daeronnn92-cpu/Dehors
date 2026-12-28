// Les hauts faits, rangés comme sur le site : la recherche en haut, les « Presque débloqués », la saison,
// puis ta liste de rêves et une tuile de couleur par catégorie (les villes sont dans Explorer).
// La recherche comprend une phrase (« courir 10 kilomètres ») ; une fois effacée, les catégories reviennent.
// Appui long sur un haut fait « sur l'honneur » pour le valider.
import { achSearch, almostDone, CAT_COL, CAT_ICON, CATS, daysLeft, dreamsTitle, fmt, listStats, seasonInfo, SEASON_SVG, ytNeed, type Achievement } from "@dehors/core";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, SectionList, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Empty } from "@/components/empty";
import { AchRow, HandHint, openFiche } from "@/components/rows";
import { Later } from "@/components/screen";
import { SearchField, useKeyboard } from "@/components/search";
import { Bar, Button, Card, Chip, Glyph, Icon, Medal, Press, T, useLarge } from "@/components/ui";
import { useGame } from "@/lib/game";
import { C } from "@/lib/theme";
import { asPicked, speakNext, voiceOver } from "@/lib/voice";

type Filt = "tous" | "afaire" | "obtenus";
const FILTS: [Filt, string][] = [["tous", "Tous"], ["afaire", "À faire"], ["obtenus", "Débloqués"]];
// L'ordre des sous-catégories dans une catégorie, comme sur le site
const ORDER = ["Lieux mythiques · validés par GPS", "Incontournables", "Lieux partenaires", "Villes", "Pays", "Jalons", "Grands accomplissements",
  "Détectés par ton téléphone", "Ma liste", "Au long cours", "Rythme", "Spécialités locales", "Expériences locales"];
const rankOf = (sub: string) => { const i = ORDER.indexOf(sub); return i < 0 ? 50 : i; };
/** Hauts faits montrés par sous-catégorie avant « Voir les autres ». */
const LIM = 6;
/** Le texte secondaire posé sur une couleur. */
const INK2 = "rgba(10,10,10,0.62)";
const GOLD: [string, string] = ["#F3EF5C", "#D9D53F"];
const seasonOf = (t: string) => (t === "ete" ? "d’été" : t === "automne" ? "d’automne" : t === "hiver" ? "d’hiver" : "de printemps");

interface Group { key: string; title: string; col: [string, string]; icon: string; data: Achievement[] }
interface Sub { key: string; title: string; got: number; total: number; data: Achievement[] }

/** Une tuile de la grille : son nom, son icône et son compte. Avec les plus grandes lettres, elle prend toute la largeur. */
function Tile({ label, count, icon, mark = C.on, bg, ink, soft, line, w, voice, onPress }: {
  label: string; count: string; icon: string; mark?: string; bg: string; ink: string; soft: string; line?: string; w: number; voice: string; onPress: () => void;
}) {
  const large = useLarge(), word = !label.includes(" ");
  const box = { borderRadius: 30, backgroundColor: bg, borderWidth: line ? 1.5 : 0, borderColor: line };
  if (large)
    return (
      <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={voice} style={{ ...box, width: "100%", padding: 18, flexDirection: "row", alignItems: "center", gap: 16 }}>
        <Glyph name={icon} size={46} color={mark} bg={bg} />
        <View style={{ flex: 1, gap: 2 }}>
          {/* Un mot seul (« Rencontres ») rapetisse au lieu de se couper */}
          <T w="semibold" size={17} color={ink} numberOfLines={word ? 1 : 4} adjustsFontSizeToFit={word} minimumFontScale={0.6}>{label}</T>
          <T w="bold" size={13} color={soft}>{count}</T>
        </View>
      </Press>
    );
  return (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={voice}
      style={{ ...box, width: w, height: Math.max(132, w * 0.9), paddingTop: 16, paddingHorizontal: 16, paddingBottom: 18, justifyContent: "space-between" }}>
      <T w="semibold" size={17} color={ink} numberOfLines={2}>{label}</T>
      <Glyph name={icon} size={48} color={mark} bg={bg} />
      <T w="bold" size={13} color={soft} style={{ position: "absolute", right: 16, bottom: 18 }}>{count}</T>
    </Press>
  );
}

/** Le nom d'une sous-catégorie et son compte, lus ensemble par VoiceOver. */
function SubHead({ title, count, voice, top, icon, col }: { title: string; count: string; voice: string; top: number; icon?: string; col?: string }) {
  const large = useLarge();
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={title + ", " + voice}
      style={{ paddingTop: top, paddingBottom: 10, ...(large && !icon ? { gap: 2 } : { flexDirection: "row", alignItems: icon ? "center" : "baseline", gap: 10 }) }}>
      {icon && col ? (
        <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: col, alignItems: "center", justifyContent: "center" }}><Glyph name={icon} size={20} bg={col} /></View>
      ) : null}
      {/* « Grands accomplissements » : le mot le plus long doit tenir sur la ligne */}
      <T w="bold" size={17} maxFontSizeMultiplier={icon ? 1.8 : 2.1} style={large && !icon ? undefined : { flex: 1 }} numberOfLines={large ? undefined : 1}>{title}</T>
      <T size={13} color={C.muted} maxFontSizeMultiplier={icon ? 2.3 : 2.8}>{count}</T>
    </View>
  );
}

/** Des recherches qui donnent toujours quelque chose, quand un mot ne donne rien. */
const IDEAS = ["bowling", "musée", "Normandie", "courir", "pique-nique", "karaoké", "Italie", "plage"];

export default function HautsFaits() {
  return <Later turn={2}><HautsFaitsPage /></Later>;
}

function HautsFaitsPage() {
  const { L, F: facts, S, T: tot, ctx, byId, honor, addIdea, say } = useGame();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const kb = useKeyboard(), large = useLarge();
  const params = useLocalSearchParams<{ cat?: string; k?: string; find?: string }>();
  const [cat, setCat] = useState<string | null>(params.cat || null);
  const [q, setQ] = useState("");
  const [filt, setFilt] = useState<Filt>("tous");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const results = useRef<SectionList<Achievement, Group>>(null);
  // Ouvert depuis l'accueil sur une catégorie (la saison) : on y va, même si on y était déjà passé
  const pkey = (params.cat || "") + "|" + (params.k || "");
  const [lastKey, setLastKey] = useState(pkey);
  if (pkey !== lastKey) { setLastKey(pkey); if (params.cat) { setCat(params.cat); setQ(""); setFilt("tous"); } }
  // Ouvert depuis « Chercher ma ville » : la grille et sa recherche, prête à taper (find : un horodatage)
  const [lastFind, setLastFind] = useState("");
  if (params.find && params.find !== lastFind) { setLastFind(params.find); setCat(null); setQ(""); }

  const si = seasonInfo(ctx.now);
  // Ce qu'on montre : la saison en cours (et ce qu'on a gagné des autres), pas les archives
  const vis = (a: Achievement) => !!S.unlocked[a.id] || (a.cat === "saison" ? a.season === si.key && !a.legacy : !a.legacy);
  const done = (a: Achievement) => !!S.unlocked[a.id];

  /* ---------- La grille ---------- */
  const tiles = useMemo(() => CATS.filter((c) => c.id !== "saison").map((c) => {
    const all = L.filter((a) => a.cat === c.id && vis(a));
    return { id: c.id, label: c.label, n: all.length, got: all.filter(done).length };
  }), [L, S]); // eslint-disable-line react-hooks/exhaustive-deps
  const season = useMemo(() => {
    const all = L.filter((a) => a.cat === "saison" && !a.legacy && (!a.plus || ctx.seasonPlusOK || S.unlocked[a.id]));
    return { n: all.length, got: all.filter(done).length };
  }, [L, S, ctx.seasonPlusOK]); // eslint-disable-line react-hooks/exhaustive-deps
  // Les hauts faits commencés les plus avancés, comme sur l'accueil du site
  const almost = useMemo(() => almostDone(L, S, facts), [L, S, facts]);
  const dreams = listStats(S, byId);

  /* ---------- La recherche : tous les hauts faits visibles, sans dévoiler les secrets ---------- */
  const search = useMemo(() => achSearch(L, (a) => vis(a) && !(a.hidden && !S.unlocked[a.id])), [L, S]); // eslint-disable-line react-hooks/exhaustive-deps
  const found = useMemo(() => (q.trim() ? search(q) : null), [search, q]);
  const groups = useMemo(() => {
    const out: Group[] = [], by: Record<string, Group> = {};
    (found || []).forEach((a) => {
      const k = a.crit ? "meta" : a.cat;
      if (!by[k]) {
        const c = CATS.find((x) => x.id === k);
        by[k] = k === "meta" ? { key: k, title: "Grands accomplissements", col: GOLD, icon: "crown", data: [] }
          : k === "saison" ? { key: k, title: si.label, col: CAT_COL[si.type], icon: SEASON_SVG[si.type] || "leaf", data: [] }
          : { key: k, title: c?.label || "Autres", col: CAT_COL[k] || CAT_COL.secrets, icon: CAT_ICON[k] || "trophy", data: [] };
        out.push(by[k]); // les catégories viennent dans l'ordre de leur meilleur résultat
      }
      by[k].data.push(a);
    });
    return out;
  }, [found, si.label, si.type]);

  /* ---------- Une catégorie ---------- */
  const view = useMemo(() => {
    if (!cat) return null;
    const c = CATS.find((x) => x.id === cat) || CATS[1], isS = c.id === "saison";
    const all = L.filter((a) => a.cat === c.id && vis(a));
    const cur = all.filter((a) => !a.legacy && (!a.plus || ctx.seasonPlusOK || S.unlocked[a.id]));
    const items = all.filter((a) => (filt === "afaire" ? !done(a) && !a.legacy : filt === "obtenus" ? done(a) : true));
    const subs: Sub[] = [...new Set(items.map((a) => a.sub))].sort((x, y) => rankOf(x) - rankOf(y)).map((sb) => {
      // Comme sur le site : les derniers débloqués d'abord, puis les plus faciles
      const list = items.filter((a) => a.sub === sb).sort((x, y) => {
        const ox = S.unlocked[x.id], oy = S.unlocked[y.id];
        if (!!ox !== !!oy) return ox ? -1 : 1;
        if (ox && oy) return oy.at - ox.at;
        return (x.tier || 0) - (y.tier || 0);
      });
      const key = c.id + "|" + sb;
      return { key, title: sb === "Ma liste" ? "Ma liste de rêves" : sb.replace(" · validés par GPS", ""), got: list.filter(done).length, total: list.length, data: open[key] ? list : list.slice(0, LIM) };
    });
    return {
      id: c.id, isS, label: isS ? si.label : c.label, col: isS ? CAT_COL[si.type] : CAT_COL[c.id] || CAT_COL.secrets,
      icon: isS ? SEASON_SVG[si.type] || "leaf" : CAT_ICON[c.id] || "trophy", got: cur.filter(done).length, total: cur.length, subs, hand: items.some((a) => a.honor && !done(a) && !ytNeed(a.id)),
    };
  }, [cat, L, S, filt, open, ctx.seasonPlusOK]); // eslint-disable-line react-hooks/exhaustive-deps

  const openCat = (id: string) => { setCat(id); setFilt("tous"); };
  const onQ = (t: string) => {
    setQ(t);
    results.current?.getScrollResponder()?.scrollTo({ y: 0, animated: false });
  };
  // La liste finit au-dessus de la barre d'onglets, ou du clavier quand il est ouvert
  const pb = kb.h ? kb.h + 20 : insets.bottom + 110;

  const row = (a: Achievement, first: boolean, last: boolean) => (
    <View style={{ backgroundColor: C.s1, paddingHorizontal: 14, paddingTop: first ? 4 : 0, paddingBottom: last ? 4 : 0,
      borderTopLeftRadius: first ? 24 : 0, borderTopRightRadius: first ? 24 : 0, borderBottomLeftRadius: last ? 24 : 0, borderBottomRightRadius: last ? 24 : 0 }}>
      <AchRow a={a} last={last} prog={a.prog ? a.prog(facts) : null}
        onLongPress={a.honor && !done(a) ? () => honor(a.id) : undefined} />
    </View>
  );

  // Combien on en a, ou combien la recherche en trouve. Avec les plus grandes lettres, sans la fin : cette ligne ne défile pas
  const nf = found?.length || 0, many = nf > 1;
  const count = !found ? fmt(tot.got) + " sur " + fmt(tot.total) + " débloqués" : nf ? fmt(nf) + (many ? " hauts faits" : " haut fait") + " pour « " + q.trim() + " »" : "Aucun résultat";
  const short = !found ? fmt(tot.got) + " sur " + fmt(tot.total) : nf ? fmt(nf) + (many ? " résultats" : " résultat") : count;
  // VoiceOver ne voit pas la liste changer pendant la frappe : on le lui dit quand elle se pose
  useEffect(() => {
    if (!found || !voiceOver.get()) return;
    const t = setTimeout(() => speakNext(count), 900);
    return () => clearTimeout(t);
  }, [found, count]);

  // Le haut de la page, qui ne bouge pas : le titre et la recherche (le champ reste le même quand les résultats remplacent les tuiles)
  const header = (
    <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 10, gap: 12, backgroundColor: C.bg }}>
      <View style={{ gap: 4 }}>
        <T w="black" size={32} style={{ letterSpacing: -0.5 }} accessibilityRole="header">Hauts faits</T>
        <T size={14} color={C.muted} numberOfLines={1} accessibilityLabel={count}>{large ? short : count}</T>
      </View>
      <SearchField inline value={q} onChangeText={onQ} placeholder="Courir, musée, Lyon…" label="Chercher un haut fait" wake={lastFind} />
    </View>
  );

  const tileW = (width - 40 - 10) / 2;
  const sc = CAT_COL[si.type] || CAT_COL.defis;

  let body;
  if (found) {
    /* ---------- Les résultats, par catégorie ---------- */
    body = (
      <SectionList ref={results} sections={groups} keyExtractor={(a) => a.id} stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" initialNumToRender={14}
        contentContainerStyle={{ paddingTop: 2, paddingHorizontal: 20, paddingBottom: pb }}
        renderSectionHeader={({ section }) => <SubHead title={section.title} count={fmt(section.data.length)} voice={fmt(section.data.length)} top={18} icon={section.icon} col={section.col[0]} />}
        renderItem={({ item, index, section }) => row(item, index === 0, index === section.data.length - 1)}
        ListEmptyComponent={
          <Card style={{ marginTop: 10, gap: 14 }}>
            <T w="bold" size={17}>« {q.trim()} » n&apos;est pas encore dans Dehors</T>
            <T size={16} color={C.ink2} style={{ lineHeight: 23 }}>Tu en rêves ? Note-le dans ta liste de rêves : tu le cocheras le jour où tu l&apos;auras fait.</T>
            <Button label="Ajouter à ma liste de rêves" icon="plus"
              onPress={() => { if (addIdea(q.trim())) say("Ajouté à ta liste de rêves : « " + q.trim() + " »"); else say("C'est déjà dans ta liste de rêves.", true); }} />
            <T size={13} w="semibold" color={C.muted}>Ou essaie</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {IDEAS.map((w) => <Chip key={w} label={w} bg={C.s3} onPress={() => onQ(w)} />)}
            </View>
          </Card>
        } />
    );
  } else if (view) {
    /* ---------- Une catégorie : en-tête de couleur, filtre, puis les sous-catégories ---------- */
    body = (
      <SectionList key={view.id} sections={view.subs} keyExtractor={(a) => a.id} stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" initialNumToRender={14}
        contentContainerStyle={{ paddingTop: insets.top + 4, paddingHorizontal: 20, paddingBottom: pb }}
        ListHeaderComponent={
          <View style={{ gap: 14 }}>
            <Press onPress={() => setCat(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Retour aux catégories"
              style={{ flexDirection: "row", alignItems: "center", gap: 2, alignSelf: "flex-start", paddingVertical: 6, paddingRight: 8 }}>
              <Icon name="back" size={20} />
              <T w="semibold" size={15}>Hauts faits</T>
            </Press>
            <View style={{ borderRadius: 30, paddingTop: 20, paddingHorizontal: 22, paddingBottom: 22, backgroundColor: view.col[0], gap: 2 }}>
              {/* L'icône est à droite du titre ; au-dessus avec les plus grandes lettres, pour lui laisser toute la largeur */}
              <View style={large ? { marginBottom: 8 } : { position: "absolute", right: 20, top: 20 }}><Glyph name={view.icon} size={56} bg={view.col[0]} /></View>
              <T w="black" size={30} color={C.on} style={{ paddingRight: large ? 0 : 70, letterSpacing: -0.4 }} accessibilityRole="header"
                numberOfLines={large && !view.label.includes(" ") ? 1 : undefined} adjustsFontSizeToFit={large && !view.label.includes(" ")} minimumFontScale={0.6}>{view.label}</T>
              <T size={15} color={INK2} style={{ paddingRight: large ? 0 : 70 }}>
                {view.isS ? "Encore " + daysLeft(si, ctx.now) + " · " + view.got + " sur " + view.total : fmt(view.got) + " sur " + fmt(view.total) + " débloqués"}
              </T>
              <View style={{ marginTop: 14 }}>
                <Bar pct={view.total ? (view.got / view.total) * 100 : 0} track="rgba(0,0,0,0.14)" fill={C.on} />
              </View>
            </View>
            {view.isS ? <T size={14} color={C.muted} style={{ lineHeight: 20 }}>Ces défis disparaissent à la fin de la saison. Ceux que tu obtiens restent dans ta collection.</T> : null}
            <View style={{ flexDirection: large ? "column" : "row", backgroundColor: C.s1, borderRadius: 16, padding: 4 }}>
              {FILTS.map(([k, l]) => (
                <Press key={k} onPress={() => setFilt(k)} {...asPicked(filt === k)}
                  style={{ flex: large ? undefined : 1, minHeight: 44, paddingVertical: large ? 6 : 0, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: filt === k ? C.ink : "transparent" }}>
                  <T w="semibold" size={14.5} color={filt === k ? C.bg : C.muted}>{l}</T>
                </Press>
              ))}
            </View>
            {view.hand ? <HandHint /> : null}
          </View>
        }
        renderSectionHeader={({ section }) => <SubHead title={section.title} count={fmt(section.got) + " / " + fmt(section.total)} voice={fmt(section.got) + " sur " + fmt(section.total)} top={24} />}
        renderItem={({ item, index, section }) => row(item, index === 0, index === section.data.length - 1)}
        renderSectionFooter={({ section }) => (section.total > LIM ? (
          <Press onPress={() => setOpen((o) => ({ ...o, [section.key]: !o[section.key] }))} accessibilityRole="button"
            style={{ marginTop: 8, minHeight: 46, paddingHorizontal: 14, paddingVertical: large ? 8 : 0, borderRadius: 16, backgroundColor: C.s1, alignItems: "center", justifyContent: "center" }}>
            <T w="semibold" size={14.5} color={C.muted} style={{ textAlign: "center" }}>{open[section.key] ? "Réduire" : "Voir les " + fmt(section.total - LIM) + " autres"}</T>
          </Press>
        ) : null)}
        ListEmptyComponent={
          filt === "obtenus" ? <Empty icon="trophy" text="Ton premier haut fait d'ici t'attend." action="Voir ce qu'il y a à faire" onAction={() => setFilt("afaire")} />
            : <Empty icon="check" text="Tout est débloqué ici. Bravo !" />
        } />
    );
  } else {
    /* ---------- La grille : les presque débloqués, la saison, puis une tuile par catégorie ---------- */
    body = (
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingTop: 6, paddingHorizontal: 20, paddingBottom: pb, gap: 10 }}>
        {almost.length ? (
          <View style={{ marginHorizontal: -20, paddingTop: 4, paddingBottom: 8 }}>
            <T w="bold" size={17} accessibilityRole="header" style={{ paddingHorizontal: 20, paddingBottom: 10 }}>Presque débloqués</T>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 20 }}>
              {almost.map(({ a, c, m }) => (
                <Press key={a.id} onPress={() => openFiche(a.id)} accessibilityRole="button" accessibilityLabel={a.title + ", " + fmt(c) + " sur " + fmt(m)}
                  style={{ width: large ? 272 : 150, backgroundColor: C.s1, borderRadius: 22, padding: 14, gap: 9 }}>
                  <Medal a={a} />
                  <T w="semibold" size={14.5} numberOfLines={large ? 3 : 2} maxFontSizeMultiplier={2} style={{ minHeight: 38 }}>{a.title}</T>
                  <Bar pct={(c / m) * 100} height={5} />
                  <T w="bold" size={13} color={C.tint}>{m - c <= 3 ? "Plus que " + fmt(m - c) : fmt(c) + " / " + fmt(m)}</T>
                </Press>
              ))}
            </ScrollView>
          </View>
        ) : null}
        {season.n ? (
          <Press onPress={() => openCat("saison")} accessibilityRole="button" accessibilityLabel={"Défis " + seasonOf(si.type) + ", " + season.got + " sur " + season.n + ", encore " + daysLeft(si, ctx.now)}
            style={{ flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 28, paddingVertical: 18, paddingLeft: 20, paddingRight: 16, backgroundColor: sc[0] }}>
            <Glyph name={SEASON_SVG[si.type] || "leaf"} size={38} bg={sc[0]} />
            <View style={{ flex: 1, gap: 1 }}>
              <T w="black" size={18} color={C.on}>Défis {seasonOf(si.type)}</T>
              <T size={14} color={INK2}>Encore {daysLeft(si, ctx.now)} · {season.got} sur {season.n}</T>
            </View>
            {large ? null : <Icon name="chevron" size={22} color={C.on} stroke={2.4} />}
          </Press>
        ) : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {/* Ta liste de rêves, en premier : ce que toi, tu as envie de faire */}
          <Tile label={dreamsTitle(S)} count={dreams.total ? dreams.done + "/" + dreams.total : "Écris-en un"} icon="star" mark={C.tint} bg={C.s1} ink={C.ink} soft={C.muted} line={C.accent} w={tileW}
            voice={dreamsTitle(S) + (dreams.total ? ", " + dreams.done + " sur " + dreams.total : ", vide pour l'instant")} onPress={() => router.push("/liste")} />
          {tiles.map((c) => {
            const col = CAT_COL[c.id] || CAT_COL.secrets;
            return <Tile key={c.id} label={c.label} count={fmt(c.got) + "/" + fmt(c.n)} icon={CAT_ICON[c.id] || "trophy"} bg={col[0]} ink={C.on} soft={INK2} w={tileW}
              voice={c.label + ", " + c.got + " sur " + c.n} onPress={() => openCat(c.id)} />;
          })}
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {view && !found ? null : header}
      {body}
    </View>
  );
}
