// « Signaler un problème » sur un lieu : ce qui peut ne pas aller, et ce qui part au serveur (13_signalements.sql). Règle
// propre à l'app. On n'envoie que le lieu, la raison et le détail écrit par le joueur : jamais sa position.
import { cutText } from "./util";

/** Une raison : sa clé (gardée telle quelle dans la base), les mots du joueur et son icône. */
export interface ReportWhy { k: string; label: string; icon: string }

/** Toutes les raisons. « danger » passe devant les autres chez les administrateurs. */
export const REPORT_WHY: ReportWhy[] = [
  { k: "rien", label: "Il ne se débloque pas", icon: "lock" },
  { k: "place", label: "Il est mal placé sur la carte", icon: "pin" },
  { k: "ferme", label: "Fermé, privé ou disparu", icon: "noentry" },
  { k: "danger", label: "C'est dangereux", icon: "alert" },
  { k: "contenu", label: "Photo ou texte à corriger", icon: "camera" },
  { k: "autre", label: "Autre chose", icon: "edit" },
];
/** Une ville n'est ni fermée ni dangereuse en entier : trois raisons lui suffisent. */
const CITY = ["rien", "contenu", "autre"];

export const REPORT_NOTE = 300;

/** Un lieu qu'on peut signaler : une ville, un lieu mythique, un incontournable ou un lieu partenaire. */
export const canReport = (id: string) => /^(ville|site|spot|lieu):./.test(id) && id.length <= 116;

export const reportWhys = (id: string): ReportWhy[] => REPORT_WHY.filter((w) => !id.startsWith("ville:") || CITY.includes(w.k));

/** Une raison venue d'une version plus récente de l'app se lit « Autre chose ». */
export const whyOf = (k: string): ReportWhy => REPORT_WHY.find((w) => w.k === k) || REPORT_WHY[REPORT_WHY.length - 1];

/** Le détail, sur une ligne et sans emoji coupé. */
export const reportNote = (t: string) => cutText(t.replace(/\s+/g, " ").trim(), REPORT_NOTE).trim();

/** Prêt à partir ? « Autre chose » sans un mot ne dirait rien à personne. */
export const reportReady = (why: string | null, note: string) => !!why && (why !== "autre" || reportNote(note).length > 2);

/** Un signalement gardé sur le téléphone. sent : le serveur l'a. */
export interface Report { id: string; why: string; note: string; at: number; sent?: boolean }

/** Ajoute un signalement. Un seul par lieu : le dernier remplace le précédent, comme dans la base. 100 au plus. */
export const addReport = (list: Report[], r: Report): Report[] => list.filter((x) => x.id !== r.id).concat(r).slice(-100);

/** Relit ceux du téléphone. */
export function readReports(raw: string | null): Report[] {
  try {
    const q = JSON.parse(raw || "[]");
    return Array.isArray(q) ? q.filter((x) => x && typeof x.id === "string" && canReport(x.id) && typeof x.why === "string" && isFinite(x.at)).map((x) => ({ ...x, note: String(x.note || "") })) : [];
  } catch { return []; }
}

/** Une ligne de l'écran des administrateurs : un lieu et tout ce qu'on en dit. */
export interface ReportedPlace { target: string; spot: unknown; items: { why: string; note: string; app: string; at: string }[] }

/** Les raisons d'un lieu, la plus fréquente d'abord : « Fermé, privé ou disparu » (3 fois). */
export function countWhys(items: { why: string }[]): { why: ReportWhy; n: number }[] {
  const n: Record<string, number> = {};
  items.forEach((x) => { const k = whyOf(x.why).k; n[k] = (n[k] || 0) + 1; });
  return REPORT_WHY.filter((w) => n[w.k]).map((why) => ({ why, n: n[why.k] })).sort((a, b) => b.n - a.n);
}
