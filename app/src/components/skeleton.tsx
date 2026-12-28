// Les squelettes : des blocs à la forme de ce qui arrive, qui respirent doucement. On voit tout de suite la page, et rien
// ne saute quand le contenu se pose. Un seul battement pour tous (une animation, pas une par bloc) ; immobile si
// « Réduire les animations » est activé sur l'iPhone.
import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Image, View, type DimensionValue, type StyleProp, type ViewStyle } from "react-native";
import { MissPill } from "@/components/empty";
import { Card } from "@/components/ui";
import { useLoad } from "@/lib/load";
import { C } from "@/lib/theme";

const beat = new Animated.Value(1);
let users = 0, loop: Animated.CompositeAnimation | null = null;
function useBeat() {
  useEffect(() => {
    users++;
    if (users === 1)
      AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((still) => {
        if (still || !users || loop) return;
        const to = (v: number) => Animated.timing(beat, { toValue: v, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
        loop = Animated.loop(Animated.sequence([to(0.45), to(1)]));
        loop.start();
      });
    return () => {
      users--;
      if (!users && loop) { loop.stop(); loop = null; beat.setValue(1); }
    };
  }, []);
}

/** Un bloc : une ligne de texte, un rond, une image. */
export function Bone({ w = "100%", h = 14, r = 7, style }: { w?: DimensionValue; h?: DimensionValue; r?: number; style?: StyleProp<ViewStyle> }) {
  useBeat();
  return <Animated.View style={[{ width: w, height: h, borderRadius: r, backgroundColor: C.s3, opacity: beat }, style]} />;
}

/** Ce que VoiceOver lit à la place des blocs. */
function Wait({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View accessible accessibilityLabel="Chargement" accessibilityState={{ busy: true }} style={style}>{children}</View>;
}

const WIDTHS: DimensionValue[] = ["62%", "48%", "70%", "54%", "66%", "44%"];

/** Des lignes de haut fait : la médaille, le titre et sa phrase. */
export function SkelRows({ n = 6 }: { n?: number }) {
  return (
    <Wait style={{ gap: 26, paddingTop: 12 }}>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <Bone w={44} h={44} r={22} />
          <View style={{ flex: 1, gap: 8 }}><Bone w={WIDTHS[i % 6]} h={15} /><Bone w={WIDTHS[(i + 3) % 6]} h={11} /></View>
        </View>
      ))}
    </Wait>
  );
}

/** Les lignes du classement. */
export function SkelBoard({ n = 8 }: { n?: number }) {
  return (
    <Wait style={{ gap: 8 }}>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 18, backgroundColor: C.s1 }}>
          <View style={{ width: 26, alignItems: "center" }}><Bone w={14} h={14} /></View>
          <Bone w={42} h={42} r={21} />
          <View style={{ flex: 1, gap: 7 }}><Bone w={WIDTHS[i % 6]} h={15} /><Bone w="40%" h={10} /></View>
          <Bone w={48} h={14} />
        </View>
      ))}
    </Wait>
  );
}

/** La carte du défi du jour, pendant que Dehors regarde ce qu'il y a autour de toi. */
export function SkelDaily() {
  return (
    <Wait>
      <Card style={{ gap: 14 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Bone w={110} h={18} /><Bone w={70} h={18} /></View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <Bone w={60} h={60} r={18} />
          <View style={{ flex: 1, gap: 9 }}><Bone w="78%" h={20} /><Bone w="92%" h={13} /><Bone w="46%" h={18} /></View>
        </View>
        <Bone h={50} r={16} />
      </Card>
    </Wait>
  );
}

/** Une collection : sa carte, ses filtres et ses lignes. */
export function SkelCollection() {
  return (
    <View style={{ gap: 18 }}>
      <Wait>
        <Card style={{ gap: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <Bone w={60} h={60} r={30} />
            <View style={{ flex: 1, gap: 8 }}><Bone w="42%" h={12} /><Bone w="64%" h={19} /><Bone w="36%" h={12} /></View>
          </View>
          <Bone h={8} r={4} />
        </Card>
      </Wait>
      <Wait style={{ flexDirection: "row", gap: 8 }}><Bone w={86} h={38} r={19} /><Bone w={128} h={38} r={19} /><Bone w={104} h={38} r={19} /></Wait>
      <SkelRows />
    </View>
  );
}

/** Un paragraphe. */
export function SkelText({ n = 4 }: { n?: number }) {
  return <Wait style={{ gap: 10 }}>{Array.from({ length: n }, (_, i) => <Bone key={i} w={i === n - 1 ? "55%" : i % 2 ? "94%" : "100%"} h={13} />)}</Wait>;
}

/** Une photo qui se pose en fondu sur son bloc. Si elle ne vient pas, il le dit et la redemande. */
export function FadePhoto({ uri, w, h, label }: { uri: string; w: number; h: number; label: string }) {
  const [on, setOn] = useState(false);
  const [lost, setLost] = useState(false), [times, setTimes] = useState(0);
  const [op] = useState(() => new Animated.Value(0));
  const show = () => { setOn(true); Animated.timing(op, { toValue: 1, duration: 220, useNativeDriver: true }).start(); };
  if (lost) return <LostPhoto uri={uri} w={w} h={h} dead={times > 3} onBack={() => setLost(false)} />;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: w, height: h, backgroundColor: C.s1 }}>
      {on ? null : <Bone w={w} h={h} r={0} style={{ position: "absolute" }} />}
      <Animated.View style={{ opacity: op }}>
        <Image source={{ uri }} style={{ width: w, height: h }} onLoad={show} onError={() => { setLost(true); setTimes((n) => n + 1); }} accessibilityIgnoresInvertColors />
      </Animated.View>
    </View>
  );
}

/** On la redemande tout de suite une fois, en silence ; si ça ne suffit pas, le bouton apparaît. dead : elle arrive, mais ne
 *  s'affiche jamais (fichier abîmé) ; on arrête de la redemander en boucle. */
function LostPhoto({ uri, w, h, dead, onBack }: { uri: string; w: number; h: number; dead: boolean; onBack: () => void }) {
  const load = useLoad(async () => { if (dead) return false; await Image.prefetch(uri); onBack(); return true; }, uri);
  return (
    <View style={{ width: w, height: h, backgroundColor: C.s1, alignItems: "center", justifyContent: "center" }}>
      {load.miss ? <MissPill load={load} text="Photo pas chargée" /> : <Bone w={w} h={h} r={0} />}
    </View>
  );
}
