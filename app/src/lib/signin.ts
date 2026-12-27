// Se connecter, comme dans les autres apps : un code reçu par e-mail, ou Google. Dans les deux cas, Supabase Auth rend une
// session. Elle sert seulement à relier le compte à cette adresse, ou à le retrouver : on la referme aussitôt après, et le
// téléphone continue avec sa propre clé (lib/game.tsx).
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { auth, NetError, SUPA_KEY, SUPA_URL } from "./api";

/** Une session ouverte : son jeton, et l'adresse qu'elle prouve. */
export interface Session { token: string; email: string }

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

/** Les erreurs de Supabase Auth, en mots simples, avec quoi faire. */
export function authErr(e: unknown) {
  const er = e as NetError, c = String(er?.message || ""), st = er?.status || 0;
  if (!st) return "Connexion impossible. Vérifie ton réseau et réessaie.";
  if (st === 429 || /rate_limit/.test(c)) return "Trop de demandes pour l'instant. Réessaie dans quelques minutes.";
  if (/email_address_invalid|validation_failed/.test(c)) return "Cette adresse e-mail n'est pas valide. Vérifie-la.";
  if (/otp_expired|otp|invalid_grant|bad_code|flow_state/.test(c) || st === 403) return "Code incorrect ou expiré. Vérifie les chiffres, ou demande un nouveau code.";
  if (/not_authorized|smtp|email_send/.test(c) || st >= 500) return "L'envoi des e-mails ne marche pas pour l'instant. Réessaie plus tard.";
  return "Ça n'a pas marché. Réessaie dans un instant.";
}

const sessionOf = (s: any, email = ""): Session => {
  if (!s || !s.access_token) { const er = new NetError("session"); er.status = 400; throw er; }
  return { token: String(s.access_token), email: String((s.user && s.user.email) || email) };
};

/** Le temps à attendre entre deux codes, en secondes : c'est la limite de Supabase. */
export const WAIT = 60;
/** Le dernier code demandé. Si l'écran se ferme pendant qu'on va lire son e-mail, on le reprend où on en était. */
export interface Sent { to: string; at: number; again: boolean }
let sent: Sent | null = null;
export const lastSent = () => (sent && Date.now() - sent.at < 15 * 60000 ? sent : null);

/** Envoie un code à 6 chiffres à cette adresse. */
export async function sendCode(email: string, again = false): Promise<Sent> {
  let at = Date.now();
  try { await auth("otp", { email, create_user: true }); } catch (e) {
    // Un code est déjà parti il y a moins d'une minute (sa réponse s'est perdue en route) : il est bon, on passe à la suite
    const left = (e as NetError).wait;
    if (!left) throw e;
    at -= Math.max(0, WAIT - left) * 1000;
  }
  return (sent = { to: email, at, again });
}
/** Vérifie le code reçu. */
export async function checkCode(email: string, code: string): Promise<Session> {
  const s = sessionOf(await auth("verify", { type: "email", email, token: code }), email);
  sent = null; // il ne sert qu'une fois
  return s;
}
/** Referme la session : elle a fini de servir. */
export const closeSession = (s: Session | null) => { if (s) auth("logout", {}, s.token).catch(() => {}); };

/* ---------- Google ---------- */
// Le bouton n'apparaît que si Google est activé dans Supabase (Authentication → Providers) : rien à refaire dans l'app ce
// jour-là. Pas dans Expo Go, dont l'adresse de retour change avec le Wi-Fi.
const canGoogle = Platform.OS !== "web" && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
let googleOn = false, asking: Promise<void> | null = null;

function askGoogle(): Promise<void> {
  if (!canGoogle) return Promise.resolve();
  asking = asking || fetch(SUPA_URL + "/auth/v1/settings", { headers: { apikey: SUPA_KEY } }).then((r) => r.json())
    .then((j) => { googleOn = !!(j && j.external && j.external.google); })
    .catch(() => { asking = null; }); // hors ligne : on redemandera
  return asking;
}

/** Vrai quand on peut se connecter avec Google. Appelé un écran plus tôt, il évite que le bouton surgisse après coup. */
export function useGoogle(): boolean {
  const [on, setOn] = useState(googleOn);
  useEffect(() => {
    let here = true;
    askGoogle().then(() => { if (here) setOn(googleOn); });
    return () => { here = false; };
  }, []);
  return on;
}

/** Ouvre Google, puis échange le code du retour contre une session (PKCE : volé, ce code ne servirait à rien). null : annulé. */
export async function withGoogle(): Promise<Session | null> {
  const back = Linking.createURL("connexion");
  const secret = Array.from(Crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, secret, { encoding: Crypto.CryptoEncoding.BASE64 });
  const challenge = hash.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const res = await WebBrowser.openAuthSessionAsync(
    SUPA_URL + "/auth/v1/authorize?provider=google&redirect_to=" + encodeURIComponent(back) + "&code_challenge=" + challenge + "&code_challenge_method=s256", back);
  if (res.type !== "success") return null;
  const q = Linking.parse(res.url.replace("#", res.url.includes("?") ? "&" : "?")).queryParams || {};
  if (q.error === "access_denied") return null;
  const code = Array.isArray(q.code) ? q.code[0] : q.code;
  if (!code) { const er = new NetError(String(q.error_code || q.error || "google")); er.status = 400; throw er; }
  return sessionOf(await auth("token?grant_type=pkce", { auth_code: code, code_verifier: secret }));
}
