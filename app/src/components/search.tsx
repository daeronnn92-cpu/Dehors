// La recherche : en bas de l'écran sur la carte (elle remonte au-dessus du clavier), en haut de la page dans les hauts faits.
// Dans les deux cas, une croix efface la recherche et referme le clavier.
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Animated, Easing, Keyboard, Platform, TextInput, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useEdges } from "@/lib/edges";
import { C, F } from "@/lib/theme";
import { Icon, Press } from "./ui";

/** La place à laisser sous un bloc posé en bas de l'écran : celle de la barre d'onglets. L'iPhone pliant la met sur le côté : il
 *  ne reste que celle de « Plans » et de ses mentions légales, qu'Apple demande de laisser visibles. */
export const useDock = () => { const { bottom, right } = useSafeAreaInsets(); return bottom + (right ? 30 : 64); };
/** Hauteur de la barre de recherche. */
export const BAR_H = 52;

/** La hauteur du clavier (0 quand il est fermé) et la durée de son animation. */
export function useKeyboard() {
  const [kb, setKb] = useState({ h: 0, d: 250 });
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", (e) => setKb({ h: e.endCoordinates.height, d: e.duration || 250 }));
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", (e) => setKb({ h: 0, d: e.duration || 250 }));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return kb;
}

/** Un bloc posé en bas de l'écran, juste au-dessus de la barre d'onglets, qui remonte avec le clavier. */
export function Dock({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { sides } = useEdges(12);
  const { h, d } = useKeyboard();
  const base = useDock();
  const [y] = useState(() => new Animated.Value(0));
  useEffect(() => {
    // La courbe du clavier d'iOS, pour monter en même temps que lui
    Animated.timing(y, { toValue: h ? -Math.max(0, h + 10 - base) : 0, duration: d, easing: Easing.bezier(0.17, 0.59, 0.4, 0.77), useNativeDriver: true }).start();
  }, [h, d, base, y]);
  return (
    <Animated.View pointerEvents="box-none" style={[{ position: "absolute", left: 0, right: 0, bottom: base, ...sides, transform: [{ translateY: y }] }, style]}>
      {children}
    </Animated.View>
  );
}

/** Le dernier « Chercher » déjà servi : quand l'app se redessine en entier (thème, couleur), le clavier ne doit pas revenir. */
let woken = "";

/** Le champ de recherche : la loupe, le texte, et la croix (visible pendant la frappe) qui efface et ferme le clavier. */
export function SearchField({ value, onChangeText, placeholder, label, onFocus, onBlur, style, inline, wake }: {
  value: string; onChangeText: (t: string) => void; placeholder: string; label: string; onFocus?: () => void; onBlur?: () => void; style?: StyleProp<ViewStyle>;
  /** Posé dans la page (en haut d'une liste) plutôt que flottant : fond plus clair, bord jaune pendant la frappe. */
  inline?: boolean;
  /** Quand il change, le curseur vient dans le champ : on arrive d'un bouton « Chercher ». */
  wake?: string;
}) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focus, setFocus] = useState(false);
  const close = () => { onChangeText(""); input.current?.blur(); Keyboard.dismiss(); };
  useEffect(() => {
    if (!wake || wake === woken) return;
    const t = setTimeout(() => { woken = wake; input.current?.focus(); }, 250); // le temps que l'onglet s'affiche
    return () => clearTimeout(t);
  }, [wake]);
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: 10, paddingRight: 8 }, inline
      ? { height: 50, borderRadius: 16, backgroundColor: C.s2, paddingLeft: 14, borderWidth: 1.5, borderColor: focus ? C.mark : C.line2 }
      : { height: BAR_H, borderRadius: BAR_H / 2, backgroundColor: C.float, paddingLeft: 16, borderWidth: 1, borderColor: C.line2,
        shadowColor: "#000", shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } }, style]}>
      <Icon name="search" size={20} color={inline ? C.tint : C.muted} />
      <TextInput ref={input} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={C.faint} accessibilityLabel={label}
        maxFontSizeMultiplier={1.9} returnKeyType="search" autoCorrect={false} onFocus={() => { setFocus(true); onFocus?.(); }} onBlur={() => { setFocus(false); onBlur?.(); }}
        style={{ flex: 1, alignSelf: "stretch", color: C.ink, fontFamily: F.medium, fontSize: 16 }} />
      {focus || value ? (
        <Press onPress={close} accessibilityRole="button" accessibilityLabel="Effacer et fermer le clavier" hitSlop={10}
          style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: C.s3, alignItems: "center", justifyContent: "center" }}>
          <Icon name="close" size={15} color={C.ink} stroke={2.6} />
        </Press>
      ) : null}
    </View>
  );
}
