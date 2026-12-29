// Résumé Wikipédia et photos Wikimedia Commons d'un lieu, comme la PWA.
// Le texte reste du texte brut (jamais de HTML) et chaque photo garde son auteur et sa licence.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { isPicture, pictureFiles, type Place } from "@dehors/core";
import { onForget } from "./forget";

export interface Photo { src: string; page: string; by: string; lic: string }
/** miss : quelque chose n'a pas répondu, il manque peut-être le résumé ou des photos. */
export interface PlaceInfo { text: string; lang: string; url: string; photos: Photo[]; miss?: boolean }

let cache: Record<string, PlaceInfo> = {};
/** Les 40 dernières fiches vues sont gardées sur le téléphone : elles se rouvrent d'un coup, même hors ligne. */
const WIKI_KEY = "dehors_wiki", KEEP = 40;
onForget(() => { cache = {}; });
const ready = AsyncStorage.getItem(WIKI_KEY).then((v) => {
  // Une fiche gardée avec une carte ou un blason parmi ses photos se redemande
  const old = Object.entries((JSON.parse(v || "{}") || {}) as Record<string, PlaceInfo>).filter(([, i]) => i.photos.every((p) => !p.page || isPicture(safeDecode(p.page))));
  cache = { ...Object.fromEntries(old), ...cache };
}).catch(() => {});
/** Ce qu'on sait déjà d'un lieu, sans attendre. */
export const keptInfo = (key?: string): PlaceInfo | null => (key && cache[key]) || null;

/** La réponse, ou null. out.miss devient vrai si rien n'a répondu (réseau coupé, trop lent, panne) ; un article qui n'existe
 *  pas, lui, est une vraie réponse. */
async function json(out: PlaceInfo, u: string): Promise<any> {
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 9000);
  try {
    const r = await fetch(u, { signal: ctl.signal });
    if (r.status === 429 || r.status >= 500) out.miss = true;
    return r.ok ? await r.json() : null;
  } catch {
    out.miss = true;
    return null;
  } finally {
    clearTimeout(tm);
  }
}

/** Retire les balises et décode les entités courantes : on n'affiche que du texte. */
export function plainText(h: unknown): string {
  return String(h || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s+/g, " ").trim();
}

const safeDecode = (x: string) => { try { return decodeURIComponent(x); } catch { return x; } };
const wpUrl = (lg: string, kind: string, t: string) => "https://" + lg + ".wikipedia.org/api/rest_v1/page/" + kind + "/" + encodeURIComponent(String(t).replace(/ /g, "_"));

export async function placeInfo(p: Place): Promise<PlaceInfo> {
  await ready;
  if (cache[p.key]) return cache[p.key];
  const out: PlaceInfo = { text: "", lang: "fr", url: "", photos: [] };
  const ok = (j: any) => (j && j.type !== "disambiguation" && typeof j.extract === "string" && j.extract.length > 20 ? j : null);
  let lang = "fr", sum: any = null, ml: any = null;
  if (p.fr) [sum, ml] = await Promise.all([json(out, wpUrl("fr", "summary", p.fr)).then(ok), json(out, wpUrl("fr", "media-list", p.fr))]);
  // Rien n'a répondu : on s'arrête là. Chercher sous un autre nom ferait attendre jusqu'à 9 s de plus à chaque fois
  const cut = () => out.miss && !sum;
  if (cut() && !ml) return out;
  if (!sum && !cut() && p.city) {
    for (const t of [(p.fr || p.name) + " (ville)", p.alt]) {
      if (!t) continue;
      sum = ok(await json(out, wpUrl("fr", "summary", t)));
      if (cut()) return out;
      if (sum) { ml = await json(out, wpUrl("fr", "media-list", t)); break; }
    }
  }
  if (!sum && !cut() && p.en) { lang = "en"; [sum, ml] = await Promise.all([json(out, wpUrl("en", "summary", p.en)).then(ok), json(out, wpUrl("en", "media-list", p.en))]); }
  if (sum) {
    out.text = String(sum.extract).replace(/\s+/g, " ").trim();
    out.lang = lang;
    const u = sum.content_urls && (sum.content_urls.mobile || sum.content_urls.desktop);
    if (u && /^https:\/\//.test(u.page || "")) out.url = u.page;
  } else ml = null;
  // La photo de Wikidata d'abord, puis celles de l'article, sans les cartes ni les blasons
  const inPage: string[] = [];
  if (ml && Array.isArray(ml.items)) ml.items.forEach((it: any) => { if (it && it.type === "image" && it.showInGallery !== false && typeof it.title === "string") inPage.push(it.title.replace(/^[^:]+:/, "")); });
  const files = pictureFiles(p.img ? safeDecode(p.img) : "", inPage);
  if (files.length) {
    const j = await json(out, "https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=url%7Cextmetadata&iiurlwidth=960&iiextmetadatafilter=Artist%7CLicenseShortName&titles=" + encodeURIComponent(files.map((f) => "File:" + f).join("|")));
    const q = (j && j.query) || {}, norm = (t: unknown) => String(t || "").replace(/^[^:]+:/, "").replace(/_/g, " "), nm: Record<string, string> = {}, byT: Record<string, any> = {};
    (q.normalized || []).forEach((n: any) => { nm[norm(n.from)] = norm(n.to); });
    Object.values(q.pages || {}).forEach((pg: any) => { if (pg && pg.imageinfo && pg.imageinfo[0]) byT[norm(pg.title)] = pg; });
    files.forEach((f) => {
      const pg = byT[nm[f] || f];
      if (!pg) return;
      const ii = pg.imageinfo[0], md = ii.extmetadata || {}, src = ii.thumburl || ii.url || "";
      // thumb. : la nouvelle adresse des miniatures (vue le 27/12/2026)
      if (!/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(src)) return;
      out.photos.push({ src, page: /^https:\/\//.test(ii.descriptionurl || "") ? ii.descriptionurl : "", by: plainText(md.Artist && md.Artist.value).slice(0, 60), lic: plainText(md.LicenseShortName && md.LicenseShortName.value).slice(0, 30) });
    });
  }
  // Rien trouvé, réseau coupé, ou photos qui ne sont pas venues : on réessaiera la prochaine fois
  if (out.miss || (!out.text && !out.photos.length) || (files.length && !out.photos.length)) return out;
  cache[p.key] = out;
  cache = Object.fromEntries(Object.entries(cache).slice(-KEEP));
  AsyncStorage.setItem(WIKI_KEY, JSON.stringify(cache)).catch(() => {});
  return out;
}
