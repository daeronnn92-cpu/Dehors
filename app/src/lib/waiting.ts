// « Je suis là » sans réseau, dans un coin que le téléphone ne connaît pas (à l'étranger, en montagne) : la position attend
// ici, et les lieux où l'on était se débloquent dès que leur liste arrive. Elle ne quitte pas le téléphone.
import { km, type Coords, type Spot, type Waiting } from "@dehors/core";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { turns } from "./async";
import { spotsHere } from "./spots";
import { store } from "./store";

const KEY = "dehors_attente";
const MAX = 100;
const inTurn = turns();
const some = store(false);
/** Une position attend-elle encore le réseau ? */
export const useWaiting = () => some.useValue();

async function read(): Promise<Waiting[]> {
  try {
    const q = JSON.parse((await AsyncStorage.getItem(KEY)) || "[]");
    return Array.isArray(q) ? q.filter((x) => x && isFinite(x.at) && x.c && isFinite(x.c.latitude) && isFinite(x.c.longitude)) : [];
  } catch { return []; }
}
async function write(q: Waiting[]): Promise<void> {
  await (q.length ? AsyncStorage.setItem(KEY, JSON.stringify(q)) : AsyncStorage.removeItem(KEY));
  some.set(q.length > 0);
}

/** Note une position dont on ne connaît pas encore les lieux. Déjà notée à 20 m de là : la première visite suffit. */
export const keepWaiting = (at: number, c: Coords): Promise<void> =>
  inTurn(async () => {
    const q = await read(), known = q.some((w) => km(w.c.latitude, w.c.longitude, c.latitude, c.longitude) < 0.02);
    await write(known ? q : q.concat({ at, c }).slice(-MAX));
  }).catch(() => {});

/** Reprend les positions en attente, si le réseau est revenu. play : les met dans la progression et l'enregistre. */
export const takeWaiting = (play: (w: Waiting, spots: Spot[]) => Promise<void>): Promise<void> =>
  inTurn(async () => {
    let q = await read();
    some.set(q.length > 0);
    for (; q.length; await write(q)) {
      const { list, sure } = await spotsHere(q[0].c.latitude, q[0].c.longitude);
      if (!sure) return; // toujours pas de réseau : tout reste en attente
      await play(q[0], list);
      q = q.slice(1);
    }
  }).catch(() => {});

/** À la déconnexion : rien ne doit passer au compte suivant. */
export const clearWaiting = (): Promise<void> => inTurn(() => write([])).catch(() => {});
