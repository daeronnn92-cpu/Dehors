// =====================================================================
//  Chaîne YouTube : prouver qu'une chaîne est à soi, puis lire ses abonnés.
//  Deux façons de prouver :
//  A. Avec Google, en un toucher (10_youtube_google.sql) :
//     google : le serveur renvoie l'adresse de Google, avec un jeton à
//       usage unique (state) relié au compte du joueur ;
//     GET (retour de Google) : on lit la chaîne du compte Google, on rend
//       l'accès aussitôt, et on revient dans l'app avec un second jeton ;
//     google_finish : l'app renvoie ce jeton avec la clé du joueur, et la
//       chaîne est reliée.
//  B. Avec un code dans la description (08_classement_et_youtube.sql) :
//     start : on donne le lien de sa chaîne (ou son @pseudo). Le serveur
//       renvoie un code (DEHORS-XXXXXX) à mettre dans la description ;
//     check : le serveur lit la description avec l'API YouTube. Si le code
//       y est, la chaîne est reliée au compte, avec son nombre d'abonnés.
//  Ensuite : refresh relit le nombre d'abonnés de la chaîne reliée,
//  state dit où on en est, unlink délie la chaîne.
//  L'app envoie la clé du joueur : c'est elle qui identifie le compte.
//  Secrets à définir dans Supabase : YOUTUBE_API_KEY (YouTube Data API v3),
//  GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET (client OAuth « Application
//  Web », adresse de redirection : <SUPABASE_URL>/functions/v1/youtube).
//  Ces clés restent ici, elles ne sont jamais envoyées à l'app.
// =====================================================================

const YT_API = Deno.env.get("YOUTUBE_API_BASE") ?? "https://www.googleapis.com/youtube/v3";
const G_AUTH = Deno.env.get("GOOGLE_AUTH_URL") ?? "https://accounts.google.com/o/oauth2/v2/auth";
const G_TOKEN = Deno.env.get("GOOGLE_TOKEN_URL") ?? "https://oauth2.googleapis.com/token";
const G_REVOKE = Deno.env.get("GOOGLE_REVOKE_URL") ?? "https://oauth2.googleapis.com/revoke";
const G_SCOPE = "https://www.googleapis.com/auth/youtube.readonly";
const CODE_HOURS = 24;
const KEY_RE = /^[0-9A-HJKMNP-TV-Z]{16}$/;
const ID_RE = /^UC[0-9A-Za-z_-]{22}$/;
const HANDLE_RE = /^@?[\p{L}\p{N}._·-]{3,30}$/u;
// Où revenir après Google : l'app (dehors://), ou Expo Go pendant les essais (exp://)
const BACK_RE = /^(dehors|exps?):\/\/[^\s#]{1,250}$/;
const TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, content-type, authorization, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const text = (msg: string, status: number) =>
  new Response(msg, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
// Retour dans l'app, avec le résultat dans l'adresse
const goTo = (back: string, q: Record<string, string>) =>
  new Response(null, {
    status: 302,
    headers: { Location: back + (back.includes("?") ? "&" : "?") + new URLSearchParams(q), "Cache-Control": "no-store" },
  });
const self = () => (Deno.env.get("SUPABASE_URL") ?? "") + "/functions/v1/youtube";

// Jeton au hasard (32 caractères) et son empreinte, seule gardée dans la base
function rand(): string {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_");
}
async function sha256(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return Array.from(d, (x) => x.toString(16).padStart(2, "0")).join("");
}

// ---------- Base de données (fonctions réservées au serveur) ----------
function dbKey(): Record<string, string> {
  try {
    const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    if (k && k.default) return { apikey: k.default };
  } catch (_) { /* clé ancienne ci-dessous */ }
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  return { apikey: legacy, Authorization: "Bearer " + legacy };
}
async function rpc(fn: string, args: Obj) {
  const r = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/" + fn, {
    method: "POST",
    headers: { ...dbKey(), "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(fn + " " + r.status + " " + t.slice(0, 300));
  return t ? JSON.parse(t) : null;
}

// ---------- Ce qu'on colle : lien de la chaîne, @pseudo ou identifiant UC… ----------
export function parseChannel(input: string): Record<string, string> | null {
  let s = String(input || "").trim().slice(0, 300);
  if (!s) return null;
  const url = /^(https?:\/\/)?([a-z0-9-]+\.)*youtube\.com(\/|$)/i.test(s);
  if (url) {
    try { s = decodeURIComponent(new URL(/^https?:\/\//i.test(s) ? s : "https://" + s).pathname); } catch (_) { return null; }
  } else if (/[\/\s]/.test(s)) return null;
  const seg = s.split("/").filter(Boolean);
  const a = seg[0] || "", b = seg[1] || "";
  if (ID_RE.test(a)) return { id: a };
  if (a === "channel") return ID_RE.test(b) ? { id: b } : null;
  if (a === "user") return /^[0-9A-Za-z._-]{1,60}$/.test(b) ? { forUsername: b } : null;
  if (a === "c") return HANDLE_RE.test(b) ? { forHandle: "@" + b.replace(/^@/, "") } : null;
  // Dans un lien, seul /@pseudo désigne une chaîne (pas /watch, /shorts…)
  if (url && !a.startsWith("@")) return null;
  return seg.length && HANDLE_RE.test(a) ? { forHandle: "@" + a.replace(/^@/, "") } : null;
}

// ---------- API YouTube : avec la clé du serveur, ou avec l'accès Google du joueur ----------
class YtError extends Error {
  status: number;
  reason: string;
  constructor(status: number, reason: string) {
    super("youtube " + status + " " + reason);
    this.status = status;
    this.reason = reason;
  }
}
async function channel(q: Record<string, string>, bearer?: string) {
  const u = new URL(YT_API + "/channels");
  u.searchParams.set("part", "snippet,statistics");
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
  const headers: Record<string, string> = { Accept: "application/json" };
  if (bearer) headers.Authorization = "Bearer " + bearer;
  else u.searchParams.set("key", Deno.env.get("YOUTUBE_API_KEY") ?? "");
  const r = await fetch(u, { headers });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new YtError(r.status, String(j?.error?.errors?.[0]?.reason ?? ""));
  const c = j.items && j.items[0];
  if (!c) return null;
  const st = c.statistics || {}, sn = c.snippet || {};
  return {
    id: String(c.id || ""),
    title: String(sn.title || "").slice(0, 100),
    description: String(sn.description || ""),
    hidden: !!st.hiddenSubscriberCount,
    subs: Math.max(0, Math.floor(Number(st.subscriberCount) || 0)),
  };
}

// ---------- Ce que voit l'app ----------
const fresh = (y: Obj) => !!(y.pending && y.code && y.code_at && Date.now() - Date.parse(y.code_at) < CODE_HOURS * 3600e3);
const linked = (y: Obj) => y.at ? { title: y.title, subs: y.subs, best: y.best, at: y.at, checked: y.checked } : null;
const view = (y: Obj) => ({
  ok: true,
  yt: linked(y),
  pending: fresh(y) ? { title: y.pending_title, code: y.code, at: y.code_at } : null,
});

// ---------- A. Avec Google ----------
async function google(y: Obj, back: string) {
  const id = Deno.env.get("GOOGLE_CLIENT_ID");
  if (!id || !Deno.env.get("GOOGLE_CLIENT_SECRET")) return json({ error: "config" }, 503);
  if (!BACK_RE.test(back)) return json({ error: "back" }, 400);
  const state = rand();
  if (!(await rpc("yt_g_start", { p_account: y.id, p_state: await sha256(state), p_back: back }))) {
    return json({ error: "back" }, 400);
  }
  const q = { client_id: id, redirect_uri: self(), response_type: "code", scope: G_SCOPE, state, prompt: "select_account" };
  return json({ ok: true, url: G_AUTH + "?" + new URLSearchParams(q) });
}

// Retour de Google (GET) : toujours renvoyer vers l'app, avec yt=<jeton> ou yt_error=<raison>
async function callback(p: URLSearchParams) {
  const state = p.get("state") ?? "";
  const gone = () => text("Ce lien a expiré. Retourne dans l'app Dehors.", 400);
  if (!TOKEN_RE.test(state)) return gone();
  const t = await rpc("yt_g_take", { p_state: await sha256(state) });
  if (!t || !t.id || !BACK_RE.test(String(t.back ?? ""))) return gone();
  const back = String(t.back);
  if (!t.fresh) return goTo(back, { yt_error: "expired" });
  const code = p.get("code") ?? "";
  if (p.get("error") || !code) return goTo(back, { yt_error: p.get("error") === "access_denied" ? "denied" : "google" });
  let access = "";
  try {
    const r = await fetch(G_TOKEN, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({
        code, redirect_uri: self(), grant_type: "authorization_code",
        client_id: Deno.env.get("GOOGLE_CLIENT_ID") ?? "", client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET") ?? "",
      }),
    });
    const j = await r.json().catch(() => ({}));
    access = String(j?.access_token ?? "");
    if (!r.ok || !access) return goTo(back, { yt_error: "google" });
    // Le joueur peut décocher l'accès à YouTube sur la page de Google
    if (!String(j.scope ?? "").split(" ").includes(G_SCOPE)) return goTo(back, { yt_error: "denied" });
    const c = await channel({ mine: "true" }, access);
    if (!c || !ID_RE.test(c.id)) return goTo(back, { yt_error: "nochannel" });
    if (c.hidden) return goTo(back, { yt_error: "hidden" });
    const token = rand();
    const held = await rpc("yt_g_hold", { p_account: t.id, p_token: await sha256(token), p_channel: c.id, p_title: c.title, p_subs: c.subs });
    return goTo(back, held ? { yt: token } : { yt_error: "server" });
  } catch (e) {
    console.error(String(e));
    const quota = e instanceof YtError && /quota|rateLimit|dailyLimit/i.test(e.reason);
    return goTo(back, { yt_error: quota ? "quota" : e instanceof YtError ? "youtube" : "server" });
  } finally {
    // Dehors ne garde pas l'accès au compte Google : on le rend tout de suite
    if (access) {
      await fetch(G_REVOKE, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token: access }),
      }).catch(() => {});
    }
  }
}

async function googleFinish(y: Obj, token: string) {
  if (!TOKEN_RE.test(token)) return json({ error: "expired" }, 409);
  const r = await rpc("yt_g_finish", { p_account: y.id, p_token: await sha256(token) });
  if (!r || !r.ok) return json({ error: r && r.error === "expired" ? "expired" : "state" }, 409);
  return json({ ok: true, yt: { title: r.title, subs: r.subs, best: r.best, at: r.at, checked: r.checked }, pending: null });
}

// ---------- B. Avec un code dans la description ----------
async function start(y: Obj, input: string) {
  const q = parseChannel(input);
  if (!q) return json({ error: "channel" }, 400);
  if (!(await rpc("yt_try", { p_account: y.id }))) return json({ error: "wait" }, 429);
  const c = await channel(q);
  if (!c || !ID_RE.test(c.id)) return json({ error: "notfound" }, 404);
  if (c.id === y.channel) return json({ error: "already" }, 409);
  if (c.hidden) return json({ error: "hidden" }, 409);
  const r = await rpc("yt_start", { p_account: y.id, p_channel: c.id, p_title: c.title });
  if (!r || !r.ok) return json({ error: "server" }, 500);
  return json({ ok: true, yt: linked(y), pending: { title: r.title, code: r.code, at: r.at }, subs: c.subs });
}

async function check(y: Obj) {
  if (!fresh(y)) return json({ error: y.pending ? "expired" : "state" }, 409);
  if (!(await rpc("yt_try", { p_account: y.id }))) return json({ error: "wait" }, 429);
  const c = await channel({ id: y.pending });
  if (!c) return json({ error: "notfound" }, 404);
  if (!c.description.toUpperCase().includes(String(y.code))) return json({ error: "nocode" }, 409);
  if (c.hidden) return json({ error: "hidden" }, 409);
  const r = await rpc("yt_save", { p_account: y.id, p_channel: y.pending, p_title: c.title, p_subs: c.subs, p_verify: true });
  if (!r || !r.ok) return json({ error: "state" }, 409);
  return json({ ok: true, yt: { title: r.title, subs: r.subs, best: r.best, at: r.at, checked: r.checked }, pending: null });
}

async function refresh(y: Obj) {
  if (!y.channel) return json({ error: "state" }, 409);
  if (!(await rpc("yt_try", { p_account: y.id }))) return json({ error: "wait" }, 429);
  const c = await channel({ id: y.channel });
  if (!c) return json({ error: "notfound" }, 404);
  if (c.hidden) return json(view(y));                  // abonnés cachés après coup : le record vérifié reste
  const r = await rpc("yt_save", { p_account: y.id, p_channel: y.channel, p_title: c.title, p_subs: c.subs, p_verify: false });
  if (!r || !r.ok) return json({ error: "state" }, 409);
  return json({ ...view(y), yt: { title: r.title, subs: r.subs, best: r.best, at: r.at, checked: r.checked } });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method === "GET") {
    try { return await callback(new URL(req.url).searchParams); } catch (e) {
      console.error(String(e));
      return text("Un souci est survenu. Retourne dans l'app Dehors.", 500);
    }
  }
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b: Obj;
  try { b = await req.json(); } catch (_) { return json({ error: "body" }, 400); }
  const key = String((b && b.key) || "");
  if (!KEY_RE.test(key)) return json({ error: "key" }, 403);
  try {
    const y = await rpc("yt_get", { p_key: key });
    if (!y || !y.id) return json({ error: "key" }, 403);
    if (b.action === "state") return json(view(y));
    if (b.action === "unlink") {
      await rpc("yt_unlink", { p_account: y.id });
      return json({ ok: true, yt: null, pending: null });
    }
    if (b.action === "google") return await google(y, String(b.back || ""));
    if (b.action === "google_finish") return await googleFinish(y, String(b.token || ""));
    if (!Deno.env.get("YOUTUBE_API_KEY")) return json({ error: "config" }, 503);
    if (b.action === "start") return await start(y, String(b.channel || ""));
    if (b.action === "check") return await check(y);
    if (b.action === "refresh") return await refresh(y);
    return json({ error: "action" }, 400);
  } catch (e) {
    console.error(String(e));
    if (e instanceof YtError) {
      if (/quota|rateLimit|dailyLimit/i.test(e.reason)) return json({ error: "quota" }, 503);
      if (e.status === 400 || e.status === 403) return json({ error: "config" }, 503);
      return json({ error: "youtube" }, 502);
    }
    return json({ error: "server" }, 500);
  }
});
