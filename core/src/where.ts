// Quand « Je suis là » ne sait pas (bien) où tu es : combien de temps chercher, ce qui manque, et quoi faire. Règle propre à
// l'app. Ton : on dit ce qui se passe et comment avancer, jamais de reproche, et un refus reste un choix normal.
import { VAGUE_M, type Coords } from "./checkin";
import { SITES } from "./data";
import type { GameEvent, Spot, State } from "./types";
import { fmtDist, km } from "./util";

/** Ce que l'iPhone permet : pas encore demandé, refusé, coupé pour tout le téléphone, position approximative, ou tout va bien. */
export type Access = "ask" | "denied" | "off" | "coarse" | "ok";

/**
 * Ce qui manque : tu viens de dire non (refused), c'était déjà refusé (denied), coupé pour tout l'iPhone (off), position
 * approximative (coarse), trop vague pour un lieu (weak), rien trouvé (none), ou pas de réseau pour connaître les lieux
 * d'ici (offline).
 */
export type MissWhy = "refused" | "denied" | "off" | "coarse" | "weak" | "none" | "offline";

/** Ce qu'on dit au joueur, sur place. settings : ça se règle sur la page de Dehors, dans les Réglages. */
export interface Miss { why: MissWhy; text: string; settings: boolean }

const OUT = "Sors, ou approche-toi d'une fenêtre, puis réessaie.";

/** accuracy : l'imprécision de la position en mètres, pour « weak ». */
export function missOf(why: MissWhy, accuracy = 0): Miss {
  const text = {
    refused: "Pas de souci, Dehors marche aussi sans ta position : défi en photo, hauts faits sur l'honneur, liste de rêves.",
    denied: "On ne peut pas voir où tu es. Dans les Réglages de Dehors, touche Position, puis « Lorsque l'app est active ».",
    off: "Le Service de localisation est coupé sur ton iPhone. Rallume-le dans Réglages, Confidentialité et sécurité, puis Service de localisation.",
    coarse: "Ton iPhone ne donne qu'une position approximative : assez pour une ville, pas pour un lieu. Dans les Réglages de Dehors, touche Position, puis active « Position exacte ».",
    weak: "Ton iPhone te situe à " + fmtDist(accuracy / 1000) + " près : trop vague pour valider un lieu. " + OUT,
    none: "On n'arrive pas à te situer. " + OUT,
    offline: "Pas de réseau ici : ta position est notée. S'il y a un lieu à débloquer, il le sera tout seul dès que ça capte.",
  }[why];
  return { why, text, settings: why === "denied" || why === "coarse" };
}

/** Au bout de combien de temps on abandonne. Sans réseau, un GPS met une demi-minute à trouver ses satellites. */
export const GIVE_UP_MS = 30000;

/**
 * Cette position est-elle assez bonne pour arrêter de chercher, après ms millisecondes ? Une position précise suffit tout de
 * suite (avec son altitude, qui sert aux défis de montagne) ; puis on devient moins exigeant, pour ne pas faire attendre.
 * coarse : l'iPhone ne donnera jamais mieux.
 */
export function goodFix(c: Coords, ms: number, coarse = false): boolean {
  const acc = c.accuracy;
  if (typeof acc !== "number" || acc < 0) return false; // position invalide
  const alt = typeof c.altitudeAccuracy === "number" && c.altitudeAccuracy > 0 && c.altitudeAccuracy <= 60;
  return coarse || (acc <= 50 && (alt || ms >= 2500)) || (acc <= VAGUE_M && ms >= 5000) || ms >= 12000;
}

/**
 * Après une validation : faut-il dire que la position était trop vague ? Pas si un lieu vient d'être gagné, ni si aucun lieu
 * à débloquer n'a pu être manqué (chez toi, par exemple). spots : les incontournables d'ici ; S : la progression, après coup.
 */
export function vagueMiss(S: State, c: Coords, spots: Spot[], events: GameEvent[], coarse = false): Miss | null {
  if (events.some((e) => e.type === "unlock" && /^(site|spot):/.test(e.a.id))) return null;
  if (coarse) return missOf("coarse");
  const acc = c.accuracy || 0;
  if (acc <= VAGUE_M) return null;
  const maybe = (id: string, lat: number, lng: number, r: number) => !S.unlocked[id] && km(c.latitude, c.longitude, lat, lng) * 1000 <= r + acc;
  const missed = SITES.some((x) => maybe("site:" + x[0], x[3], x[4], x[5])) || spots.some((s) => maybe("spot:" + s.qid, s.lat, s.lng, s.r));
  return missed ? missOf("weak", acc) : null;
}
