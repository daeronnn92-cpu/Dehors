// Résumé Wikipédia et photos Wikimedia Commons d'un lieu, comme la PWA.
// Le texte reste du texte brut (jamais de HTML) et chaque photo garde son auteur et sa licence.
import type { Place } from "@dehors/core";

export interface Photo { src: string; page: string; by: string; lic: string }
export interface PlaceInfo { text: string; lang: string; url: string; photos: Photo[] }

const cache: Record<string, PlaceInfo> = {};

async function json(u: string): Promise<any> {
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 9000);
  try {
    const r = await fetch(u, { signal: ctl.signal });
    return r.ok ? await r.json() : null;
  } catch {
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
  if (cache[p.key]) return cache[p.key];
  const out: PlaceInfo = { text: "", lang: "fr", url: "", photos: [] };
  const ok = (j: any) => (j && j.type !== "disambiguation" && typeof j.extract === "string" && j.extract.length > 20 ? j : null);
  let lang = "fr", sum: any = null, ml: any = null;
  if (p.fr) [sum, ml] = await Promise.all([json(wpUrl("fr", "summary", p.fr)).then(ok), json(wpUrl("fr", "media-list", p.fr))]);
  if (!sum && p.city) {
    for (const t of [(p.fr || p.name) + " (ville)", p.alt]) {
      if (!t) continue;
      sum = ok(await json(wpUrl("fr", "summary", t)));
      if (sum) { ml = await json(wpUrl("fr", "media-list", t)); break; }
    }
  }
  if (!sum && p.en) { lang = "en"; [sum, ml] = await Promise.all([json(wpUrl("en", "summary", p.en)).then(ok), json(wpUrl("en", "media-list", p.en))]); }
  if (sum) {
    out.text = String(sum.extract).replace(/\s+/g, " ").trim();
    out.lang = lang;
    const u = sum.content_urls && (sum.content_urls.mobile || sum.content_urls.desktop);
    if (u && /^https:\/\//.test(u.page || "")) out.url = u.page;
  } else ml = null;
  // La photo de Wikidata d'abord, puis celles de l'article
  let files: string[] = [];
  if (p.img) files.push(safeDecode(p.img));
  if (ml && Array.isArray(ml.items)) ml.items.forEach((it: any) => { if (it && it.type === "image" && it.showInGallery !== false && typeof it.title === "string") files.push(it.title.replace(/^[^:]+:/, "")); });
  files = [...new Set(files.map((f) => f.replace(/_/g, " ").trim()))].filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).slice(0, 6);
  if (files.length) {
    const j = await json("https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=url%7Cextmetadata&iiurlwidth=960&iiextmetadatafilter=Artist%7CLicenseShortName&titles=" + encodeURIComponent(files.map((f) => "File:" + f).join("|")));
    const q = (j && j.query) || {}, norm = (t: unknown) => String(t || "").replace(/^[^:]+:/, "").replace(/_/g, " "), nm: Record<string, string> = {}, byT: Record<string, any> = {};
    (q.normalized || []).forEach((n: any) => { nm[norm(n.from)] = norm(n.to); });
    Object.values(q.pages || {}).forEach((pg: any) => { if (pg && pg.imageinfo && pg.imageinfo[0]) byT[norm(pg.title)] = pg; });
    files.forEach((f) => {
      const pg = byT[nm[f] || f];
      if (!pg) return;
      const ii = pg.imageinfo[0], md = ii.extmetadata || {}, src = ii.thumburl || ii.url || "";
      if (!/^https:\/\/upload\.wikimedia\.org\//.test(src)) return;
      out.photos.push({ src, page: /^https:\/\//.test(ii.descriptionurl || "") ? ii.descriptionurl : "", by: plainText(md.Artist && md.Artist.value).slice(0, 60), lic: plainText(md.LicenseShortName && md.LicenseShortName.value).slice(0, 30) });
    });
  }
  cache[p.key] = out;
  return out;
}
