// Deux petits outils pour ce qui prend du temps.

/** Une chose à la fois : deux lectures-écritures du téléphone qui se croisent perdraient l'une des deux. */
export function turns() {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(f: () => Promise<T>): Promise<T> => {
    const p = last.then(f, f);
    last = p.catch(() => {});
    return p;
  };
}

/** Attend p, mais pas plus de ms millisecondes (null : trop long). */
export const inTime = <T>(p: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([p, new Promise<null>((r) => { setTimeout(() => r(null), ms); })]);
