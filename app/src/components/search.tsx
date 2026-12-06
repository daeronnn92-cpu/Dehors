// La recherche en bas de l'écran, à portée de pouce : elle remonte au-dessus du clavier, et une croix efface et referme le clavier.
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Animated, Easing, Keyboard, Platform, TextInput, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C, F } from "@/lib/theme";
import { Icon, Press } from "./ui";

/** Hauteur, au-dessus de la zone sûre du bas, qui laisse passer la barre d'onglets. */
export const DOCK = 64;
/** Hauteur de la barre de recherche. */
export const BAR_H = 52;
/** Fond des éléments qui flottent sur la carte ou la liste. */
export const FLOAT = "rgba(30,30,29,0.97)";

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
  const insets = useSafeAreaInsets();
  const { h, d } = useKeyboard();
  const base = insets.bottom + DOCK;
  const [y] = useState(() => new Animated.Value(0));
  useEffect(() => {
    // La courbe du clavier d'iOS, pour monter en même temps que lui
    Animated.timing(y, { toValue: h ? -Math.max(0, h + 10 - base) : 0, duration: d, easing: Easing.bezier(0.17, 0.59, 0.4, 0.77), useNativeDriver: true }).start();
  }, [h, d, base, y]);
  return (
    <Animated.View pointerEvents="box-none" style={[{ position: "absolute", left: 0, right: 0, bottom: base, transform: [{ translateY: y }] }, style]}>
      {children}
    </Animated.View>
  );
}

/** Le champ de recherche : la loupe, le texte, et la croix (visible pendant la frappe) qui efface et ferme le clavier. */
export function SearchField({ value, onChangeText, placeholder, label, onFocus, onBlur, style }: {
  value: string; onChangeText: (t: string) => void; placeholder: string; label: string; onFocus?: () => void; onBlur?: () => void; style?: StyleProp<ViewStyle>;
}) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focus, setFocus] = useState(false);
  const close = () => { onChangeText(""); input.current?.blur(); Keyboard.dismiss(); };
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: 10, height: BAR_H, borderRadius: BAR_H / 2, backgroundColor: FLOAT, paddingLeft: 16, paddingRight: 8,
      borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", shadowColor: "#000", shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } }, style]}>
      <Icon name="search" size={20} color={C.muted} />
      <TextInput ref={input} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={C.faint} accessibilityLabel={label}
        returnKeyType="search" autoCorrect={false} keyboardAppearance="dark" onFocus={() => { setFocus(true); onFocus?.(); }} onBlur={() => { setFocus(false); onBlur?.(); }}
        style={{ flex: 1, color: C.ink, fontFamily: F.medium, fontSize: 16, height: BAR_H }} />
      {focus || value ? (
        <Press onPress={close} accessibilityRole="button" accessibilityLabel="Effacer et fermer le clavier" hitSlop={10}
          style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: C.s3, alignItems: "center", justifyContent: "center" }}>
          <Icon name="close" size={15} color={C.ink} stroke={2.6} />
        </Press>
      ) : null}
    </View>
  );
}
