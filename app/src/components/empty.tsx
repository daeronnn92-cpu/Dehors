// Quand il n'y a rien à montrer. Empty : une page vide dit ce qui viendra là, et propose la seule chose utile à faire.
// Failed, Partly et MissPill : quelque chose n'est pas venu, avec « Réessayer » (lib/load.ts). Les mêmes partout : on les
// reconnaît d'un coup d'œil, au nuage barré.
import type { ReactNode } from "react";
import { ActivityIndicator, View, type StyleProp, type ViewStyle } from "react-native";
import { openSettings } from "@/lib/ask";
import type { Load } from "@/lib/load";
import { C } from "@/lib/theme";
import { working } from "@/lib/voice";
import { Button, Card, Icon, Press, T, useLarge } from "./ui";

/** Un rond avec son icône, une phrase courte, et un bouton si l'on peut y faire quelque chose. */
export function Empty({ icon, text, action, actionIcon, onAction, children }: { icon: string; text: string; action?: string; actionIcon?: string; onAction?: () => void; children?: ReactNode }) {
  return (
    <View style={{ alignItems: "center", gap: 14, paddingVertical: 24 }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: C.s2, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={32} color={C.tint} />
      </View>
      <T size={17} color={C.ink2} style={{ textAlign: "center", lineHeight: 25, maxWidth: 320 }}>{text}</T>
      {action ? <Button label={action} icon={actionIcon} onPress={onAction} style={{ alignSelf: "stretch", marginTop: 6 }} /> : null}
      {children}
    </View>
  );
}

/** Sous un message qui se règle dans les Réglages de l'iPhone. */
export function SettingsLink({ center }: { center?: boolean }) {
  return (
    <Press onPress={openSettings} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center", alignSelf: center ? "center" : "flex-start" }}>
      <T w="semibold" size={center ? 16 : 15} color={C.tint}>Ouvrir les Réglages</T>
    </Press>
  );
}

const why = (l: Load) => (l.again ? "Toujours pas de réponse. Regarde si le Wi-Fi ou les données cellulaires sont activés." : "Pas de réponse. Vérifie ton réseau et réessaie.");

/** Rien n'est venu, et il n'y a rien d'autre à montrer. */
export function Failed({ load, text }: { load: Load; text?: string }) {
  const large = useLarge();
  return (
    <Card style={{ gap: 14 }}>
      <View style={large ? { gap: 10 } : { flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Icon name="cloudoff" size={24} color={C.ink2} />
        <T size={16} color={C.ink2} style={{ flex: large ? undefined : 1, lineHeight: 23 }}>{text && !load.again ? text : why(load)}</T>
      </View>
      <Button label={load.busy ? "Un instant…" : "Réessayer"} icon="again" onPress={load.retry} busy={load.busy} />
    </Card>
  );
}

/** Ce qu'on voit n'est pas complet, ou pas à jour : une ligne le dit, sans cacher le reste. */
export function Partly({ load, text, style }: { load: Load; text: string; style?: StyleProp<ViewStyle> }) {
  const large = useLarge();
  return (
    <View style={[{ backgroundColor: C.s1, borderRadius: 16, paddingLeft: 14, paddingRight: large ? 14 : 2, paddingTop: large ? 12 : 0 }, large ? null : { flexDirection: "row", alignItems: "center", gap: 10 }, style]}>
      {large ? null : <Icon name="cloudoff" size={19} color={C.muted} />}
      <T size={14} color={C.ink2} style={{ flex: large ? undefined : 1, lineHeight: 20, paddingVertical: large ? 0 : 10 }}>{text}</T>
      <Press onPress={load.retry} disabled={load.busy} accessibilityRole="button" accessibilityState={{ disabled: load.busy }} {...working(load.busy)}
        style={{ minHeight: 44, paddingHorizontal: large ? 0 : 12, justifyContent: "center", alignSelf: large ? "flex-start" : undefined }}>
        {/* La roue prend la place du mot, sans rien faire bouger */}
        <T w="bold" size={15} color={C.tint} style={{ opacity: load.busy ? 0 : 1 }}>Réessayer</T>
        {load.busy ? <ActivityIndicator color={C.tint} style={{ position: "absolute", alignSelf: "center" }} /> : null}
      </Press>
    </View>
  );
}

/** À la place d'une photo qui n'est pas venue. Un toucher la redemande. */
export function MissPill({ load, text, style }: { load: Load; text: string; style?: StyleProp<ViewStyle> }) {
  return (
    <Press onPress={load.retry} disabled={load.busy} accessibilityRole="button" accessibilityLabel={text + ". Réessayer"} accessibilityState={{ disabled: load.busy }} {...working(load.busy)}
      style={[{ minHeight: 44, maxWidth: "88%", borderRadius: 22, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: C.on, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 }, style]}>
      {load.busy ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Icon name="cloudoff" size={18} color="#FFFFFF" />}
      <T size={14} color="#FFFFFF" maxFontSizeMultiplier={1.8} style={{ flexShrink: 1 }}>{text} · <T w="bold" size={14} color="#FFFFFF" maxFontSizeMultiplier={1.8}>Réessayer</T></T>
    </Press>
  );
}
