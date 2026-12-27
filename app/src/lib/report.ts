// « Signaler un problème » : l'envoi au serveur, et ce qu'on en garde sur le téléphone. Un lieu déjà signalé le dit sur sa
// fiche ; sans réseau, le signalement attend et part tout seul. À la fin, ce que les administrateurs ont à regarder.
import { addReport, readReports, type Report, type ReportedPlace } from "@dehors/core";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { rpc } from "./api";
import { inTime, turns } from "./async";
import { onForget } from "./forget";
import { store } from "./store";
import { VERSION } from "./version";

const KEY = "dehors_signalements";
const inTurn = turns();
const kept = store<Report[]>([]);
async function write(q: Report[]): Promise<void> {
  kept.set(q);
  await (q.length ? AsyncStorage.setItem(KEY, JSON.stringify(q)) : AsyncStorage.removeItem(KEY)).catch(() => {});
}
inTurn(async () => kept.set(readReports(await AsyncStorage.getItem(KEY)))).catch(() => {});

/** Ce qu'on a déjà signalé sur ce lieu depuis un mois. Après, il se signale de nouveau comme au premier jour. */
export const useReported = (id: string, now: number): Report | undefined => kept.useValue().find((r) => r.id === id && now - r.at < 30 * 864e5);

/** ok : le serveur l'a. limit : trop pour aujourd'hui. no : il n'en veut pas. net : pas de réponse, ou pas encore de compte. */
async function post(key: string | null, r: Report): Promise<"ok" | "limit" | "no" | "net"> {
  if (!key) return "net";
  try {
    const x = await rpc<{ ok?: boolean; error?: string } | null>("report_send", { p_key: key, p_target: r.id, p_why: r.why, p_note: r.note, p_app: VERSION });
    return x?.ok ? "ok" : x?.error === "limit" ? "limit" : x?.error === "invalid" ? "no" : "net";
  } catch { return "net"; }
}

/** Envoie un signalement. Si le serveur tarde, il est gardé et partira plus tard (« later »). */
export const sendReport = (r: Report, key: string | null): Promise<"ok" | "later" | "limit"> =>
  inTurn(async () => {
    const got = (await inTime(post(key, r), 8000)) || "net";
    if (got === "limit") return "limit";
    await write(addReport(kept.get(), { ...r, sent: got !== "net" }));
    return got === "net" ? "later" : "ok";
  });

/** Le serveur répond : ce qui attendait part. */
export const flushReports = (key: string | null): Promise<void> =>
  inTurn(async () => {
    let q = kept.get();
    for (const r of q.filter((x) => !x.sent)) {
      const got = await post(key, r);
      if (got === "net" || got === "limit") return; // plus tard, ou demain
      q = q.map((x) => (x === r ? { ...x, sent: true } : x));
      await write(q);
    }
  }).catch(() => {});

/* ---------- Les administrateurs : les lieux à regarder ---------- */
const toSee = store<ReportedPlace[] | null>(null);
/** null : pas encore lus. */
export const useToSee = () => toSee.useValue();

/** Relit les signalements. false : pas de réponse. */
export async function loadToSee(key: string | null): Promise<boolean> {
  try {
    const r = await rpc<ReportedPlace[] | null>("report_list", { p_key: key });
    toSee.set(Array.isArray(r) ? r : []);
    return true;
  } catch { return false; }
}

/** Un lieu est réglé : il sort tout de suite de la liste. Si le serveur ne répond pas, il y revient. done à false : on annule. */
export async function settlePlace(key: string | null, p: ReportedPlace, done: boolean): Promise<boolean> {
  const before = toSee.get();
  const list = (before || []).filter((x) => x.target !== p.target);
  toSee.set(done ? list : [p, ...list]);
  try { await rpc("report_done", { p_key: key, p_target: p.target, p_done: done }); return true; } catch { toSee.set(before); return false; }
}

/** À la déconnexion : rien ne doit passer au compte suivant. */
export const clearReports = (): Promise<void> => { toSee.set(null); return inTurn(() => write([])).catch(() => {}); };
onForget(() => { kept.set([]); toSee.set(null); });
