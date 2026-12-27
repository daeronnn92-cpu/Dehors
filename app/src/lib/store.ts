// Une valeur gardée hors des écrans (une autorisation, une carte ouverte) : ceux qui la lisent se redessinent quand elle change.
import { useSyncExternalStore } from "react";

export function store<T>(first: T) {
  let v = first;
  const subs = new Set<() => void>();
  const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
  const get = () => v;
  return {
    get,
    set: (n: T) => { if (n !== v) { v = n; subs.forEach((f) => f()); } },
    useValue: () => useSyncExternalStore(sub, get, get),
  };
}
