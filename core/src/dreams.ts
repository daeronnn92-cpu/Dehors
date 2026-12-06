// Le premier lancement : « Qu'est-ce que tu rêves de faire ? ». Chaque rêve proposé est un haut fait qui existe
// déjà (mêmes identifiants, mêmes points) : choisi, il va dans Ma liste de rêves, à cocher le jour où c'est fait.
// Des envies variées (sport, voyage, nature, culture, courage, projets), pour que chacun s'y retrouve.

/** Un rêve proposé : le haut fait, et ce qu'en dit la pastille (court, pour en mettre deux ou trois par ligne). */
export interface Dream { id: string; label: string; emoji: string }

export const DREAMS: Dream[] = [
  { id: "honneur:nature:aurore", label: "Aurore boréale", emoji: "🌌" },
  { id: "honneur:social:solo", label: "Voyager seul", emoji: "🎒" },
  { id: "honneur:sport:marathon", label: "Un marathon", emoji: "🏃" },
  { id: "honneur:culture:langue", label: "Une autre langue", emoji: "🗣️" },
  { id: "ville:New York", label: "New York", emoji: "🗽" },
  { id: "honneur:sport:saut", label: "Parachute", emoji: "🪂" },
  { id: "honneur:culture:instrument", label: "Un instrument", emoji: "🎸" },
  { id: "honneur:defis:roadtrip", label: "Road trip", emoji: "🚗" },
  { id: "site:gizeh", label: "Les pyramides", emoji: "🏜️" },
  { id: "honneur:carriere:entreprise", label: "Mon entreprise", emoji: "🚀" },
  { id: "honneur:nature:baleine", label: "Une baleine", emoji: "🐋" },
  { id: "honneur:carriere:conference", label: "Parler en public", emoji: "🎤" },
  { id: "site:machupicchu", label: "Machu Picchu", emoji: "⛰️" },
  { id: "honneur:nature:safari", label: "Un safari", emoji: "🦁" },
  { id: "honneur:mental:peur", label: "Vaincre une peur", emoji: "💪" },
];
