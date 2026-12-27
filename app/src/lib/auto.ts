// La validation automatique, pour qui autorise la localisation « Toujours » : l'iPhone surveille lui-même les lieux à
// débloquer autour de toi (20 zones au plus) et réveille Dehors quand tu arrives, même app fermée. Pas de GPS allumé en
// continu. Les règles sont dans @dehors/core (arrive.ts), les mêmes que « Je suis là ».
//
// App fermée, il n'y a pas d'écran : l'arrivée est notée dans une file (dehors_arrivees), une notification prévient, et
// game.tsx rejoue la file à l'ouverture. Lui seul écrit la progression. Rien de tout cela ne part vers un serveur.
//
// Ce fichier est chargé par index.js, avant tout écran : la tâche doit exister dès que l'iPhone réveille l'app.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { arrivalAt, arrivalNote, loadState, replayArrivals, STORAGE_KEY, WATCH_ZONE, watchRegions, type Arrival, type Coords, type State } from "@dehors/core";
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import { AppState, Platform } from "react-native";
import { spotsAround } from "./spots";

const TASK = "dehors-arrivee";
const PREF_KEY = "dehors_auto";
const QUEUE_KEY = "dehors_arrivees";
const POS_KEY = "dehors_alentours";

/** "on" : ça marche ; "off" : refusé ou coupé ; null : pas encore proposé. */
export type AutoPref = "on" | "off" | null;
/** Pas dans Expo Go, qui n'a pas le droit de suivre la position app fermée. */
export const autoAvailable = Platform.OS === "ios" && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

const always = async () => (await Location.getBackgroundPermissionsAsync().catch(() => null))?.status === "granted";

/** Le choix du joueur, et l'autorisation du moment : elle peut changer à tout instant dans les Réglages. */
export async function loadAuto(): Promise<AutoPref> {
  if (!autoAvailable) return null;
  const v = await AsyncStorage.getItem(PREF_KEY).catch(() => null);
  if (v === "off") return "off";
  return (await always()) ? "on" : v === "on" ? "off" : null;
}

/** Demande « Toujours » à l'iPhone. Renvoie false si c'est refusé ; accordé plus tard dans les Réglages, ça s'active seul. */
export async function enableAuto(): Promise<boolean> {
  await AsyncStorage.setItem(PREF_KEY, "on").catch(() => {});
  const p = await Location.requestForegroundPermissionsAsync();
  if (p.status !== "granted") return false;
  if (!(await always())) await Location.requestBackgroundPermissionsAsync().catch(() => null);
  if (!(await always())) return false;
  const n = await Notifications.getPermissionsAsync().catch(() => null);
  if (n && n.status !== "granted" && n.canAskAgain) await Notifications.requestPermissionsAsync().catch(() => null);
  return true;
}

async function stopWatching() {
  watched = "";
  if (await TaskManager.isTaskRegisteredAsync(TASK).catch(() => false)) await Location.stopGeofencingAsync(TASK).catch(() => {});
}

export async function disableAuto(): Promise<void> {
  await AsyncStorage.setItem(PREF_KEY, "off").catch(() => {});
  await inTurn(stopWatching);
}

/* ---------- Une chose à la fois : arrivées, file et surveillance se suivent ---------- */
let last: Promise<unknown> = Promise.resolve();
function inTurn<T>(f: () => Promise<T>): Promise<T> {
  const p = last.then(f, f);
  last = p.catch(() => {});
  return p;
}

/* ---------- La file des arrivées ---------- */
async function readQueue(): Promise<Arrival[]> {
  try {
    const q = JSON.parse((await AsyncStorage.getItem(QUEUE_KEY)) || "[]");
    return Array.isArray(q) ? q.filter((x) => x && isFinite(x.at) && x.c && isFinite(x.c.latitude) && isFinite(x.c.longitude)) : [];
  } catch { return []; }
}
/** Rejoue les arrivées en attente (play les met dans la progression et l'enregistre), puis vide la file. */
export function takeArrivals(play: (list: Arrival[]) => Promise<void>): Promise<void> {
  return inTurn(async () => {
    const q = await readQueue();
    if (!q.length) return;
    await play(q);
    await AsyncStorage.removeItem(QUEUE_KEY);
  });
}
/** À la déconnexion : plus rien à surveiller, et rien ne doit passer au compte suivant. */
export function clearArrivals(): Promise<void> {
  return inTurn(async () => { await stopWatching(); await AsyncStorage.multiRemove([QUEUE_KEY, POS_KEY]).catch(() => {}); });
}
const subs = new Set<() => void>();
/** Prévient quand une arrivée vient d'être notée, si l'app est en vie. */
export function onArrival(f: () => void): () => void {
  subs.add(f);
  return () => { subs.delete(f); };
}

/* ---------- Ce que l'iPhone surveille ---------- */
let watched = "";
interface Pos { lat: number; lng: number; at: number }
async function lastPos(S: State): Promise<Pos | null> {
  let p: Pos | null = null;
  try { p = JSON.parse((await AsyncStorage.getItem(POS_KEY)) || "null"); } catch { /* valeur abîmée */ }
  const c = S.checkins[S.checkins.length - 1];
  return c && (!p || c.at > p.at) ? c : p;
}
async function watchNow(S: State): Promise<void> {
  if (!autoAvailable || !S.pseudo) return;
  if ((await loadAuto()) !== "on") return stopWatching();
  const p = await lastPos(S);
  if (!p) return;
  const regions = watchRegions(S, await spotsAround(p.lat, p.lng), p.lat, p.lng);
  const sig = JSON.stringify(regions);
  if (sig === watched) return;
  await Location.startGeofencingAsync(TASK, regions.map((r) => ({
    identifier: r.id, latitude: r.lat, longitude: r.lng, radius: r.r, notifyOnEnter: r.id !== WATCH_ZONE, notifyOnExit: r.id === WATCH_ZONE,
  })));
  watched = sig;
}
/** Met à jour les lieux surveillés d'après la progression et la dernière position (rien à faire s'ils n'ont pas changé). */
export const watchAround = (S: State) => inTurn(() => watchNow(S)).catch(() => {});

/* ---------- L'iPhone réveille l'app ---------- */
async function whereAmI(): Promise<Coords | null> {
  const slow = new Promise<null>((r) => setTimeout(() => r(null), 6000));
  const p = await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(() => null), slow]);
  return (p || (await Location.getLastKnownPositionAsync({ maxAge: 60000, requiredAccuracy: 200 }).catch(() => null)))?.coords || null;
}

type Event = { eventType: Location.GeofencingEventType; region: Location.LocationRegion };
async function onRegion({ eventType, region }: Event): Promise<void> {
  const zone = region.identifier === WATCH_ZONE, enter = eventType === Location.GeofencingEventType.Enter;
  // À chaque mise à jour, iOS redit l'état de toutes les zones : seuls comptent entrer dans un lieu et sortir de la zone
  if (zone === enter) return;
  const S = loadState(await AsyncStorage.getItem(STORAGE_KEY)), pending = await readQueue(), now = Date.now();
  if (!S.pseudo || (enter && S.unlocked[region.identifier || ""])) return;
  // Pas de GPS (métro, réveil trop court) : l'iPhone vient de dire qu'on est entré dans ce lieu, on le croit
  const c = (await whereAmI()) || (enter && !region.identifier?.startsWith("ville:") ? { latitude: region.latitude, longitude: region.longitude, accuracy: 100 } : null);
  if (!c) return;
  await AsyncStorage.setItem(POS_KEY, JSON.stringify({ lat: c.latitude, lng: c.longitude, at: now })).catch(() => {});
  const r = arrivalAt(S, pending, c, await spotsAround(c.latitude, c.longitude), now);
  if (r) {
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(pending.concat(r.arrival).slice(-50)));
    if (AppState.currentState !== "active")
      await Notifications.scheduleNotificationAsync({ content: { ...arrivalNote(r.won), sound: true }, trigger: null }).catch(() => {});
  }
  // On choisit les prochains lieux depuis ici, sans ceux qui viennent d'être gagnés
  if (r || zone) {
    replayArrivals({ state: S, now, venues: [], plusOn: true, authOn: true, seasonPlusOK: false, secured: false }, r ? pending.concat(r.arrival) : pending);
    await watchNow(S).catch(() => {}); // l'arrivée est déjà notée : elle compte, même si la surveillance n'a pas pu être refaite
  }
  if (r) subs.forEach((f) => f());
}

if (autoAvailable)
  TaskManager.defineTask<Event>(TASK, async ({ data, error }) => {
    if (error || !data || !data.region) return;
    await inTurn(() => onRegion(data)).catch(() => {});
  });
