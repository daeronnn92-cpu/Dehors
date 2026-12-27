// Les hauts faits, rangés comme sur le site : la recherche en haut, les « Presque débloqués », la saison,
// puis ta liste de rêves et une tuile de couleur par catégorie (les villes sont dans Explorer).
// La recherche comprend une phrase (« courir 10 kilomètres ») ; une fois effacée, les catégories reviennent.
// Appui long sur un haut fait « sur l'honneur » pour le valider.
import { achSearch, almostDone, CAT_COL, CAT_ICON, CATS, daysLeft, dreamsTitle, fmt, listStats, seasonInfo, SEASON_SVG, ytNeed, type Achievement } from "@dehors/core";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { ScrollView, SectionList, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AchRow, HandHint, openFiche } from "@/components/rows";
import { SearchField, useKeyboard } from "@/components/search";
import { Bar, Button, Card, Chip, Glyph, Icon, Medal, Press, T } from "@/components/ui";
import { useGame } from "@/lib/game";
import { C } from "@/lib/theme";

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

/** Des recherches qui donnent toujours quelque chose, quand un mot ne donne rien. */
const IDEAS = ["bowling", "musée", "Normandie", "courir", "pique-nique", "karaoké", "Italie", "plage"];

export default function HautsFaits() {
  const { L, F: facts, S, T: tot, ctx, byId, honor, addIdea, say } = useGame();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const kb = useKeyboard();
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

  // Le haut de la page, qui ne bouge pas : le titre et la recherche (le champ reste le même quand les résultats remplacent les tuiles)
  const header = (
    <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 10, gap: 12, backgroundColor: C.bg }}>
      <View style={{ gap: 4 }}>
        <T w="black" size={32} style={{ letterSpacing: -0.5 }} accessibilityRole="header">Hauts faits</T>
        <T size={14} color={C.muted} numberOfLines={1}>
          {found ? (found.length ? fmt(found.length) + " haut" + (found.length > 1 ? "s" : "") + " fait" + (found.length > 1 ? "s" : "") + " pour « " + q.trim() + " »" : "Aucun résultat")
            : fmt(tot.got) + " sur " + fmt(tot.total) + " débloqués"}
        </T>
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
        renderSectionHeader={({ section }) => (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 18, paddingBottom: 10 }}>
            <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: section.col[0], alignItems: "center", justifyContent: "center" }}>
              <Glyph name={section.icon} size={20} bg={section.col[0]} />
            </View>
            <T w="bold" size={17} style={{ flex: 1 }} numberOfLines={1} accessibilityRole="header">{section.title}</T>
            <T size={13} color={C.muted}>{section.data.length}</T>
          </View>
        )}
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
              <T w="black" size={30} color={C.on} style={{ paddingRight: 70, letterSpacing: -0.4 }} accessibilityRole="header">{view.label}</T>
              <T size={15} color={INK2} style={{ paddingRight: 70 }}>
                {view.isS ? "Encore " + daysLeft(si, ctx.now) + " · " + view.got + " sur " + view.total : fmt(view.got) + " sur " + fmt(view.total) + " débloqués"}
              </T>
              <View style={{ marginTop: 14 }}>
                <Bar pct={view.total ? (view.got / view.total) * 100 : 0} track="rgba(0,0,0,0.14)" fill={C.on} />
              </View>
              <View style={{ position: "absolute", right: 20, top: 20 }}><Glyph name={view.icon} size={56} bg={view.col[0]} /></View>
            </View>
            {view.isS ? <T size={14} color={C.muted} style={{ lineHeight: 20 }}>Ces défis disparaissent à la fin de la saison. Ceux que tu obtiens restent dans ta collection.</T> : null}
            <View accessibilityRole="tablist" style={{ flexDirection: "row", backgroundColor: C.s1, borderRadius: 16, padding: 4 }}>
              {FILTS.map(([k, l]) => (
                <Press key={k} onPress={() => setFilt(k)} accessibilityRole="tab" accessibilityState={{ selected: filt === k }}
                  style={{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: filt === k ? C.ink : "transparent" }}>
                  <T w="semibold" size={14.5} color={filt === k ? C.bg : C.muted}>{l}</T>
                </Press>
              ))}
            </View>
            {view.hand ? <HandHint /> : null}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", paddingTop: 24, paddingBottom: 10 }}>
            <T w="bold" size={17} style={{ flex: 1 }} numberOfLines={1} accessibilityRole="header">{section.title}</T>
            <T size={13} color={C.muted}>{fmt(section.got)} / {fmt(section.total)}</T>
          </View>
        )}
        renderItem={({ item, index, section }) => row(item, index === 0, index === section.data.length - 1)}
        renderSectionFooter={({ section }) => (section.total > LIM ? (
          <Press onPress={() => setOpen((o) => ({ ...o, [section.key]: !o[section.key] }))} accessibilityRole="button"
            style={{ marginTop: 8, minHeight: 46, borderRadius: 16, backgroundColor: C.s1, alignItems: "center", justifyContent: "center" }}>
            <T w="semibold" size={14.5} color={C.muted}>{open[section.key] ? "Réduire" : "Voir les " + fmt(section.total - LIM) + " autres"}</T>
          </Press>
        ) : null)}
        ListEmptyComponent={
          <Card style={{ marginTop: 16 }}>
            <T size={15} color={C.muted} style={{ textAlign: "center" }}>
              {filt === "obtenus" ? "Rien de débloqué ici pour l’instant. Jette un œil à « À faire »." : "Tout est débloqué ici. Bravo !"}
            </T>
          </Card>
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
                  style={{ width: 150, backgroundColor: C.s1, borderRadius: 22, padding: 14, gap: 9 }}>
                  <Medal a={a} />
                  <T w="semibold" size={14.5} numberOfLines={2} style={{ minHeight: 38 }}>{a.title}</T>
                  <Bar pct={(c / m) * 100} height={5} />
                  <T w="bold" size={13} color={C.tint}>{m - c <= 3 ? "Plus que " + fmt(m - c) : fmt(c) + " / " + fmt(m)}</T>
                </Press>
              ))}
            </ScrollView>
          </View>
        ) : null}
        {season.n ? (
          <Press onPress={() => openCat("saison")} accessibilityRole="button" accessibilityLabel={"Défis " + seasonOf(si.type) + ", " + season.got + " sur " + season.n}
            style={{ flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 28, paddingVertical: 18, paddingLeft: 20, paddingRight: 16, backgroundColor: sc[0] }}>
            <Glyph name={SEASON_SVG[si.type] || "leaf"} size={38} bg={sc[0]} />
            <View style={{ flex: 1, gap: 1 }}>
              <T w="black" size={18} color={C.on}>Défis {seasonOf(si.type)}</T>
              <T size={14} color={INK2}>Encore {daysLeft(si, ctx.now)} · {season.got} sur {season.n}</T>
            </View>
            <Icon name="chevron" size={22} color={C.on} stroke={2.4} />
          </Press>
        ) : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {/* Ta liste de rêves, en premier : ce que toi, tu as envie de faire */}
          <Press onPress={() => router.push("/liste")} accessibilityRole="button"
            accessibilityLabel={dreamsTitle(S) + (dreams.total ? ", " + dreams.done + " sur " + dreams.total + " faits" : ", vide pour l'instant")}
            style={{ width: tileW, height: Math.max(132, tileW * 0.9), borderRadius: 30, paddingTop: 16, paddingHorizontal: 16, paddingBottom: 18, backgroundColor: C.s1, borderWidth: 1.5, borderColor: C.accent, justifyContent: "space-between" }}>
            <T w="semibold" size={17} numberOfLines={2}>{dreamsTitle(S)}</T>
            <Glyph name="star" size={48} color={C.tint} bg={C.s1} />
            <T w="bold" size={13} color={C.muted} style={{ position: "absolute", right: 16, bottom: 18 }}>{dreams.total ? dreams.done + "/" + dreams.total : "Écris-en un"}</T>
          </Press>
          {tiles.map((c) => {
            const col = CAT_COL[c.id] || CAT_COL.secrets;
            return (
              <Press key={c.id} onPress={() => openCat(c.id)} accessibilityRole="button" accessibilityLabel={c.label + ", " + c.got + " sur " + c.n}
                style={{ width: tileW, height: Math.max(132, tileW * 0.9), borderRadius: 30, paddingTop: 16, paddingHorizontal: 16, paddingBottom: 18, backgroundColor: col[0], justifyContent: "space-between" }}>
                <T w="semibold" size={17} color={C.on} numberOfLines={2}>{c.label}</T>
                <Glyph name={CAT_ICON[c.id] || "trophy"} size={48} bg={col[0]} />
                <T w="bold" size={13} color={INK2} style={{ position: "absolute", right: 16, bottom: 18 }}>{fmt(c.got)}/{fmt(c.n)}</T>
              </Press>
            );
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
