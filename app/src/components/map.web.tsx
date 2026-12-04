// Sur le web, react-native-maps ne fonctionne pas : un simple encadré remplace la carte,
// pour que le reste de l'app (accueil, hauts faits, fiches, profil) s'ouvre dans un navigateur.
import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Icon, T } from "@/components/ui";
import { C } from "@/lib/theme";

export type Region = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };

export default function MapView({ style }: { style?: StyleProp<ViewStyle>; children?: ReactNode; [prop: string]: unknown }) {
  return (
    <View style={[{ backgroundColor: C.s1, alignItems: "center", justifyContent: "center", gap: 8, padding: 20 }, style]}>
      <Icon name="navigate" size={28} color={C.muted} />
      <T size={14} color={C.muted} style={{ textAlign: "center" }}>La carte s&apos;affiche dans l&apos;app iPhone.</T>
    </View>
  );
}

/** Les repères ne s'affichent pas sans carte. */
export function Marker(_props: Record<string, unknown>) {
  return null;
}
