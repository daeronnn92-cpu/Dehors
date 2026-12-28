// La carte d'un haut fait gagné, qui monte du bas de l'écran : quand tu l'as eu, comment il a été validé, ses points,
// et combien de joueurs l'ont (sa rareté). Ouverte depuis « Tes derniers hauts faits », sur l'accueil.
import { colOf, howWon, iconKey, proven, rarity, TIER_NAME, wonWhen } from "@dehors/core";
import { useEffect, useState } from "react";
import { Animated, Image, useWindowDimensions, View } from "react-native";
import { useGame } from "@/lib/game";
import { souvenirUri, useSouvenirs } from "@/lib/photo";
import { useRarity } from "@/lib/rarity";
import { still } from "@/lib/motion";
import { C } from "@/lib/theme";
import { Bottom } from "./bottom";
import { openFiche } from "./rows";
import { Button, Glyph, Icon, T } from "./ui";

function Info({ icon, text, sub, last }: { icon: string; text: string; sub?: string; last?: boolean }) {
  return (
    <View accessible accessibilityLabel={text + (sub ? ". " + sub : "")}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: C.s3, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={19} color={C.tint} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <T w="semibold" size={15} side={116} style={{ lineHeight: 20 }}>{text}</T>
        {sub ? <T size={13} color={C.muted} side={116}>{sub}</T> : null}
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
  const souvenirs = useSouvenirs();
  const counts = useRarity(id ? [id] : []);
  const m = useWindowDimensions().height < 750 ? 64 : 96; // la médaille : plus petite sur un petit iPhone, pour que tout tienne
  const [pop] = useState(() => new Animated.Value(0.6));
  const a = id ? byId[id] : undefined;
  const u = id ? S.unlocked[id] : undefined;

  // La carte monte du bas (Bottom), puis la médaille grossit un peu
  useEffect(() => {
    if (!id) return;
    if (still()) { pop.setValue(1); return; }
    pop.setValue(0.6);
    Animated.sequence([Animated.delay(140), Animated.spring(pop, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true })]).start();
  }, [id, pop]);

  if (!a || !u) return null;
  const col = colOf(a)[0];
  const how = howWon(a, S, byId, youtube ? youtube.best : 0);
  const onBoard = proven(a, byId, youtube ? youtube.best : 0);
  const r = counts ? rarity(counts.n[a.id] ?? 0, counts.total, true) : null;
  const photo = souvenirUri(Object.values(souvenirs).find((s) => s.id === a.id));
  const fiche = () => { onClose(); setTimeout(() => openFiche(a.id), 250); };

  return (
    <Bottom onClose={onClose} footer={<Button kind="dark" label="Voir la fiche" onPress={fiche} />}>
      <View style={{ alignItems: "center", gap: 10, paddingTop: 6 }}>
        <Animated.View style={{ width: m * 1.3, height: m * 1.3, borderRadius: m, backgroundColor: col + "2E", alignItems: "center", justifyContent: "center", transform: [{ scale: pop }] }}>
          <View style={{ width: m, height: m, borderRadius: m / 2, backgroundColor: col, alignItems: "center", justifyContent: "center" }}>
            <Glyph name={iconKey(a)} size={m * 0.52} bg={col} />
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
    </Bottom>
  );
}
