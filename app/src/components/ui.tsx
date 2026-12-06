// Les briques visuelles de Dehors : texte, icônes, médailles, cartes, boutons, barre de progression.
import { colOf, iconKey, iconSvg, ICONS, type Achievement } from "@dehors/core";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from "react-native";
import { SvgXml } from "react-native-svg";
import { C, F, R } from "@/lib/theme";

/* ---------- Texte ---------- */
type Weight = keyof typeof F;
export function T({ w = "regular", size = 15, color = C.ink, style, ...rest }: TextProps & { w?: Weight; size?: number; color?: string }) {
  return <Text {...rest} style={[{ fontFamily: F[w], fontSize: size, color }, style as StyleProp<TextStyle>]} />;
}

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
  share: '<path d="M12 3v12M7 8l5-5 5 5M5 13v7h14v-7"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  play: '<rect x="3" y="5" width="18" height="14" rx="4"/><path d="M10 9.5v5l4.5-2.5z"/>',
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
  const hidden = a.hidden && !done;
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
export function Card({ children, style, pad = 16 }: { children: ReactNode; style?: StyleProp<ViewStyle>; pad?: number }) {
  return <View style={[{ backgroundColor: C.s1, borderRadius: R.card, padding: pad }, style]}>{children}</View>;
}

/** Bouton qui s'enfonce légèrement sous le doigt, avec un petit retour haptique. */
export function Press({ children, style, haptic = true, onPress, ...rest }: PressableProps & { style?: StyleProp<ViewStyle>; haptic?: boolean }) {
  return (
    <Pressable
      {...rest}
      onPress={(e) => { if (haptic) Haptics.selectionAsync().catch(() => {}); onPress?.(e); }}
      style={({ pressed }) => [style, { opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      {children}
    </Pressable>
  );
}

export function Button({ label, icon, onPress, kind = "primary", style, disabled, big }: {
  label: string; icon?: string; onPress?: () => void; kind?: "primary" | "dark"; style?: StyleProp<ViewStyle>; disabled?: boolean; big?: boolean;
}) {
  const primary = kind === "primary";
  return (
    <Press accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={[{ height: big ? 64 : 50, borderRadius: big ? 20 : 16, backgroundColor: primary ? C.lemon : C.s2, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 16, opacity: disabled ? 0.5 : 1 }, style]}>
      {icon ? <Icon name={icon} size={big ? 22 : 20} color={primary ? C.on : C.ink} stroke={2.2} /> : null}
      <T w="bold" size={big ? 18 : 15} color={primary ? C.on : C.ink}>{label}</T>
    </Press>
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

export function Bar({ pct, height = 8, track = C.s3, fill = C.lemon }: { pct: number; height?: number; track?: string; fill?: string }) {
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: track, overflow: "hidden" }}>
      <View style={{ width: `${Math.max(2, Math.min(100, pct))}%`, height, borderRadius: height / 2, backgroundColor: fill }} />
    </View>
  );
}

export function SectionHead({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: 6 }}>
      <T w="bold" size={18} accessibilityRole="header">{title}</T>
      {action ? <Press onPress={onAction} hitSlop={10}><T w="semibold" size={14} color={C.lemon}>{action}</T></Press> : null}
    </View>
  );
}

/** Une pastille à toucher. `bg` : son fond quand elle n'est pas choisie (plus clair, posée dans une carte). */
export function Chip({ label, on, onPress, bg = "rgba(18,18,18,0.96)" }: { label: string; on?: boolean; onPress?: () => void; bg?: string }) {
  return (
    <Press accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress}
      style={{ height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: on ? C.ink : bg, justifyContent: "center" }}>
      <T w="semibold" size={13} color={on ? C.on : C.ink}>{label}</T>
    </Press>
  );
}

/**
 * Un bouton à maintenir : le jaune se remplit sous le doigt, puis c'est validé, avec un retour haptique.
 * Pour valider sur l'honneur sans le faire par erreur. VoiceOver le valide d'un double toucher.
 */
export function HoldButton({ label, holding = "Garde le doigt…", onDone, disabled, ms = 850, style, base = "rgba(10,10,10,0.9)", fill = C.lemon }: {
  label: string; holding?: string; onDone: () => void; disabled?: boolean; ms?: number; style?: StyleProp<ViewStyle>;
  /** Le fond du bouton, puis la couleur qui le remplit sous le doigt (claire : le texte passe en noir). */
  base?: string; fill?: string;
}) {
  const [w, setW] = useState(0);
  const [on, setOn] = useState(false);
  const [p] = useState(() => new Animated.Value(0));
  const run = useRef<Animated.CompositeAnimation | null>(null);
  const start = () => {
    if (disabled) return;
    setOn(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    run.current = Animated.timing(p, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    run.current.start(({ finished }) => {
      if (!finished) return;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setOn(false);
      p.setValue(0);
      onDone();
    });
  };
  const stop = () => {
    run.current?.stop();
    setOn(false);
    Animated.timing(p, { toValue: 0, duration: 160, useNativeDriver: true }).start();
  };
  const content = (color: string) => (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, width: w || undefined, height: "100%" }}>
      <Icon name="check" size={20} color={color} stroke={2.6} />
      <T w="bold" size={16} color={color} numberOfLines={1}>{on ? holding : label}</T>
    </View>
  );
  return (
    <Pressable onPressIn={start} onPressOut={stop} disabled={disabled} onLayout={(e) => setW(e.nativeEvent.layout.width)}
      accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Garde le doigt appuyé pour valider" accessibilityState={{ disabled }}
      accessibilityActions={[{ name: "activate" }]} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === "activate" && !disabled) onDone(); }}
      style={[{ height: 58, borderRadius: 18, backgroundColor: base, overflow: "hidden", opacity: disabled ? 0.55 : 1 }, style]}>
      {content(C.ink)}
      {/* Le jaune qui avance, avec le même texte en noir dessus */}
      <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: w, overflow: "hidden", backgroundColor: fill,
        transform: [{ translateX: p.interpolate({ inputRange: [0, 1], outputRange: [-w, 0] }) }] }}>
        <Animated.View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: w, transform: [{ translateX: p.interpolate({ inputRange: [0, 1], outputRange: [w, 0] }) }] }}>
          {content(C.on)}
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

/** Des confettis qui jaillissent du centre, pour fêter un défi réussi. Augmente `play` pour les relancer. */
export function Burst({ play, colors = [C.lemon, "#FFFFFF", "#F2645A", "#5B7CF6", "#80CB9E"], spread = 150 }: { play: number; colors?: string[]; spread?: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!play) return;
    t.setValue(0);
    Animated.timing(t, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [play, t]);
  if (!play) return null;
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
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: "rgba(255,255,255,0.12)" },
});
