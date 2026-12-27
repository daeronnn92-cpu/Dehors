// Le défi du jour en photo. Elle est prise avec l'appareil photo, jamais choisie dans la galerie : impossible
// d'envoyer une capture d'écran. Le téléphone la vérifie (ni noire ni d'une seule couleur, voir photoVerdict dans
// @dehors/core), puis la garde en souvenir, sur le téléphone seulement : elle n'est jamais envoyée au serveur.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { b64ToBytes, decodePng, photoLook, photoVerdict, type PhotoVerdict } from "@dehors/core";
import { Directory, File, Paths } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { unzlibSync } from "fflate";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { holdOffer } from "./offer";

export type ShotFail = "denied" | "cancel" | "dark" | "flat" | "error";
export type Shot = { ok: true; uri: string; w: number; h: number } | { ok: false; why: ShotFail };

/** Ce que voit le joueur quand la photo ne passe pas. */
export const SHOT_FAIL: Record<Exclude<ShotFail, "cancel">, string> = {
  denied: "Pour relever le défi, Dehors a besoin de l'appareil photo. Autorise-le dans les Réglages de ton iPhone, puis réessaie.",
  dark: "Ta photo est toute noire. Retire ton doigt de l'objectif ou va à la lumière, puis reprends-la.",
  flat: "On ne voit rien sur ta photo. Montre ton défi : le lieu, ce que tu as fait, ou toi en train de le faire.",
  error: "La photo n'a pas pu être prise. Réessaie.",
};

/** Regarde une copie de 32 × 32 pixels. Si on ne sait pas la lire, on laisse passer : pas de joueur honnête bloqué. */
async function checkPhoto(uri: string): Promise<PhotoVerdict> {
  try {
    const ctx = ImageManipulator.manipulate(uri);
    ctx.resize({ width: 32, height: 32 });
    const img = await ctx.renderAsync();
    const out = await img.saveAsync({ format: SaveFormat.PNG, base64: true });
    const px = out.base64 ? decodePng(b64ToBytes(out.base64), (d) => unzlibSync(d)) : null;
    return px ? photoVerdict(photoLook(px)) : "ok";
  } catch {
    return "ok";
  }
}

/** Ouvre l'appareil photo (pas la galerie) et vérifie la photo. onCheck : la photo est prise, la vérification commence. */
export async function takePhoto(onCheck?: () => void): Promise<Shot> {
  const free = holdOffer();
  try {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return { ok: false, why: "denied" };
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.8, exif: false, allowsEditing: false });
    const shot = !r.canceled && r.assets && r.assets[0];
    if (!shot) return { ok: false, why: "cancel" };
    onCheck?.();
    const v = await checkPhoto(shot.uri);
    return v === "ok" ? { ok: true, uri: shot.uri, w: shot.width, h: shot.height } : { ok: false, why: v };
  } catch {
    return { ok: false, why: "error" };
  } finally {
    free();
  }
}

/* ---------- Tes souvenirs : une photo par défi du jour relevé, sur le téléphone ---------- */

const KEY = "dehors_souvenirs";
/** Un souvenir : le jour, le haut fait, l'heure, et le nom du fichier dans Documents/souvenirs (l'adresse sur le web). */
export interface Souvenir { day: string; id: string; at: number; file: string }

let cache: Record<string, Souvenir> | null = null;
const subs = new Set<() => void>();

async function load(): Promise<Record<string, Souvenir>> {
  if (!cache) {
    try { const o = JSON.parse((await AsyncStorage.getItem(KEY)) || "{}"); cache = o && typeof o === "object" ? o : {}; } catch { cache = {}; }
  }
  return cache || {};
}
async function write(next: Record<string, Souvenir>) {
  cache = next;
  subs.forEach((f) => f());
  await AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
}

/** Tes souvenirs, par jour, tenus à jour quand tu en ajoutes un. */
export function useSouvenirs(): Record<string, Souvenir> {
  const [v, setV] = useState<Record<string, Souvenir>>(() => cache || {});
  useEffect(() => {
    let live = true;
    const f = () => { if (live) setV({ ...(cache || {}) }); };
    subs.add(f);
    load().then(f);
    return () => { live = false; subs.delete(f); };
  }, []);
  return v;
}

const dir = () => new Directory(Paths.document, "souvenirs");

/** L'adresse de la photo d'un souvenir, ou null s'il n'y en a pas. */
export function souvenirUri(s: Souvenir | undefined): string | null {
  if (!s || !s.file) return null;
  if (Platform.OS === "web") return s.file;
  try { return new File(dir(), s.file).uri; } catch { return null; }
}

/** Garde la photo du jour (réduite à 1 080 pixels de large, environ 150 Ko) dans Documents/souvenirs. */
export async function keepSouvenir(day: string, id: string, shot: { uri: string; w: number; h: number }): Promise<void> {
  let file = Platform.OS === "web" ? shot.uri : "";
  if (Platform.OS !== "web") {
    try {
      const ctx = ImageManipulator.manipulate(shot.uri);
      if (shot.w > 1080) ctx.resize({ width: 1080 });
      const img = await ctx.renderAsync();
      const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.7 });
      const d = dir();
      if (!d.exists) d.create({ intermediates: true, idempotent: true });
      const name = day + "-" + Date.now() + ".jpg";
      await new File(out.uri).copy(new File(d, name));
      file = name;
    } catch {
      file = ""; // pas de place, ou fichier introuvable : le défi compte quand même
    }
  }
  const all = { ...(await load()) };
  const old = all[day];
  if (old && old.file && Platform.OS !== "web") { try { new File(dir(), old.file).delete(); } catch { /* déjà parti */ } }
  all[day] = { day, id, at: Date.now(), file };
  await write(all);
}

/** Retire le souvenir d'un jour (le défi n'a finalement pas compté). */
export async function dropSouvenir(day: string): Promise<void> {
  const all = { ...(await load()) }, s = all[day];
  if (!s) return;
  if (s.file && Platform.OS !== "web") { try { new File(dir(), s.file).delete(); } catch { /* déjà parti */ } }
  delete all[day];
  await write(all);
}

/** Compte supprimé : plus aucune photo, ni les souvenirs, ni les originaux que l'appareil photo laisse dans le cache. */
export async function clearSouvenirs(): Promise<void> {
  if (Platform.OS !== "web") {
    for (const d of [dir(), new Directory(Paths.cache, "ImagePicker"), new Directory(Paths.cache, "ImageManipulator")]) {
      try { if (d.exists) d.delete(); } catch { /* déjà parti */ }
    }
  }
  await write({});
}
