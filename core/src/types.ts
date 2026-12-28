export interface Unlock { at: number }

/** Un défi du jour relevé : le haut fait sur l'honneur et l'heure de la photo. */
export interface DailyDone { id: string; at: number }

export interface Checkin {
  city: string | null;
  lat: number;
  lng: number;
  at: number;
  /** Altitude en mètres, seulement si le téléphone la donne assez précise. */
  alt?: number;
}

/** Une ligne de Ma liste : un haut fait (id) ou une idée perso (t). at : l'heure où elle a été notée ; done : cochée.
 *  Dans l'app seulement, un : décochée ; up : notée de nouveau sur un autre téléphone (at garde la première date). */
export interface ListItem { id?: string; t?: string; at: number; done?: boolean | number; un?: number; up?: number }

export interface Profile { avatar: string; color: string; title: string; bio: string; showcase: string[]; _t: number }

/** Ligne compacte d'un incontournable, telle que le serveur la renvoie. */
export type SpotRow = unknown[];

/** La progression d'un joueur : c'est ce qui est enregistré sur le téléphone et envoyé à `save`. */
export interface State {
  pseudo: string;
  unlocked: Record<string, Unlock>;
  /** Récompenses Dehors+ gagnées sans l'abonnement : elles attendent la fin de leur saison. */
  earned: Record<string, Unlock>;
  checkins: Checkin[];
  home: { lat: number; lng: number } | null;
  days: string[];
  list: ListItem[];
  listName: string;
  /** L'heure du dernier changement de nom de la liste (app). */
  nameAt?: number;
  /** Les lignes supprimées de la liste (app) : leur clé (listKey) et l'heure. Négative : remise avec « Annuler ».
   *  Sans cette trace, un autre téléphone les remettait. */
  gone?: Record<string, number>;
  spots: Record<string, SpotRow>;
  /** Heures de la journée où une position a été validée (un bit par heure). */
  hrs: number;
  profile: Profile;
  rankSeen?: number;
  /** Les villes faites à 100 % (titre « Légende de… »), avec la date. */
  legends?: Record<string, Unlock>;
  /** Les défis du jour relevés en photo, par jour (« 2026-12-07 ») : le haut fait et l'heure. */
  daily?: Record<string, DailyDone>;
  [extra: string]: unknown;
}

export interface Spot {
  qid: string; name: string; lat: number; lng: number; cat: string; tier: number; r: number; kind: string;
  city: string; fr: string; en: string; img: string; descr: string; com: string;
}

/** Un lieu partenaire (table venues). */
export interface Venue { code: string; name: string; cat: string; city?: string; lat?: number; lng?: number }

export interface Facts {
  cities: number; countries: number; maxDist: number; venues: Record<string, number>; citiesSameDay: number;
  weekend: boolean; streak: number; count: number; allOthers: boolean;
  season: { villes: number; sites: number; tout: number; jours: number; [k: string]: number };
  cityWeeks: number; seasonTypes: number; years: number; countryYears: number; memberDays: number; maxPerDay: number;
  activeDays: number; points: number; secured: boolean; seasonPlus: number; hours: number; twoCountries: boolean;
  altSwing: boolean; listN: number; listDone: number;
}

export interface Achievement {
  id: string;
  cat: string;
  sub: string;
  title: string;
  desc: string;
  /** Le titre et la description de la PWA, quand l'app les écrit autrement (words.ts) : la recherche les comprend encore. */
  alt?: string;
  tier?: number;
  pts: number;
  icon?: string;
  gps?: boolean;
  honor?: boolean;
  hidden?: boolean;
  legacy?: boolean;
  season?: string;
  plus?: boolean;
  phone?: boolean;
  crit?: string[];
  spot?: Spot;
  test?: ((f: Facts) => boolean) | null;
  prog?: ((f: Facts) => [number, number]) | null;
}

/** Ce qui entoure le calcul : l'heure, les lieux partenaires et l'état du compte. */
export interface Ctx {
  state: State;
  now: number;
  venues: Venue[];
  /** Dehors+ existe (PLUS_ON dans la PWA). */
  plusOn: boolean;
  /** On peut relier son compte à un e-mail ou à Google (AUTH_ON). */
  authOn: boolean;
  /** Le parcours premium de la saison en cours est ouvert (abonné ou Pass Saison). */
  seasonPlusOK: boolean;
  /** Le compte est relié à un e-mail (débloque Coffre-fort). */
  secured: boolean;
}

/** Ce qui s'est passé pendant un calcul : à montrer au joueur (notification, son, vibration). */
export type GameEvent =
  | { type: "unlock"; a: Achievement }
  | { type: "earned"; a: Achievement };
