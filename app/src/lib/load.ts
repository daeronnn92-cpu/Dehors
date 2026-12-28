// Ce qui se charge et peut échouer. L'écran le dit (components/empty.tsx), « Réessayer » recommence, et ça repart tout seul au
// retour dans l'app ou dès que le réseau revient : on n'a jamais à fermer puis rouvrir une page.
import * as Haptics from "expo-haptics";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { AppState } from "react-native";
import { speak } from "./voice";

export interface Load {
  /** Quelque chose n'est pas venu. */
  miss: boolean;
  /** On a touché « Réessayer » : ça cherche. */
  busy: boolean;
  /** « Réessayer » n'a rien donné non plus. */
  again: boolean;
  retry: () => Promise<void>;
}

/** load va chercher, range ce qu'il trouve, et répond vrai si tout est venu. Lancé à l'ouverture, et quand key change. */
export function useLoad(load: () => Promise<boolean>, key = ""): Load {
  const [miss, setMiss] = useState(false);
  const [busy, setBusy] = useState(false);
  const [again, setAgain] = useState(false);
  const get = useEffectEvent(() => load().catch(() => false));
  // Le tour en cours : « Réessayer » qui répond après la fermeture de la page, ou pour celle d'avant, ne compte plus
  const turn = useRef(0);
  useEffect(() => {
    const now = turn;
    let on = true;
    // Un réseau qui traîne : au bout de 9 s, l'écran le dit. Si la réponse finit par arriver, elle s'affiche quand même
    const slow = setTimeout(() => { if (on) setMiss(true); }, 9000);
    get().then((ok) => { clearTimeout(slow); if (on) { setMiss(!ok); if (ok) setAgain(false); } });
    return () => { on = false; clearTimeout(slow); now.current++; };
  }, [key]);
  // Après un échec : dans 10 s, puis de moins en moins souvent (une fois par minute au plus), et à chaque retour dans l'app
  useEffect(() => {
    if (!miss) return;
    let on = true, wait = 10000, t: ReturnType<typeof setTimeout>;
    const go = () => { get().then((ok) => { if (on && ok) { setMiss(false); setAgain(false); } }); };
    const plan = () => { t = setTimeout(() => { if (AppState.currentState === "active") go(); wait = Math.min(wait * 2, 60000); plan(); }, wait); };
    plan();
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") go(); });
    return () => { on = false; clearTimeout(t); sub.remove(); };
  }, [miss]);
  const retry = async () => {
    if (busy) return;
    const n = turn.current;
    setBusy(true);
    // Sans réseau, l'échec est immédiat : on laisse voir que l'app a vraiment essayé
    const [ok] = await Promise.all([load().catch(() => false), new Promise((r) => setTimeout(r, 600))]);
    if (n !== turn.current) return;
    setBusy(false);
    setMiss(!ok);
    setAgain(!ok);
    Haptics.notificationAsync(ok ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {});
    if (!ok) speak("Toujours pas de réponse.");
  };
  return { miss, busy, again, retry };
}
