// Les textes des hauts faits revus pour l'app (relecture du 28/12/2026). Les données viennent toujours de la PWA
// (game.json) : ici, seulement ce que l'app écrit autrement. Identifiants, points et paliers ne changent jamais.
// Règles : la description commence par un verbe et tient en une phrase courte, sans jargon ni point final ; elle va à
// tout le monde (« en solo » plutôt que « seul ») et dit vrai (« six merveilles » quand il y en a six).
// Et surtout, elle ne met personne en danger, mineurs compris : l'eau est surveillée, la montagne se fait par un sentier ou
// avec un guide, la nuit à plusieurs, jamais avec des inconnus, jamais d'alcool. Les défis retirés sont dans safe.ts.
import { fmt } from "./util";
import type { Achievement } from "./types";

const days = (n: number) => "Valider ta position " + n + " jours de suite";
const inAll = (n: number) => "Valider ta position " + n + " jours en tout";
const years = (n: number) => "Valider ta position pendant " + n + " années différentes";
const weeks = (n: number) => "Découvrir une nouvelle ville par semaine, " + n + " semaines en tout";
const season = (n: number) => "Valider ta position " + n + " jours cette saison";
const far = (n: number) => "Valider ta position à plus de " + fmt(n) + " km de la toute première";

/** Identifiant → [titre, description]. "" : on garde celui de la PWA. Une saison s'écrit sans son année (saison:noel). */
export const WORDS: Record<string, [title: string, desc: string]> = {
  // Sport
  "honneur:sport:triathlon": ["Triathlète", ""],
  "honneur:sport:baignade": ["", "Te baigner dans une zone surveillée : mer, lac ou rivière"],
  "honneur:sport:plongee": ["", "Faire une plongée sous-marine avec un club"],
  "honneur:sport:kayak": ["", "Faire du kayak ou du paddle, avec un gilet de sauvetage"],
  "honneur:sport:calanque_kayak": ["", "Pagayer jusqu'à une calanque, avec un gilet de sauvetage"],
  "honneur:sport:rafting": ["", "Descendre une rivière en rafting avec un guide"],
  "honneur:sport:nage1k": ["", "Nager 1 km d'une traite à la piscine"],
  "honneur:sport:traversee": ["", "Finir une traversée à la nage lors d'une course officielle"],
  "honneur:sport:kite": ["", "Prendre un cours de kitesurf"],
  "honneur:sport:parapente": ["", "Voler en parapente avec un moniteur"],
  "honneur:sport:saut": ["", "Faire un saut en parachute avec un moniteur"],
  "honneur:sport:saut_elastique": ["", "Sauter à l'élastique avec des professionnels"],
  "honneur:sport:escalade": ["", "Faire une séance d'escalade en salle ou avec un guide"],
  "honneur:sport:via": ["", "Faire une via ferrata avec casque, baudrier et longes"],
  "honneur:sport:sommet": ["", "Arriver au sommet d'une montagne par un sentier balisé"],
  "honneur:sport:4000": ["", "Gravir un sommet de plus de 4 000 m avec un guide"],
  "honneur:sport:kili": ["", "Gravir le Kilimandjaro avec un guide"],
  "honneur:sport:nouveau": ["Première fois", "Essayer un sport que tu n'as jamais pratiqué"],
  "honneur:sport:salle30": ["Abonnement rentabilisé", ""],
  "honneur:sport:tennis": ["Jeu, set et match", "Jouer un match de tennis ou de padel"],
  "honneur:sport:golf": ["", "Faire un parcours de golf"],
  "honneur:sport:sq2x": ["", "Faire un squat à deux fois ton poids, avec un coach"],
  "honneur:sport:dc100": ["", "Soulever 100 kg au développé couché, avec quelqu'un à côté"],
  "honneur:sport:surf": ["", "Prendre une vague en surf, sur une plage surveillée"],
  "honneur:sport:surf_basque": ["", "Surfer sur une plage surveillée de la côte basque"],
  "honneur:sport:noire": ["", "Descendre une piste noire, casque sur la tête"],
  "honneur:sport:gr20": ["", "Finir le GR20 en Corse, à plusieurs"],
  "honneur:sport:equitation": ["", "Monter à cheval dans un centre équestre"],
  "honneur:sport:wingsuit": ["Comme un oiseau", "Voler en soufflerie"],
  "honneur:sport:central_park": ["", "Faire le tour de Central Park à vélo"],
  // Food
  "honneur:food:cuisine": ["", "Goûter la cuisine d'un pays pour la première fois"],
  "honneur:food:marche": ["", "Faire tes courses au marché"],
  "honneur:food:streetfood": ["", "Manger de la cuisine de rue à l'étranger"],
  "honneur:food:3etoiles": ["", "Manger dans un restaurant trois étoiles"],
  "honneur:food:omakase": ["", "Laisser un chef japonais choisir tout ton menu"],
  "honneur:food:bouchon": ["", "Manger dans un bouchon, à Lyon"],
  "honneur:food:vin": ["Dans les vignes", "Visiter une cave ou un vignoble"],
  "honneur:food:pub": ["Au pub", "Manger dans un vrai pub"],
  "honneur:food:biergarten": ["", "Manger un bretzel dans un biergarten"],
  "honneur:food:tipunch": ["Jus de canne", "Goûter un jus de canne aux Antilles"],
  "honneur:food:cueillette": ["", "Cueillir des fruits à la ferme"],
  // Culture et nature
  "honneur:culture:cinema": ["", "Aller au cinéma en solo"],
  "honneur:culture:instrument": ["", "Jouer un morceau entier sur un instrument"],
  "honneur:culture:ferryboat": ["Ferry-boat", "Traverser le Vieux-Port en ferry-boat"],
  "honneur:culture:festival_avignon": ["", "Voir un spectacle au Festival d'Avignon"],
  "honneur:culture:marche_noel": ["Noël en Alsace", ""],
  "honneur:nature:coucher": ["L'heure dorée", ""],
  "honneur:nature:neige": ["Bonhomme de neige", ""],
  "honneur:nature:ocean": ["Mer et océan", "Voir la Méditerranée et l'Atlantique"],
  "honneur:nature:lac": ["", "Faire le tour d'un lac de montagne"],
  "honneur:nature:volcan": ["", "Monter sur un volcan par un sentier ouvert au public"],
  "honneur:nature:glacier": ["", "Voir un glacier de près, depuis un sentier"],
  "honneur:nature:desert": ["", "Marcher dans un désert avec un guide"],
  "honneur:nature:bivouac": ["", "Dormir à la belle étoile à plusieurs, là où c'est permis"],
  "honneur:nature:ramassage": ["", "Ramasser des déchets dans la nature, avec des gants"],
  "honneur:nature:frontale": ["", "Faire une balade de nuit à plusieurs, à la lampe frontale"],
  // Argent et carrière
  "honneur:argent:invest": ["", "Faire ton premier investissement en Bourse"],
  "honneur:argent:pea": ["", "Ouvrir un PEA, un plan d'épargne en actions"],
  "honneur:argent:locatif": ["", "Mettre un logement en location"],
  "honneur:argent:premier_client": ["", "Recevoir le paiement de ton premier client"],
  "honneur:argent:ca10k": ["Premiers 10 000", ""],
  "honneur:argent:ca100k": ["Cap des 100 000", ""],
  "honneur:argent:dep1m": ["", "Dépenser 1 million d'euros en un an"],
  "honneur:carriere:entretien": ["", "Passer un entretien d'embauche"],
  "honneur:carriere:salon": ["Carnet d'adresses", "Aller à un salon professionnel"],
  "honneur:carriere:demission": ["", "Quitter ton travail pour lancer ton projet"],
  // Rencontres
  "honneur:social:inconnu": ["", "Discuter 5 minutes avec quelqu'un que tu croises souvent"],
  "honneur:social:ami": ["Nouvelle amitié", "Te lier d'amitié avec quelqu'un"],
  "honneur:social:appel": ["", "Appeler quelqu'un que tu as perdu de vue"],
  "honneur:social:club": ["", "Rejoindre un club ou une association"],
  "honneur:social:rencontre": ["", "Rencontrer quelqu'un qui joue à Dehors"],
  "honneur:social:compliment": ["Un mot gentil", "Faire un compliment sincère à quelqu'un de ton entourage"],
  "honneur:social:aide": ["", "Rendre service à quelqu'un de ton quartier"],
  "honneur:social:voyage_amis": ["Toute la bande", ""],
  "honneur:social:solo": ["Aventure en solo", "Partir en voyage en solo"],
  "honneur:social:covoiturage": ["", "Partager un trajet en voiture avec des gens que tu connais"],
  "honneur:social:quiz": ["Bonne réponse", "Participer à une soirée quiz"],
  "honneur:social:groupe": ["", "Faire une sortie avec un club : rando, course ou visite"],
  // Bien-être
  "honneur:mental:journal": ["", "Tenir un journal 7 jours de suite"],
  "honneur:mental:digital": ["", "Passer un week-end sans réseaux sociaux"],
  "honneur:mental:peur": ["", "Affronter une de tes peurs, sans te mettre en danger"],
  "honneur:mental:gratitude": ["", "Noter 3 bonnes choses par jour pendant une semaine"],
  "honneur:mental:sommeil": ["", "Dormir 8 heures par nuit, 7 nuits de suite"],
  "honneur:mental:matin": ["", "Te lever à 5 h tous les jours pendant une semaine"],
  "honneur:mental:sucre": ["", "Passer une semaine sans sucre ajouté"],
  "honneur:mental:alcool": ["Régime sec", "Passer un mois sans alcool"],
  "honneur:mental:eau": ["", "Boire 2 litres d'eau par jour pendant une semaine"],
  "honneur:mental:table_solo": ["", "Manger en solo au restaurant, sans téléphone"],
  // Luxe
  "honneur:luxe:first": ["", "Voler en première classe"],
  "honneur:luxe:circuit": ["", "Conduire sur un circuit"],
  "honneur:luxe:supercar": ["", "Conduire une supercar lors d'un stage de pilotage"],
  "honneur:luxe:fashion": ["", "Assister à un défilé de mode"],
  // Défis
  "honneur:defis:transport": ["", "Passer une semaine sans voiture"],
  "honneur:defis:autostop": ["", "Faire de l'auto-stop"],
  "honneur:defis:hemisphere": ["Plein sud", "Passer dans l'hémisphère Sud"],
  "honneur:defis:dernier_minute": ["", "Partir en voyage sur un coup de tête, en famille ou entre amis"],
  "honneur:defis:couchsurfing": ["", "Dormir dans une chambre d'hôtes"],
  "honneur:defis:oui": ["Pourquoi pas ?", "Essayer une activité proposée par un proche"],
  "honneur:defis:100defis": ["Cent hauts faits", ""],
  "honneur:defis:billet": ["", "Découvrir une nouvelle ville en train"],
  "honneur:defis:chemin": ["", "Rentrer chez toi par un nouveau chemin, en plein jour"],
  // Créateurs
  "honneur:createurs:ttcreator": ["", "Gagner de l'argent avec TikTok"],
  "honneur:createurs:sponso": ["", "Signer ton premier partenariat rémunéré"],
  "honneur:createurs:merch": ["", "Vendre tes propres produits dérivés"],
  "honneur:createurs:invitepod": ["", "Participer à un podcast ou à une émission"],
  "honneur:createurs:rencontre_yt": ["En chair et en os", "Voir sur scène quelqu'un que tu suis en ligne"],
  "honneur:createurs:meetup": ["", "Organiser un événement public avec ta communauté"],
  // Mesurés par le téléphone. La vitesse se dépasse dans un train ou un avion, jamais au volant
  "tel:equinoxe": ["", "Sortir un jour d'équinoxe, quand le jour dure autant que la nuit"],
  "tel:v250": ["", "Dépasser 250 km/h, à bord d'un train"],
  "tel:v600": ["", "Dépasser 600 km/h, à bord d'un avion"],
  // Une position se valide aussi de chez soi : pas besoin d'être dehors en pleine nuit
  "tel:horloge": ["", "Valider ta position à chacune des 24 heures, même de chez toi"],
  noctambule: ["", "Valider ta position entre 22 h et 2 h, même de chez toi"],
  minuit: ["", "Valider ta position entre minuit et minuit cinq, même de chez toi"],
  "tel:alt3000": ["", "Monter à plus de 3 000 m d'altitude, en téléphérique par exemple"],
  "tel:sud": ["", "Valider ta position dans l'hémisphère Sud"],
  // Jalons, rythme et secrets : ce qui compte, c'est une position validée dans la journée
  "dist:100": ["", far(100)],
  "dist:500": ["", far(500)],
  "dist:1000": ["", far(1000)],
  "dist:5000": ["L'autre bout du monde", far(5000)],
  offmap: ["", "Valider ta position loin de toutes les villes de Dehors"],
  serie7: ["", days(7)],
  coffre: ["", "Ajouter ton e-mail à ton compte"],
  mille: ["", "Atteindre 1 000 points"],
  dixmille: ["", "Atteindre 10 000 points"],
  cent: ["", "Débloquer tous les hauts faits"],
  "long:serie30": ["", days(30)],
  "long:serie100": ["", days(100)],
  "long:serie365": ["", days(365)],
  "long:actif50": ["Cinquante jours", inAll(50)],
  "long:actif100": ["", inAll(100)],
  "long:actif365": ["", inAll(365)],
  "long:semaines12": ["", weeks(12)],
  "long:semaines52": ["", weeks(52)],
  "long:saisons4": ["", "Sortir au printemps, en été, en automne et en hiver"],
  "long:annees3": ["", years(3)],
  "long:annees10": ["", years(10)],
  "long:paysan": ["", "Découvrir un nouveau pays par an, 3 années en tout"],
  // Liste de rêves (« Ma liste » dans la PWA)
  "liste:n10": ["", "Noter 10 rêves dans ta liste"],
  "liste:d10": ["", "Réaliser 10 rêves de ta liste"],
  "liste:d100": ["Cent rêves", "Réaliser 100 rêves de ta liste"],
  // Saisons
  "saison:assidu": ["", season(20)],
  "saison:inarretable": ["", season(60)],
  "saison:p_jours": ["", season(10)],
  "saison:noel": ["", "Flâner dans un marché de Noël"],
  "saison:jardin": ["Semis de printemps", "Planter une fleur, un légume ou un arbre"],
  "saison:vide": ["Bonnes affaires", "Chiner dans un vide-grenier ou une brocante"],
  "saison:etoiles_ete": ["", "Voir des étoiles filantes"],
  "saison:glace": ["", "Goûter les glaces de 5 glaciers différents"],
  "saison:patin": ["", "Patiner sur une patinoire"],
  "saison:raquettes": ["", "Faire une sortie en raquettes ou à ski sur un parcours balisé"],
  "saison:p_refuge": ["", "Dormir dans un refuge de montagne gardé"],
  "saison:p_cascade": ["", "Voir une cascade gelée, depuis un sentier"],
  "saison:p_ciel": ["", "Observer le ciel étoilé loin des villes, à plusieurs"],
  "saison:p_nuages": ["", "Voir une mer de nuages depuis un belvédère"],
  "saison:brume": ["", "Te promener un matin de brume"],
  "saison:p_aube": ["", "Voir le soleil se lever depuis un sommet, à plusieurs"],
  "saison:p_frontale": ["", "Randonner de nuit à plusieurs, à la lampe frontale"],
  "saison:p_paddle": ["", "Faire du kayak ou du paddle, avec un gilet de sauvetage"],
  "saison:baignade_ete": ["", "Te baigner 5 fois cet été, là où c'est surveillé"],
  "saison:bivouac_ete": ["", "Dormir dehors à plusieurs, là où c'est permis"],
  "saison:p_via": ["Sur le câble", "Faire une via ferrata avec casque, baudrier et longes"],
  // L'été 2027 sera le premier : personne n'a pu gagner ces deux-là (« Baignade sauvage » et « Bain de minuit » dans la PWA)
  "saison:p_sauvage": ["Au bord de l'eau", "Marcher au bord d'une rivière ou d'un lac de montagne"],
  "saison:p_minuit": ["Astronome d'un soir", "Regarder le ciel dans un télescope"],
  "saison:cueillette_automne": ["", "Ramasser des châtaignes, des noix ou des pommes"],
  "saison:p_champi": ["", "Cueillir des champignons, puis les montrer en pharmacie"],
  "saison:p_brame": ["", "Écouter le brame du cerf lors d'une sortie guidée"],
  // Grands accomplissements
  "meta:merveilles": ["Six merveilles", "Voir six merveilles du monde"],
  "meta:parisien": ["", "Voir les grands monuments de Paris"],
  "meta:capitales": ["", "Visiter 10 grandes capitales d'Europe"],
  "meta:tdm": ["", "Découvrir une ville sur chaque continent"],
  "meta:nature_sauvage": ["", "Voir les grands paysages de France"],
  "meta:couronne": ["", "Finir un marathon et un triathlon, et gravir un sommet de 4 000 m"],
  "meta:esprit": ["", "Poser les bases d'un mental solide"],
  "meta:fortune": ["", "Franchir toutes les étapes vers le million"],
  // Lieux mythiques
  "site:mucem": ["Mucem", "Traverser la passerelle du Mucem"],
  "site:montblanc": ["", "Monter à l'aiguille du Midi, face au mont Blanc"],
  "site:fournaise": ["", "Voir le Piton de la Fournaise depuis le pas de Bellecombe"],
  "site:grandcanyon": ["", "Contempler le Grand Canyon depuis un belvédère"],
  "site:merzouga": ["", "Voir les grandes dunes du Sahara, à Merzouga"],
};

/** La clé d'un haut fait dans WORDS : une saison perd son année (saison:hiver-2026:noel → saison:noel). */
export const wordKey = (id: string): string => (id.startsWith("saison:") ? "saison:" + id.split(":")[2] : id);

/** Pose les textes de l'app. L'ancien texte reste dans `alt`, pour que la recherche trouve toujours ses mots. */
export function reword(L: Achievement[]): Achievement[] {
  L.forEach((a) => {
    const w = WORDS[wordKey(a.id)] || (a.id.startsWith("lieu:") ? ["", a.desc.replace("Lieu taggé", "Lieu partenaire")] : null);
    if (!w) return;
    a.alt = a.title + " " + a.desc;
    if (w[0]) a.title = w[0];
    if (w[1]) a.desc = w[1];
  });
  return L;
}
