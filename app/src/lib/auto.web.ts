// Sur le web (aperçu), pas de validation automatique : elle n'existe que sur l'iPhone.
import type { Arrival, State } from "@dehors/core";

export type AutoPref = "on" | "off" | null;
export const autoAvailable = false;
export async function loadAuto(): Promise<AutoPref> { return null; }
export async function autoAsked(): Promise<boolean> { return true; }
export async function autoChosen(): Promise<boolean> { return true; }
export async function enableAuto(): Promise<boolean> { return false; }
export async function disableAuto(): Promise<void> {}
export async function watchAround(_S: State): Promise<void> {}
export async function takeArrivals(_play: (list: Arrival[]) => Promise<void>): Promise<void> {}
export async function clearArrivals(): Promise<void> {}
export function onArrival(_f: () => void): () => void { return () => {}; }
