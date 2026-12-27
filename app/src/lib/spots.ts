// Les incontournables venus du serveur, gardés sur le téléphone (7 jours ; une liste vide, 6 heures).
// À part de game.tsx : la validation automatique s'en sert aussi quand l'app est fermée, sans écran.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { nearKey, spotFrom, spotsNearArgs, type Spot } from "@dehors/core";
import { rpc } from "./api";
import { onForget } from "./forget";

const SPOTS_KEY = "dehors_spots";
type SpotCache = Record<string, { at: number; rows: unknown[] }>;
let spotCache: SpotCache = {};
let spotMem: Record<string, Spot[]> = {};
onForget(() => { spotCache = {}; spotMem = {}; });
/** Ce qui a été gardé avant cette date est redemandé : le serveur a changé (lieux de mémoire retirés le 5/12/2026 à 10 h 16 UTC, après les 138 villes d'Europe construites dans la nuit). */
const SPOTS_SINCE = Date.UTC(2026, 11, 5, 10, 30);

let loading: Promise<void> | null = null;
/** Relit le cache du téléphone, une seule fois. */
function cacheReady(): Promise<void> {
  loading = loading || AsyncStorage.getItem(SPOTS_KEY).then((sp) => { spotCache = JSON.parse(sp || "{}") || {}; }).catch(() => { spotCache = {}; });
  return loading;
}

export async function spotsLoad(k: string, fn: string, args: Record<string, unknown>): Promise<Spot[]> {
  await cacheReady();
  const c = spotCache[k], ttl = c && c.rows.length ? 7 * 864e5 : 6 * 36e5, fresh1 = c && c.at > SPOTS_SINCE && Date.now() - c.at < ttl;
  if (c && !spotMem[k]) spotMem[k] = c.rows.map(spotFrom).filter(Boolean) as Spot[];
  if (spotMem[k] && fresh1) return spotMem[k];
  const update = fetchSpots(k, fn, args);
  // Une liste un peu ancienne s'affiche tout de suite, et se met à jour pour la prochaine fois. Pas celles d'avant
  // SPOTS_SINCE : le serveur a retiré des lieux, on attend sa réponse.
  if (spotMem[k] && spotMem[k].length && c && c.at > SPOTS_SINCE) return spotMem[k];
  await update;
  return spotMem[k] || [];
}

const asking: Record<string, Promise<void> | undefined> = {};
/** Demande une liste au serveur (une seule fois si plusieurs écrans la veulent en même temps). */
function fetchSpots(k: string, fn: string, args: Record<string, unknown>): Promise<void> {
  return (asking[k] = asking[k] || askSpots(k, fn, args).finally(() => { delete asking[k]; }));
}
async function askSpots(k: string, fn: string, args: Record<string, unknown>): Promise<void> {
  try {
    const rows = await rpc<unknown[]>(fn, args);
    if (Array.isArray(rows)) {
      spotCache[k] = { at: Date.now(), rows };
      const keep = Object.keys(spotCache).sort((a, b) => spotCache[b].at - spotCache[a].at).slice(0, 30);
      spotCache = Object.fromEntries(keep.map((x) => [x, spotCache[x]]));
      AsyncStorage.setItem(SPOTS_KEY, JSON.stringify(spotCache)).catch(() => {});
      spotMem[k] = rows.map(spotFrom).filter(Boolean) as Spot[];
    }
  } catch { /* hors ligne : on garde ce qu'on a */ }
}

/** Les incontournables autour d'une position (arrondie à 1 km environ avant l'envoi). */
export const spotsAround = (lat: number, lng: number) => spotsLoad(nearKey(lat, lng), "spots_near", spotsNearArgs(lat, lng));
