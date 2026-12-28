// Le rappel du soir : une notification programmée sur le téléphone, à 19 h, quand ta série risque de s'arrêter.
// Rien ne part vers un serveur, et ton choix (oui ou non) reste sur ce téléphone.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { streakReminder, type State } from "@dehors/core";
import * as Notifications from "expo-notifications";
import { LogBox } from "react-native";

// Expo Go prévient que les notifications envoyées par un serveur n'y marchent pas : les rappels locaux, eux, marchent.
LogBox.ignoreLogs(["`expo-notifications` functionality is not fully supported in Expo Go"]);

const KEY = "dehors_rappel";
const ID = "dehors-serie";

/** "on" ou "off" une fois que le joueur a choisi, null tant qu'il n'a rien dit. "off" aussi quand les notifications de
 *  Dehors sont coupées dans les Réglages : l'interrupteur ne promet pas un rappel qui ne viendra pas. */
export type RemindPref = "on" | "off" | null;
export const reminderAvailable = true;

export async function loadRemindPref(): Promise<RemindPref> {
  const v = await AsyncStorage.getItem(KEY).catch(() => null);
  if (v !== "on") return v === "off" ? v : null;
  const p = await Notifications.getPermissionsAsync().catch(() => null);
  return !p || p.status === "granted" ? "on" : "off";
}

/** Demande l'autorisation à l'iPhone, puis active le rappel. refused : on vient de dire non. blocked : refusé plus tôt,
 *  l'iPhone ne redemande pas ; ça se règle dans les Réglages, et le rappel s'active alors tout seul au retour. */
export async function enableReminder(): Promise<"on" | "refused" | "blocked"> {
  let p = await Notifications.getPermissionsAsync();
  const ask = p.status !== "granted" && p.canAskAgain;
  if (ask) p = await Notifications.requestPermissionsAsync();
  const ok = p.status === "granted";
  await AsyncStorage.setItem(KEY, ok || !ask ? "on" : "off").catch(() => {});
  return ok ? "on" : ask ? "refused" : "blocked";
}

export async function disableReminder(): Promise<void> {
  await AsyncStorage.setItem(KEY, "off").catch(() => {});
}

let planned = "";
/** Programme le prochain rappel d'après la série en cours, ou l'annule s'il n'y a rien à garder. */
export async function syncReminder(S: State, now: number, pref: RemindPref): Promise<void> {
  const r = pref === "on" ? streakReminder(S, now) : null;
  const sig = r ? r.at + ":" + r.n : "";
  if (sig === planned) return;
  planned = sig;
  try {
    await Notifications.cancelScheduledNotificationAsync(ID);
    if (!r) return;
    if ((await Notifications.getPermissionsAsync()).status !== "granted") return;
    await Notifications.scheduleNotificationAsync({
      identifier: ID,
      content: { title: r.title, body: r.body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(r.at) },
    });
  } catch {
    planned = "";
  }
}

/** Compte supprimé : plus de rappel à venir, et les notifications de Dehors encore affichées s'en vont. */
export async function clearReminders(): Promise<void> {
  planned = "";
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
  await Notifications.dismissAllNotificationsAsync().catch(() => {});
}
