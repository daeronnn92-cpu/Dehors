// La carte d'un haut fait gagné, qui monte du bas de l'écran : quand tu l'as eu, comment il a été validé, ses points,
// et combien de joueurs l'ont (sa rareté). Ouverte depuis « Tes derniers hauts faits », sur l'accueil.
import { colOf, howWon, iconKey, proven, rarity, TIER_NAME, wonWhen } from "@dehors/core";
import { useEffect, useState } from "react";
import { Animated, Easing, Image, Modal, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useGame } from "@/lib/game";
import { souvenirUri, useSouvenirs } from "@/lib/photo";
import { useRarity } from "@/lib/rarity";
import { still } from "@/lib/motion";
import { holdOffer } from "@/lib/offer";
import { C } from "@/lib/theme";
import { openFiche } from "./rows";
import { Button, Glyph, Icon, Press, T } from "./ui";

function Info({ icon, text, sub, last }: { icon: string; text: string; sub?: string; last?: boolean }) {
  return (
    <View accessible accessibilityLabel={text + (sub ? ". " + sub : "")}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: C.s3, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={19} color={C.tint} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <T w="semibold" size={15} style={{ lineHeight: 20 }}>{text}</T>
        {sub ? <T size={13} color={C.muted}>{sub}</T> : null}
      </View>
    </View>
  );
}

function Pill({ label, bg, color = C.ink }: { label: string; bg: string; color?: string }) {
  return (
    <View style={{ minHeight: 30, paddingHorizontal: 12, borderRadius: 15, backgroundColor: bg, justifyContent: "center" }}>
      <T w="bold" size={13} color={color}>{label}</T>
    </View>
  );
}

/** id : le haut fait à montrer (null : fermé). */
export function AchSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { S, byId, ctx, youtube } = useGame();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const souvenirs = useSouvenirs();
  const counts = useRarity(id ? [id] : []);
  const [y] = useState(() => new Animated.Value(700));
  const [pop] = useState(() => new Animated.Value(0.6));
  const a = id ? byId[id] : undefined;
  const u = id ? S.unlocked[id] : undefined;

  useEffect(() => (id ? holdOffer() : undefined), [id]);
  // La carte monte du bas, puis la médaille grossit un peu
  useEffect(() => {
    if (!id) return;
    if (still()) { y.setValue(0); pop.setValue(1); return; }
    y.setValue(700);
    pop.setValue(0.6);
    Animated.parallel([
      Animated.timing(y, { toValue: 0, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.sequence([Animated.delay(140), Animated.spring(pop, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true })]),
    ]).start();
  }, [id, y, pop]);

  if (!a || !u) return null;
  const col = colOf(a)[0];
  const how = howWon(a, S, byId, youtube ? youtube.best : 0);
  const onBoard = proven(a, byId, youtube ? youtube.best : 0);
  const r = counts ? rarity(counts.n[a.id] ?? 0, counts.total, true) : null;
  const photo = souvenirUri(Object.values(souvenirs).find((s) => s.id === a.id));
  const fiche = () => { onClose(); setTimeout(() => openFiche(a.id), 250); };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Fermer" style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.62)" }} />
      <Animated.View accessibilityViewIsModal
        style={{ position: "absolute", left: 0, right: 0, bottom: 0, maxHeight: height * 0.9, backgroundColor: C.s1, borderTopLeftRadius: 30, borderTopRightRadius: 30, transform: [{ translateY: y }] }}>
        <ScrollView bounces={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: insets.bottom + 16, gap: 16 }}>
          <View style={{ alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: C.s3 }} />
          <Press onPress={onClose} accessibilityRole="button" accessibilityLabel="Fermer" hitSlop={8}
            style={{ position: "absolute", top: 14, right: 16, width: 34, height: 34, borderRadius: 17, backgroundColor: C.s2, alignItems: "center", justifyContent: "center", zIndex: 2 }}>
            <Icon name="close" size={17} color={C.ink} stroke={2.4} />
          </Press>

          <View style={{ alignItems: "center", gap: 10, paddingTop: 6 }}>
            <Animated.View style={{ width: 124, height: 124, borderRadius: 62, backgroundColor: col + "2E", alignItems: "center", justifyContent: "center", transform: [{ scale: pop }] }}>
              <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: col, alignItems: "center", justifyContent: "center" }}>
                <Glyph name={iconKey(a)} size={50} bg={col} />
              </View>
            </Animated.View>
            <T w="black" size={26} style={{ textAlign: "center", letterSpacing: -0.4, lineHeight: 30 }} accessibilityRole="header">{a.title}</T>
            <T size={16} color={C.muted} style={{ textAlign: "center", lineHeight: 23 }}>{a.desc}</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, marginTop: 2 }}>
              <Pill label={"+" + a.pts + " pts"} bg={col} color={C.on} />
              {a.tier ? <Pill label={TIER_NAME[a.tier]} bg={C.s2} /> : null}
              {r && r.tag ? <Pill label={r.tag} bg={C.lemon} color={C.on} /> : null}
            </View>
          </View>

          <View style={{ backgroundColor: C.s2, borderRadius: 22, paddingHorizontal: 14 }}>
            <Info icon="calendar" text={wonWhen(u.at, ctx.now)} />
            <Info icon={how.icon} text={how.text} />
            <Info icon="people" text={r ? r.line : "On compte les joueurs…"} sub={r ? r.detail : undefined} />
            <Info icon="trophy" text={onBoard ? "Compte au classement" : "Compte pour ton rang"} sub={onBoard ? undefined : "Au classement, seuls les hauts faits prouvés comptent"} last />
          </View>

          {photo ? <Image source={{ uri: photo }} style={{ width: "100%", height: 200, borderRadius: 22, backgroundColor: C.s2 }} resizeMode="cover" accessibilityLabel="Ta photo du défi" /> : null}

          <Button kind="dark" label="Voir la fiche" onPress={fiche} />
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}
