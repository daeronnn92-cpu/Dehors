// Où tu es : l'autorisation de l'iPhone, expliquée avant d'être demandée, puis la position. Rien ici ne part vers un serveur.
import { GIVE_UP_MS, goodFix, type Access, type Coords, type MissWhy } from "@dehors/core";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import { AppState } from "react-native";
import { onForget } from "./forget";
import { store } from "./store";
import { explain } from "./why";

/** L'explication a déjà été lue. Avec « Autoriser une fois », l'iPhone redemande à chaque ouverture : nous, une seule fois. */
const TOLD_KEY = "dehors_position";
let told = false;
onForget(() => { told = false; });

/* ---------- Ce que l'iPhone permet ---------- */
const access = store<Access | null>(null);

/** Ce que l'iPhone permet en ce moment. Ça peut changer à tout instant, dans les Réglages. */
export async function readAccess(): Promise<Access> {
  const [on, p] = await Promise.all([Location.hasServicesEnabledAsync().catch(() => true), Location.getForegroundPermissionsAsync().catch(() => null)]);
  const vague = p?.ios?.accuracy === "reduced" || p?.android?.accuracy === "coarse";
  const a: Access = !on ? "off" : !p || p.status === "undetermined" ? "ask" : p.status !== "granted" ? "denied" : vague ? "coarse" : "ok";
  access.set(a);
  return a;
}
AppState.addEventListener("change", (s) => { if (s === "active") readAccess(); });
readAccess();

/** Le même, pour les écrans : suivi au retour des Réglages. null : pas encore lu. */
export const useAccess = () => access.useValue();

/** L'iPhone ne dira pas dans quel lieu on est : refusé, coupé, ou position approximative. */
export const noPlace = (a: Access | null) => a === "denied" || a === "off" || a === "coarse";

/** Avant de lire la position : a-t-on le droit ? La première fois, on explique pourquoi, puis l'iPhone demande. null : oui. */
export async function allow(): Promise<MissWhy | null> {
  const a = await readAccess();
  if (a === "ok" || a === "coarse") return null;
  if (a !== "ask") return a;
  if (!told && !(await AsyncStorage.getItem(TOLD_KEY).catch(() => null))) {
    await explain("here");
    AsyncStorage.setItem(TOLD_KEY, "1").catch(() => {});
  }
  told = true;
  await Location.requestForegroundPermissionsAsync().catch(() => null);
  const b = await readAccess();
  return b === "ok" || b === "coarse" ? null : "refused";
}

/* ---------- La position ---------- */
/**
 * Où tu es, maintenant (null : introuvable). On écoute le GPS et on s'arrête dès que c'est assez précis (goodFix) : plus
 * rapide que d'attendre la meilleure position, et sans réseau, il a le temps de trouver ses satellites.
 */
export function findMe(): Promise<Coords | null> {
  const t0 = Date.now(), coarse = access.get() === "coarse";
  let best: Coords | null = null, sub: Location.LocationSubscription | null = null, over = false;
  return new Promise((resolve) => {
    const end = () => {
      if (over) return;
      over = true;
      clearInterval(tick);
      sub?.remove();
      resolve(best);
    };
    const look = () => {
      const ms = Date.now() - t0;
      if ((best && goodFix(best, ms, coarse)) || ms >= GIVE_UP_MS) end();
    };
    const tick = setInterval(look, 400);
    Location.watchPositionAsync({ accuracy: Location.Accuracy.High }, (p) => {
      const acc = p.coords.accuracy;
      // L'iPhone commence souvent par une position d'avant : on était peut-être ailleurs. Approximative, elle change si
      // rarement que celle d'avant est la bonne.
      if (over || acc == null || acc < 0 || (!coarse && Date.now() - p.timestamp > 10000)) return;
      if (!best || acc <= (best.accuracy ?? acc)) best = p.coords;
      look();
    }, end).then((s) => { sub = s; if (over) s.remove(); }, end);
  });
}

/** Pour centrer la carte : la position que l'iPhone a déjà, si elle est toute fraîche ; sinon, il la cherche. */
export async function aroundMe(): Promise<Coords | null> {
  const p = await Location.getLastKnownPositionAsync({ maxAge: 30000, requiredAccuracy: 500 }).catch(() => null);
  return p ? p.coords : findMe();
}
