// Les briques visuelles de Dehors : texte, icônes, médailles, cartes, boutons, barre de progression.
import { colOf, glue, iconKey, iconSvg, ICONS, spoken, widest, type Achievement } from "@dehors/core";
import * as Haptics from "expo-haptics";
import { Children, createContext, isValidElement, use, useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, Switch, Text, View, useWindowDimensions, type PressableProps, type StyleProp, type TextProps, type TextStyle, type ViewProps, type ViewStyle } from "react-native";
import { SvgXml } from "react-native-svg";
import { useEdges } from "@/lib/edges";
import { still } from "@/lib/motion";
import { C, F, R } from "@/lib/theme";
import { working } from "@/lib/voice";

/* ---------- Texte ---------- */
type Weight = keyof typeof F;
/** Le texte avec ses espaces insécables (glue). « Encore {n} jours » arrive en morceaux : on les recolle d'abord. */
function french(x: ReactNode): ReactNode {
  if (typeof x === "string") return glue(x);
  if (!Array.isArray(x)) return x;
  const parts = x.filter((p) => p != null && typeof p !== "boolean");
  return parts.every((p) => typeof p !== "object") ? glue(parts.join("")) : Children.map(x, (p) => (typeof p === "string" ? glue(p) : p));
}
/** Tout ce qu'un T affiche, bout à bout, même écrit dans deux T l'un dans l'autre (« 1 340 » et « pts »). */
function plain(x: ReactNode): string {
  if (typeof x === "string" || typeof x === "number") return String(x);
  if (Array.isArray(x)) return x.map(plain).join("");
  return isValidElement<{ children?: ReactNode }>(x) ? plain(x.props.children) : "";
}
/** La largeur d'une page (marges comprises) quand l'iPhone a de grandes lettres, sinon null. Dit une fois, à la racine : chaque texte n'a pas à
 *  surveiller l'écran. */
const BigLetters = createContext<number | null>(null);
export function Letters({ children }: { children: ReactNode }) {
  const { fontScale } = useWindowDimensions(), { room } = useEdges();
  return <BigLetters value={fontScale > 1.3 ? room + 40 : null}>{children}</BigLetters>;
}
/** side : ce qui entoure le texte à gauche et à droite (marges, médaille), en points ; room : ou bien la largeur qu'il a.
 *  Ils ne servent qu'avec les grandes lettres : un mot trop long rapetisse au lieu de se couper au milieu. */
export function T({ w = "regular", size = 15, color = C.ink, side = 72, room, maxFontSizeMultiplier, style, children, ...rest }: TextProps & { w?: Weight; size?: number; color?: string; side?: number; room?: number }) {
  const screen = use(BigLetters), text = plain(children);
  // Un titre s'arrête vers 56 points, un petit titre en gras vers 40 et le texte vers 50, comme ceux d'iOS
  let max = maxFontSizeMultiplier ?? (size >= 20 ? Math.max(1.2, 56 / size) : (w === "regular" || w === "medium" ? 50 : 40) / size);
  if (screen) max = Math.max(1, Math.min(max, (room ?? screen - side) / (widest(text) * size)));
  // VoiceOver lit nos raccourcis en toutes lettres (« 3 sur 7 », « 25 points »)
  const aloud = spoken(text);
  return (
    <Text maxFontSizeMultiplier={max} accessibilityLabel={aloud !== text || glue(text).includes("\u2060") ? aloud : undefined} {...rest} style={[{ fontFamily: F[w], fontSize: size, color }, style as StyleProp<TextStyle>]}>
      {french(children)}
    </Text>
  );
}

/** Les plus grandes lettres de l'iPhone (Réglages, Accessibilité) : ce qui tenait sur une ligne s'empile. `from` : à partir de quelle taille. */
export const useLarge = (from = 1.5) => useWindowDimensions().fontScale > from;

/* ---------- Icônes ---------- */
// Icônes d'interface en plus de celles de la PWA (même style : trait de 2, bouts arrondis)
const EXTRA: Record<string, string> = {
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  navigate: '<path d="M3 11l18-8-8 18-2-8z"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  home: '<path d="M4 11l8-7 8 7v9H4z"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  // Un autre défi du jour : la flèche qui recommence
  again: '<path d="M19.5 12a7.5 7.5 0 1 1-2.3-5.4"/><path d="M19.8 3.2v4.6h-4.6"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5M5 13v7h14v-7"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  play: '<rect x="3" y="5" width="18" height="14" rx="4"/><path d="M10 9.5v5l4.5-2.5z"/>',
  // Supprimer une ligne de la liste de rêves
  trash: '<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 13h10l1-13"/><path d="M9 7V4h6v3"/>',
  // Ton compte : l'adresse e-mail, et se déconnecter
  mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7.5l8 6 8-6"/>',
  leave: '<path d="M10 4H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h3"/><path d="M15 8l4 4-4 4M19 12h-9"/>',
  // La sauvegarde en ligne : faite, ou en attente
  cloud: '<path d="M7.5 18.5A5 5 0 0 1 6.6 8.6A6 6 0 0 1 17.9 9.9A4.3 4.3 0 0 1 17.5 18.5z"/><path d="M9.2 13.3l2.2 2.2 3.9-4"/>',
  cloudoff: '<path d="M6.6 8.6A5 5 0 0 0 7.5 18.5H16.1"/><path d="M8.6 6.2A6 6 0 0 1 17.9 9.9A4.3 4.3 0 0 1 20.1 17.7"/><path d="M4.2 4.2l15.6 15.6"/>',
  // À propos, et un lieu où l'on ne peut pas aller (le panneau sens interdit)
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
  noentry: '<circle cx="12" cy="12" r="9"/><path d="M7.5 12h9"/>',
  // Détecté par le téléphone
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18h2"/>',
  // Sur l'honneur : la main levée
  hand: '<path d="M8 15V6.5a1.5 1.5 0 0 1 3 0V11M11 10.5V4.5a1.5 1.5 0 0 1 3 0V11M14 10.5V5.5a1.5 1.5 0 0 1 3 0V11.5M17 11V8.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1.4a6 6 0 0 1-4.7-2.3L3.5 15.6a1.5 1.5 0 0 1 2.3-1.9L8 15.5"/>',
  // Le panier de la collection « Grands marchés »
  basket: '<path d="M3 10h18"/><path d="M5 10l1.5 8.3A2 2 0 0 0 8.5 20h7a2 2 0 0 0 2-1.7L19 10"/><path d="M8 10l3-6M16 10l-3-6"/><path d="M10 14v2.5M14 14v2.5"/>',
};
export function Icon({ name, size = 22, color = C.ink, stroke = 2 }: { name: string; size?: number; color?: string; stroke?: number }) {
  const inner = EXTRA[name] || iconSvg(name);
  const xml = `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
  return <SvgXml xml={xml} width={size} height={size} />;
}

/* ---------- Icône pleine des tuiles et des en-têtes de catégorie (les icônes « fx » de la PWA) ---------- */
// Remplies de la couleur du trait
const SOLID = new Set(["heart", "bolt", "flame", "star", "moon", "flag", "plane", "monument", "columns", "user", "people", "trophy", "tree", "parachute", "hand", "lotus", "crown", "shoe", "glove", "mountain", "leaf"]);
// Remplies, avec les détails découpés dans la couleur du fond
const CUT = new Set(["mask", "city", "coin", "play", "camera", "card", "calendar", "clock", "ball", "globe", "map", "house", "compass", "pin", "briefcase", "diamond", "book", "stadium", "alert", "flower"]);
export function Glyph({ name, size = 48, color = C.on, bg }: { name: string; size?: number; color?: string; bg: string }) {
  const k = ICONS[name] ? name : "trophy";
  let inner = iconSvg(k), paint = `fill="none" stroke="${color}" stroke-width="2.4"`;
  if (SOLID.has(k)) paint = `fill="${color}" stroke="${color}" stroke-width="2.4"`;
  else if (CUT.has(k)) paint = `fill="${color}" stroke="${bg}" stroke-width="1.7"`;
  else if (k === "lock" || k === "mic" || k === "qr") inner = inner.replace(/<rect/g, `<rect fill="${color}"`);
  else if (k === "sun" || k === "key") inner = inner.replace(/<circle/g, `<circle fill="${color}"`);
  else if (k === "bowl") inner = inner.replace("<path", `<path fill="${color}"`);
  const xml = `<svg viewBox="0 0 24 24" ${paint} stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
  return <SvgXml xml={xml} width={size} height={size} />;
}

/* ---------- Médaille d'un haut fait ---------- */
export function Medal({ a, size = 44, on, done }: { a: Achievement; size?: number; on?: boolean; done?: boolean }) {
  const hidden = a.hidden && !done && !on; // un secret gagné n'en est plus un : son icône, pas le cadenas
  const bg = done ? C.lemon : on === false ? C.s3 : colOf(a)[0];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
      <Icon name={done ? "check" : hidden ? "lock" : iconKey(a)} size={size * 0.48} color={on === false && !done ? C.muted : C.on} stroke={done ? 3 : 2} />
    </View>
  );
}

/* ---------- Médaille d'une collection : bronze, argent, or, et la couronne de la Légende ---------- */
export const MEDAL_COLORS = ["", "#CD8A55", "#C9CED6", "#E8C35A"];
export function CollectionMedal({ level, icon, size = 44, legend }: { level: number; icon: string; size?: number; legend?: boolean }) {
  const lvl = legend ? 3 : level;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: lvl ? MEDAL_COLORS[lvl] : C.s3, alignItems: "center", justifyContent: "center" }}>
      <Icon name={legend ? "crown" : icon} size={size * 0.48} color={lvl ? C.on : C.muted} stroke={legend ? 2.4 : 2} />
    </View>
  );
}

/* ---------- Cartes, boutons ---------- */
/** Le fondu au-dessus d'une barre du bas : ce qui défile s'efface avant elle, au lieu d'être coupé net. À poser dans la barre,
 *  avec sa couleur. Prévoir FADE points de marge à la fin de ce qui défile, pour ne pas voiler sa dernière ligne. */
export const FADE = 22;
export function Fade({ color }: { color: string }) {
  return <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: -FADE, height: FADE, backgroundImage: `linear-gradient(to bottom, ${color}00, ${color})` }} />;
}
/** Le bas fixe d'un écran qui défile : ses boutons restent visibles, et ce qui passe dessous s'efface avant eux. */
export function Foot({ children, color = C.bg, ...rest }: ViewProps & { color?: string }) {
  return <View {...rest}><Fade color={color} />{children}</View>;
}

export function Card({ children, style, pad = 16, ...rest }: ViewProps & { pad?: number }) {
  return <View {...rest} style={[{ backgroundColor: C.s1, borderRadius: R.card, padding: pad }, style]}>{children}</View>;
}

/** Bouton qui s'enfonce légèrement sous le doigt, avec un petit retour haptique. */
export function Press({ children, style, haptic = true, onPress, ...rest }: PressableProps & { style?: StyleProp<ViewStyle>; haptic?: boolean }) {
  return (
    <Pressable
      {...rest}
      onPress={(e) => { if (haptic) Haptics.selectionAsync().catch(() => {}); onPress?.(e); }}
      style={({ pressed }) => [style, { transform: [{ scale: pressed ? 0.98 : 1 }] }, pressed && { opacity: 0.85 }]}
    >
      {children}
    </Pressable>
  );
}

/** Bouton à la couleur du profil (ou sombre, ou rouge pour supprimer, ou de la couleur donnée, avec un texte noir).
 *  disabled : grisé, pas possible pour l'instant. busy : ça travaille, une roue tourne. */
export function Button({ label, icon, onPress, kind = "primary", style, disabled, busy, big, color }: {
  label: string; icon?: string; onPress?: () => void; kind?: "primary" | "dark" | "danger"; style?: StyleProp<ViewStyle>; disabled?: boolean; busy?: boolean; big?: boolean; color?: string;
}) {
  const danger = kind === "danger", light = kind === "primary" || !!color, ink = danger ? "#FFFFFF" : light ? C.on : C.ink;
  // Avec de grandes lettres (réglage de l'iPhone), le texte passe à la ligne au lieu d'être coupé ; un mot seul (« Itinéraire »)
  // rapetisse
  const large = useWindowDimensions().fontScale > 1.3, word = !label.includes(" ");
  return (
    <Press accessibilityRole="button" accessibilityState={{ disabled: disabled || busy }} {...working(busy)} disabled={disabled || busy} onPress={onPress}
      style={[{ minHeight: big ? 64 : 50, paddingVertical: large ? 8 : 0, borderRadius: big ? 20 : 16, backgroundColor: danger ? C.danger : color || (kind === "primary" ? C.accent : C.s2), flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 16, opacity: disabled ? 0.5 : 1 }, style]}>
      {busy ? <ActivityIndicator color={ink} /> : icon ? <Icon name={icon} size={big ? 22 : 20} color={ink} stroke={2.2} /> : null}
      <T w="bold" size={big ? 18 : 15} color={ink} numberOfLines={large && !word ? 3 : 1} adjustsFontSizeToFit minimumFontScale={large && word ? 0.6 : 0.85} style={{ flexShrink: 1, textAlign: "center" }}>{label}</T>
    </Press>
  );
}

/** L'icône d'un réglage : une pastille à la couleur du profil, comme les réglages de l'iPhone. off : grise, avec l'icône à cette couleur. */
export function SetIcon({ name, off }: { name: string; off?: string }) {
  return (
    <View style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: off ? C.s3 : C.accent, alignItems: "center", justifyContent: "center" }}>
      <Icon name={name} size={18} color={off || C.on} stroke={2.2} />
    </View>
  );
}

/** Une ligne de réglage : elle ouvre un écran. */
export function SetRow({ icon, label, detail, onPress, last }: { icon: string; label: string; detail?: string; onPress: () => void; last?: boolean }) {
  // Un nom et son détail ne tiennent plus côte à côte bien avant les plus grandes lettres
  const large = useLarge(detail ? 1.2 : 1.5);
  return (
    <Press onPress={onPress} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 15, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }}>
      <SetIcon name={icon} />
      {large ? (
        <View style={{ flex: 1 }}>
          {/* Une adresse e-mail reste sur sa ligne : elle rapetisse encore plus */}
          <T w="semibold" size={16} side={150}>{label}</T>
          {detail ? <T size={14} color={C.muted} numberOfLines={detail.includes(" ") ? undefined : 1} adjustsFontSizeToFit={!detail.includes(" ")} minimumFontScale={0.4}>{detail}</T> : null}
        </View>
      ) : (
        <>
          <T w="semibold" size={16} numberOfLines={1}>{label}</T>
          {/* Le détail prend la place qui reste (et se coupe s'il le faut) : le nom ne passe plus à la ligne */}
          <T size={14} color={C.muted} numberOfLines={1} style={{ flex: 1, textAlign: "right" }}>{detail || ""}</T>
        </>
      )}
      <Icon name="chevron" size={18} color={C.faint} />
    </Press>
  );
}

/** Un réglage qu'on allume ou qu'on éteint. VoiceOver le lit d'un bloc : son nom, son état, puis ce qu'il fait. */
export function SwitchRow({ icon, label, detail, value, onChange }: { icon: string; label: string; detail: string; value: boolean; onChange: (v: boolean) => void }) {
  const large = useLarge();
  const toggle = (
    <Switch value={value} onValueChange={onChange} accessibilityLabel={label} accessibilityHint={detail}
      trackColor={{ true: C.mark, false: C.s3 }} thumbColor="#FFFFFF" ios_backgroundColor={C.s3} style={{ alignSelf: large ? "flex-start" : "center" }} />
  );
  return (
    <View style={{ flexDirection: "row", alignItems: large ? "flex-start" : "center", gap: 14, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: C.line }}>
      <SetIcon name={icon} />
      <View style={{ flex: 1, gap: large ? 12 : 0 }}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <T w="semibold" size={16} side={118}>{label}</T>
          <T size={13} color={C.muted} side={118}>{detail}</T>
        </View>
        {large ? toggle : null}
      </View>
      {large ? null : toggle}
    </View>
  );
}

export function RoundButton({ icon, label, onPress, style }: { icon: string; label: string; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Press accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={[{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.s2, alignItems: "center", justifyContent: "center" }, style]}>
      <Icon name={icon} size={20} />
    </Press>
  );
}

export function Bar({ pct, height = 8, track = C.s3, fill = C.mark }: { pct: number; height?: number; track?: string; fill?: string }) {
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: track, overflow: "hidden" }}>
      <View style={{ width: `${Math.max(2, Math.min(100, pct))}%`, height, borderRadius: height / 2, backgroundColor: fill }} />
    </View>
  );
}

export function SectionHead({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", columnGap: 10, marginTop: 6 }}>
      <T w="bold" size={18} accessibilityRole="header">{title}</T>
      {action ? <Press onPress={onAction} hitSlop={14} accessibilityRole="button"><T w="semibold" size={14} color={C.tint}>{action}</T></Press> : null}
    </View>
  );
}

/** Une pastille à toucher. `bg` : son fond quand elle n'est pas choisie (plus clair, posée dans une carte). */
export function Chip({ label, on, onPress, bg }: { label: string; on?: boolean; onPress?: () => void; bg?: string }) {
  return (
    <Press accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress}
      // 44 points à toucher, 36 à voir ; plus haut si le téléphone est réglé en grandes lettres (minHeight)
      style={{ minHeight: 44, justifyContent: "center" }}>
      <View style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: on ? C.ink : bg || C.chip, justifyContent: "center" }}>
        <T w="semibold" size={13} color={on ? C.bg : C.ink}>{label}</T>
      </View>
    </Press>
  );
}

/** Des confettis qui jaillissent du centre, pour fêter un défi réussi. Augmente `play` pour les relancer. */
export function Burst({ play, colors = [C.partyYellow, C.party, "#F2645A", "#5B7CF6", "#80CB9E"], spread = 150 }: { play: number; colors?: string[]; spread?: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!play || still()) return;
    t.setValue(0);
    Animated.timing(t, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [play, t]);
  if (!play || still()) return null;
  const N = 18;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: "50%", top: "50%", width: 0, height: 0 }}>
      {Array.from({ length: N }, (_, i) => {
        const ang = (i / N) * Math.PI * 2 + (i % 2) * 0.2, r = spread * (i % 3 === 0 ? 1 : i % 3 === 1 ? 0.75 : 0.55);
        return (
          <Animated.View key={i} style={{
            position: "absolute", left: -3, top: -6, width: 6, height: 12, borderRadius: 2, backgroundColor: colors[i % colors.length],
            opacity: t.interpolate({ inputRange: [0, 0.08, 0.7, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(ang) * r] }) },
              // Un peu de gravité : les confettis retombent en fin de course
              { translateY: t.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, Math.sin(ang) * r * 0.85, Math.sin(ang) * r + 40] }) },
              { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ["0deg", (i % 2 ? 540 : -480) + "deg"] }) },
              { scale: t.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0.4, 1.15, 0.8] }) },
            ],
          }} />
        );
      })}
    </View>
  );
}

export const S = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: "rgba(127,127,127,0.25)" },
});
