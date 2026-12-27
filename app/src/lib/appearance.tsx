// L'apparence choisie dans le profil : Auto (comme le téléphone), Clair ou Sombre. Gardée sur le téléphone.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Appearance, Platform, useColorScheme } from "react-native";
import type { Scheme } from "./theme";

export type Mode = "auto" | "light" | "dark";
const KEY = "dehors_theme";

const Ctx = createContext<{ mode: Mode; scheme: Scheme; setMode: (m: Mode) => void }>({ mode: "auto", scheme: "dark", setMode: () => {} });
export const useAppearance = () => useContext(Ctx);

/** ready : le choix est relu (on attend avant de dessiner, pour ne pas clignoter). */
export function AppearanceProvider({ children }: { children: (ready: boolean, scheme: Scheme) => ReactNode }) {
  const sys = useColorScheme();
  const [mode, setM] = useState<Mode | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => setM(v === "light" || v === "dark" ? v : "auto")).catch(() => setM("auto"));
  }, []);
  // L'heure en haut, la barre d'onglets, les alertes et le clavier sont dessinés par l'iPhone : ils suivent aussi ce choix
  useEffect(() => { if (mode && Platform.OS !== "web") Appearance.setColorScheme(mode); }, [mode]);
  const m = mode || "auto";
  const scheme: Scheme = m === "auto" ? (sys === "light" ? "light" : "dark") : m;
  const setMode = (v: Mode) => { setM(v); AsyncStorage.setItem(KEY, v).catch(() => {}); };
  return <Ctx.Provider value={{ mode: m, scheme, setMode }}>{children(mode !== null, scheme)}</Ctx.Provider>;
}
