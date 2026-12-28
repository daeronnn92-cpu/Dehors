// Sur le web (aperçu dans un navigateur), pas de rappel du soir : il n'existe que sur le téléphone.
import type { State } from "@dehors/core";

export type RemindPref = "on" | "off" | null;
export const reminderAvailable = false;

export async function loadRemindPref(): Promise<RemindPref> {
  return null;
}
export async function enableReminder(): Promise<"on" | "refused" | "blocked"> {
  return "refused";
}
export async function disableReminder(): Promise<void> {}
export async function syncReminder(_S: State, _now: number, _pref: RemindPref): Promise<void> {}
export async function clearReminders(): Promise<void> {}
