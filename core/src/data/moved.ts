// Les lieux mythiques que l'app place mieux que le site (vérifiés le 29/12/2026 sur OpenStreetMap et Wikipédia). Un lieu se
// valide là où tout le monde va vraiment, sans danger : avant, il fallait descendre au fond du Grand Canyon, et le haut de
// l'escalier de la dune du Pilat ne comptait pas. Le site garde ses points (`PWA_SITES`) ; identifiants et paliers ne
// changent jamais.
// id → [lat, lng, rayon en m, et quand ce point n'est pas l'entrée : là où mène « Itinéraire »]
export const MOVED: Record<string, [lat: number, lng: number, radiusM: number, go?: [lat: number, lng: number]]> = {
  grandcanyon: [36.06596, -112.1168, 6000], // le belvédère de Yavapai, au bord
  niagara: [43.07923, -79.0788, 1500], // Table Rock, devant les chutes : le point était à 4 km
  pilat: [44.59927, -1.20563, 1200], // le haut de l'escalier
  fournaise: [-21.22227, 55.68917, 4000], // le pas de Bellecombe, et le cratère quand son sentier est ouvert
  gavarnie: [42.735, -0.01, 4800], // du village jusqu'à la Grande Cascade
  verdon: [43.7496, 6.3285, 9000, [43.79134, 6.39927]], // du point Sublime au pont du Galetas
  calanques: [43.205, 5.485, 3900, [43.23115, 5.4439]], // de Morgiou à Port-Miou ; on y va par Luminy
  goldengate: [37.8199, -122.4783, 1500, [37.83229, -122.47964]], // jusqu'aux deux belvédères : jamais au volant
  muraille: [40.35431, 116.00696, 1700], // Badaling, de l'entrée aux dernières tours
  gizeh: [29.9792, 31.1342, 1600], // avec le Sphinx et le point de vue sur les trois pyramides
  merzouga: [31.13, -3.99, 10000, [31.09992, -4.01409]], // toutes les dunes ; on y va par le village
  burjarab: [25.1412, 55.1853, 1300, [25.14811, 55.1941]], // depuis la plage publique : l'hôtel est fermé aux curieux
  croisette: [43.5505, 7.023, 800], // du palais des Festivals au Martinez
  rodeo: [34.0688, -118.4025, 400], // toute la partie des boutiques
  montblanc: [45.8786, 6.8873, 400, [45.9178, 6.8698]], // on y monte en téléphérique, depuis Chamonix
};
