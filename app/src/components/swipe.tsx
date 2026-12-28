// Glisser une ligne vers la gauche fait apparaître « Supprimer », en rouge avec une corbeille, comme dans les apps de
// l'iPhone. Un toucher sur le rouge supprime la ligne. (react-native-gesture-handler, racine dans _layout.tsx)
import * as Haptics from "expo-haptics";
import { createContext, useContext, useMemo, useRef, type ReactNode } from "react";
import { Pressable } from "react-native";
import Swipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import { C } from "@/lib/theme";
import { Icon, T, useLarge } from "./ui";

const Swiped = createContext<() => boolean>(() => false);
/** Vrai pendant un glissement et juste après : le toucher qui le termine ne doit ni ouvrir ni cocher la ligne. */
export const useSwiped = () => useContext(Swiped);

export function SwipeToDelete({ children, onDelete, bg = C.s1 }: { children: ReactNode; onDelete: () => void; bg?: string }) {
  const drag = useRef({ on: false, end: 0 });
  const w = useLarge() ? 168 : 104; // la place du mot « Supprimer »
  const swiped = useMemo(() => () => drag.current.on || Date.now() - drag.current.end < 400, []);
  const start = () => { drag.current.on = true; };
  const stop = () => { drag.current = { on: false, end: Date.now() }; };
  return (
    <Swipeable friction={1.4} rightThreshold={44} overshootRight={false}
      onSwipeableOpenStartDrag={start} onSwipeableCloseStartDrag={start} onSwipeableWillClose={stop}
      onSwipeableWillOpen={() => { stop(); Haptics.selectionAsync().catch(() => {}); }}
      // La ligne a un fond : sans lui, le rouge se verrait à travers
      childrenContainerStyle={{ backgroundColor: bg }}
      renderRightActions={() => (
        // Pas de close() avant : la ligne disparaît, et la refermer après coup réveillait un geste déjà retiré (erreur « No handler for tag »)
        <Pressable onPress={() => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); onDelete(); }}
          // Caché pour VoiceOver : la ligne elle-même a l'action « Supprimer » (accessibilityActions)
          accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={{ width: w, backgroundColor: C.danger, alignItems: "center", justifyContent: "center", gap: 4 }}>
          <Icon name="trash" size={22} color="#FFFFFF" stroke={2.2} />
          <T w="semibold" size={13} color="#FFFFFF" room={w - 12}>Supprimer</T>
        </Pressable>
      )}>
      <Swiped.Provider value={swiped}>{children}</Swiped.Provider>
    </Swipeable>
  );
}
