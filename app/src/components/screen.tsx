// Le cadre d'un écran : fond noir, défilement, marges et titre.
import { router, useIsFocused } from "expo-router";
import { createContext, startTransition, useCallback, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Keyboard, Platform, ScrollView, View, type ScrollViewProps } from "react-native";
import { cover } from "@/lib/above";
import { useEdges } from "@/lib/edges";
import { still } from "@/lib/motion";
import { C } from "@/lib/theme";
import { RoundButton, T } from "./ui";

/** Fait défiler l'écran, juste assez pour qu'un message qui vient d'apparaître se voie en entier au-dessus des onglets ou du
 *  clavier. Plus haut que l'écran (très grandes lettres), il montre son début, ou sa fin avec end. */
const Reveal = createContext<(v: ComponentRef<typeof View> | null, end?: boolean) => void>(() => {});
export const useReveal = () => useContext(Reveal);

/** Un champ et son bouton, en bas d'une page : ils passent ensemble au-dessus du clavier, et y restent quand le texte
 *  s'allonge. À mettre dans un Screen qui a automaticallyAdjustKeyboardInsets. */
export function AboveKeyboard({ children }: { children: ReactNode }) {
  const reveal = useReveal(), box = useRef<ComponentRef<typeof View>>(null), open = useRef(false);
  useEffect(() => {
    const subs = [
      Keyboard.addListener("keyboardDidShow", () => { open.current = true; reveal(box.current, true); }),
      Keyboard.addListener("keyboardDidHide", () => { open.current = false; }),
    ];
    return () => subs.forEach((s) => s.remove());
  }, [reveal]);
  return <View ref={box} onLayout={() => { if (open.current) reveal(box.current, true); }} style={{ gap: 16 }}>{children}</View>;
}

/** Où en était un défilement quand l'app s'est redessinée en entier (thème, couleur du profil) : il y revient, au lieu de
 *  repartir du début, loin du bouton qu'on vient de toucher. */
const places: Record<string, number> = {};
export function useKeptScroll(name?: string) {
  const [start] = useState(() => (name && places[name]) || 0);
  return [start, (v: number) => { if (name) places[name] = v; }] as const;
}

/** Un onglet pas encore ouvert attend, pour se dessiner, que celui qu'on regarde soit à l'écran. Chacun son tour (turn : 1, 2,
 *  3), sans bruit : l'app s'ouvre plus vite, et changer de couleur aussi. Touché avant son tour, il se dessine tout de suite. */
export function Later({ turn, children }: { turn: number; children: ReactNode }) {
  const here = useIsFocused(), [on, setOn] = useState(here);
  if (here && !on) setOn(true);
  useEffect(() => {
    if (on) return;
    const t = setTimeout(() => startTransition(() => setOn(true)), 250 + turn * 250);
    return () => clearTimeout(t);
  }, [on, turn]);
  return on ? children : <View style={{ flex: 1, backgroundColor: C.bg }} />;
}

/** Une rangée qu'on fait défiler du doigt, d'un bord à l'autre de l'écran. Elle commence au même niveau que le reste de la page. */
export function Strip({ children, gap = 10 }: { children: ReactNode; gap?: number }) {
  const { sides } = useEdges();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap, ...sides }}
      style={{ flexGrow: 0, flexShrink: 0, marginLeft: -sides.paddingLeft, marginRight: -sides.paddingRight }}>
      {children}
    </ScrollView>
  );
}

/** L'écran est-il encore ouvert ? On peut le refermer pendant que le serveur réfléchit : revenir en arrière à ce moment-là
 *  fermerait celui d'avant. À lire après chaque attente, avant router.back() ou router.dismissTo(). */
export function useOpen() {
  const open = useRef(true);
  useEffect(() => { open.current = true; return () => { open.current = false; }; }, []);
  return open;
}

/** Le haut d'une page : retour, titre, bouton. À part pour les pages qui sont une longue liste (classement, souvenirs).
 *  Avec de très grandes lettres, un titre d'un seul mot rapetisse au lieu de se couper au milieu. */
export function Head({ title, back, onBack, right }: { title?: string; back?: boolean; onBack?: () => void; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}>
      {back ? <RoundButton icon="back" label="Retour" onPress={onBack || (() => router.back())} /> : null}
      {title ? <T w="black" size={back ? 22 : 32} style={{ flex: 1, letterSpacing: -0.5 }} accessibilityRole="header" numberOfLines={title.includes(" ") ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.6}>{title}</T> : <View style={{ flex: 1 }} />}
      {right}
    </View>
  );
}

/** Un bouton répond au premier toucher, même quand le clavier est ouvert.
 *  sheet : l'écran s'ouvre en feuille, sous l'heure de l'iPhone. Il n'a donc pas de marge à lui laisser en haut.
 *  onBack : revenir à l'étape d'avant, au lieu de fermer l'écran.
 *  keep : un nom, pour retrouver sa place quand l'app se redessine. */
export function Screen({ children, title, back, onBack, right, sheet, keep, ...rest }: ScrollViewProps & { children: ReactNode; title?: string; back?: boolean; onBack?: () => void; right?: ReactNode; sheet?: boolean; keep?: string }) {
  const { insets, sides } = useEdges(20, sheet);
  const top = sheet && Platform.OS === "ios" ? 20 : insets.top + 8;
  useEffect(() => (sheet ? cover("sheet") : undefined), [sheet]); // les annonces repassent devant
  const [start, moved] = useKeptScroll(keep);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null), y = useRef(start);
  // Sa place, à redonner tant que l'écran n'a pas toute sa hauteur : la marge des onglets arrive après coup
  const goal = useRef(start);
  useEffect(() => {
    const t = setTimeout(() => { goal.current = 0; }, 600);
    return () => clearTimeout(t);
  }, []);
  // La hauteur du clavier ouvert, 0 sinon (sur Android, c'est la page qui raccourcit)
  const kb = useRef(0);
  useEffect(() => {
    if (Platform.OS !== "ios") return;
    const subs = [Keyboard.addListener("keyboardWillShow", (e) => { kb.current = e.endCoordinates.height; }), Keyboard.addListener("keyboardWillHide", () => { kb.current = 0; })];
    return () => subs.forEach((s) => s.remove());
  }, []);
  // La place du message se mesure dans la page, pas sur l'écran : juste même pendant qu'elle défile, ou dans une feuille
  const tall = useRef(0);
  const reveal = useCallback((v: ComponentRef<typeof View> | null, end?: boolean) => {
    const page = scroll.current?.getInnerViewRef();
    if (!v || !page) return;
    v.measureLayout(page, (_x, from, _w, h) => {
      const low = from + h + 12 - (tall.current - (kb.current || insets.bottom)); // les onglets sont compris dans insets.bottom
      const to = end ? low : Math.min(low, from - (sheet ? 0 : insets.top) - 12);
      if (to > y.current) scroll.current?.scrollTo({ y: to, animated: !still() });
    }, () => {});
  }, [insets.bottom, insets.top, sheet]);
  return (
    <Reveal.Provider value={reveal}>
      <ScrollView ref={scroll} contentOffset={{ x: 0, y: start }} onScroll={(e) => { y.current = e.nativeEvent.contentOffset.y; moved(y.current); }} scrollEventThrottle={32}
        onLayout={(e) => { tall.current = e.nativeEvent.layout.height; }} onContentSizeChange={() => { if (goal.current) scroll.current?.scrollTo({ y: goal.current, animated: false }); }} keyboardShouldPersistTaps="handled" {...rest} style={{ flex: 1, backgroundColor: C.bg }} contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingTop: top, paddingBottom: insets.bottom + 110, gap: 16, ...sides }}>
        {back || title ? <Head title={title} back={back} onBack={onBack} right={right} /> : null}
        {children}
      </ScrollView>
    </Reveal.Provider>
  );
}
