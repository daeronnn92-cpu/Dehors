# Dehors

Les hauts faits de la vraie vie : villes, lieux mythiques, sport, food, culture. Sors, explore, collectionne.

- Site en ligne : https://dehors-sandy.vercel.app
- Le site est dans le dossier `dehors-site` : chaque envoi sur la branche `main` le met à jour automatiquement sur Vercel.

## Base de données (Supabase)

- Le schéma est dans `supabase/schema.sql` (comptes, classement public, progression privée, lieux partenaires), complété par `supabase/02_comptes_relies.sql` (une clé par appareil, comptes reliés à Google ou à une adresse e-mail).
- Pas de mot de passe : dans l'app iPhone, on se connecte avec son e-mail et un code à 6 chiffres. Derrière, chaque téléphone a sa clé, le **code de récupération** (16 caractères), qui sert de secours. La base n'en garde qu'une empreinte. Ce code permet de retrouver sa progression sur un autre appareil (onglet Profil → Ton compte).
- L'app n'écrit jamais directement dans les tables : elle passe par des fonctions qui vérifient le code du joueur. Seuls le classement et les lieux (sans leur code secret) sont lisibles publiquement.
- Les positions envoyées en ligne sont arrondies à environ 1 km.
- L'adresse du projet et sa clé publiable se règlent en haut du script de `dehors-site/index.html` (`SUPA_URL`, `SUPA_KEY`). Tant qu'elles sont vides, l'app garde tout sur le téléphone.
- Donner l'accès à l'espace établissements : `insert into public.admins (id) select id from public.players where lower(pseudo) = lower('TonPseudo');`
- Connexion Google / e-mail (Supabase Auth) : elle sert seulement à relier un compte ou à le retrouver sur un autre appareil, puis la session est refermée. Elle s'active avec `AUTH_EMAIL` et `AUTH_GOOGLE` en haut du script, une fois l'envoi d'e-mails et le client Google configurés dans Supabase.
- La demande « Sécurise ta progression » arrive après le 5e haut fait (une fois les notifications terminées), puis seulement à un nouveau rang ou 10 hauts faits plus tard, jamais deux fois en 3 jours, 4 fois au plus. Sécuriser son compte débloque le haut fait « Coffre-fort ».

## Incontournables, fiche lieu, Ma liste, défis du téléphone

- **Incontournables** : les lieux les plus connus autour de chaque ville du catalogue (monuments, musées, parcs, plages, quartiers…), tirés de Wikidata et classés par notoriété (nombre d'éditions de Wikipédia). Ils se débloquent par GPS comme les lieux mythiques (150 m pour un monument, plus pour un parc, une île ou un massif). 10 points, 25 pour les plus célèbres ou les plus difficiles d'accès.
  - Base : `supabase/04_incontournables.sql` (table `spots`, fonctions `spots_city`, `spots_near`, `spots_search`). La position envoyée pour chercher les lieux proches est arrondie à environ 1 km.
  - Construction : `supabase/05_incontournables_wikidata.sql`, en tâche de fond (pg_cron, une étape par minute) ; elle s'arrête d'elle-même une fois toutes les villes faites. Les doublons des lieux mythiques de l'app sont cachés : même élément Wikidata que leur article Wikipédia, ou même nom tout près (`supabase/06_liens_lieux_mythiques.sql`).
  - Parcs et nature : `supabase/07_parcs_et_nature.sql` ajoute autour de chaque ville les parcs, jardins, bois, plages, lacs, zoos et points de vue les plus remarquables (connus, protégés ou grands), même peu connus à l'étranger, comme le Parc de Sceaux. Dans la liste d'une ville, un lieu de nature revient tous les trois lieux.
  - Lieux de mémoire : les camps de concentration, les ghettos et les mémoriaux de la Shoah ne sont pas des hauts faits. Ils restent cachés à chaque construction, comme quelques faux lieux (un programme, un geste) : `supabase/09_lieux_de_memoire.sql`.
  - Ni danger, ni interdit : les lieux fermés au public, privés, dans un port, sur une autoroute ou réservés aux alpinistes sont cachés de la même façon, avec leur raison, car des mineurs peuvent jouer : `supabase/14_lieux_a_eviter.sql`. Ceux qui attendent une décision sont dans `docs/contenu-a-valider.md`.
- **Fiche lieu** (incontournables, lieux mythiques, villes) : photos de Wikimedia Commons avec leur auteur et leur licence, résumé de Wikipédia, carte OpenStreetMap, boutons « Itinéraire » et « Google Maps ». Ces contenus sont chargés directement depuis Wikipédia, Wikimedia Commons et OpenStreetMap par le téléphone, à l'ouverture de la fiche.
- **Recherche** : en haut de l'accueil et des hauts faits. Elle comprend les villes, les pays, les lieux célèbres par leur nom (« Longchamp ») et les envies dans une ville (« musée Marseille », « plage à Nice »).
- **Ma liste** : la liste des choses à faire (« 100 choses à faire avant mes 30 ans »…), avec ses propres idées, les hauts faits et les lieux qu'on y ajoute, des packs tout prêts et trois hauts faits (Rêveur, Coché !, Cent choses).
- **Spécialités et expériences locales** : une cinquantaine d'exploits sur l'honneur rattachés à leurs villes (bouillabaisse à Marseille, tram 28 à Lisbonne, onsen au Japon…).
- **Villes** : 287 villes dans 65 pays. Les 138 villes d'Europe les plus touristiques (Liverpool, Grenade, Pise, Salzbourg, Cracovie, Tallinn…) sont arrivées le 5/12/2026, avec leurs incontournables et leurs parcs, construits sur le serveur comme pour les autres.
- **Défis détectés par le téléphone** : lever et coucher du soleil, pleine lune, solstices, équinoxes (calculés depuis la position et l'heure), altitude, grand écart d'altitude, vitesse (compteur), méridien de Greenwich, équateur, tropiques, cercle polaire, hémisphère sud, deux pays le même jour, zone blanche, tour du cadran. Apple Santé et l'Apple Watch ne sont accessibles qu'à une app native : ils viendront avec la version App Store.

## Donner envie de revenir (app iPhone)

- **Série de jours dehors** : une flamme en haut de l'accueil compte les jours de suite avec une position validée (« Je suis là »). Grise, elle rappelle que la série s'arrête à minuit ; jaune, aujourd'hui compte déjà. Les hauts faits de série (7, 30, 100 et 365 jours) existaient déjà.
- **Rappel du soir** : à 19 h, une notification si la série risque de s'arrêter. Proposé sur l'accueil après la première validation, et réglable dans le profil. C'est une notification programmée sur le téléphone : rien ne part vers un serveur. Elle marche dans Expo Go.
- **Collections** : chaque ville a sa collection (la ville, ses lieux mythiques, ses incontournables et ses expériences locales), rangée en albums par thème (lieux mythiques, monuments, musées, parcs et jardins, bord de l'eau, sommets et grottes, places et quartiers, scènes, stades, expériences locales ; 3 hauts faits au moins par album). Médaille de bronze au quart, d'argent à la moitié, d'or quand tout est fait. Les médailles s'annoncent quand on les gagne. On les voit dans le profil (« Tes collections »), sur la fiche d'un lieu et sur l'écran de la collection, où ce qui reste à faire est trié du plus proche au plus loin.
- **Légendes** : finir toute la collection d'une ville donne le titre « Légende de Marseille » (« d'Étretat », « du Caire »), avec une couronne d'or. Le titre reste, même si de nouveaux lieux arrivent ensuite dans la ville. Il se choisit dans le profil et s'affiche au classement.
- **Titres des défis les plus durs** : 17 hauts faits Légendaires donnent maintenant un titre (Sub 3, Ultra-traileur, Ironman, Toit de l'Afrique, Nomade, Long-courrier, Explorateur polaire, Cent jours dehors…). La fiche d'un haut fait montre le titre qu'il rapporte.
- **Plus tard, avec la version TestFlight** : l'alerte quand on passe près d'un lieu à débloquer (elle demande la position en arrière-plan) et le suivi par Apple Santé et l'Apple Watch. Expo Go ne permet ni l'un ni l'autre.

## Classement et triche

- **Le classement ne compte que ce qui est prouvé** : villes, pays et lieux (GPS), défis détectés par le téléphone, lieux partenaires (code donné sur place), défis de saison qui en dépendent, et paliers d'abonnés d'une chaîne YouTube vérifiée. Ce qui se valide sur l'honneur, Ma liste et les secrets qui comptent tous les hauts faits restent pour le rang et la collection, pas pour le classement. Le rang affiché au classement (de Touriste à Légende) compte, lui, tous les points (`players.rank`).
- **3 validations sur l'honneur par jour**, au plus. Les paliers YouTube prouvés n'entrent pas dans les 3.
- **Jours dehors** : un haut fait sur l'honneur ne compte plus comme un jour dehors (série, « Dehors depuis… ») : il faut une position validée ou un lieu partenaire.
- **Chaîne YouTube** (app iPhone, Profil → Ta chaîne YouTube) : on touche « Relier avec Google » et on se connecte avec le compte Google de sa chaîne. Dehors lit son nom et son nombre d'abonnés, une seule fois, puis rend l'accès. Autre façon, sans Google : on colle le lien de sa chaîne, l'app donne un code (DEHORS-XXXXXX) à mettre dans la description de la chaîne, puis on touche « Vérifier ». Ensuite, les paliers (100, 1 000, 10 000, 100 000, 1 million, 10 millions d'abonnés) se débloquent tout seuls et comptent au classement. Les abonnés sont relus une fois par jour ; un palier atteint reste acquis (record vérifié). Une chaîne ne compte que pour un seul compte : le dernier qui l'a prouvée.
  - Base : `supabase/08_classement_et_youtube.sql` (colonne `players.rank`, table `youtube`, fonctions réservées au serveur) et `supabase/10_youtube_google.sql` (connexion avec Google). Fonction serveur : `supabase/functions/youtube`.
  - Secrets à définir dans Supabase (Edge Functions → Secrets), créés une seule fois par le propriétaire dans Google Cloud (les joueurs n'ont rien à créer) : `YOUTUBE_API_KEY`, une clé de l'API « YouTube Data API v3 » ; `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET`, un client OAuth « Application Web » dont l'adresse de redirection est `https://xyyffpfrzfeimddieoti.supabase.co/functions/v1/youtube`. Sans eux, l'écran répond que la vérification n'est pas encore ouverte.
  - Tant que Google n'a pas validé l'app (accès YouTube en lecture, qui demande une politique de confidentialité et une vidéo de démonstration), seuls les utilisateurs test ajoutés dans Google Cloud peuvent se connecter avec Google ; les autres passent par le code.

## Dehors+ (offre payante)

- Ce que Dehors+ ajoute : le parcours premium de chaque saison (défis en plus et une couronne), un indice pour chaque secret, le cadre de rang et le badge « + » au classement, des couleurs, avatars et titres exclusifs, une vitrine de 6 hauts faits.
- Sans Dehors+, un défi premium réussi est « gagné » : il attend jusqu'à la fin de sa saison et se récupère en passant à Dehors+. Après la saison, il disparaît pour de bon.
- Formules : annuel 29,99 € (essai de 14 jours), mensuel 3,99 € (essai de 14 jours), Fondateur 59 € à vie (300 places, compteur réel), Pass Saison 6,99 € (parcours premium de la saison en cours).
- Propositions dans l'app : jamais plus d'une par jour, aucune pendant 3 jours après « Plus tard », jamais le jour de la demande de sécurisation, et seulement après un vrai événement (nouveau rang, récompense premium gagnée).
- Base : `supabase/03_dehors_plus.sql` (statut par compte, badge public, passes de saison, liste d'attente, compteurs anonymes du parcours). L'app ne peut pas se donner Dehors+ : seules les fonctions serveur (rôle `service_role`) l'appliquent.
- Paiement : Stripe Checkout et portail client Stripe, via deux fonctions Supabase (`supabase/functions`) :
  - `plus` : ouvre le paiement, le portail (gérer, résilier) et la rétractation sous 14 jours ;
  - `stripe-webhook` : reçoit les confirmations signées de Stripe (paiements, essais, renouvellements, résiliations).
- Secrets à définir dans Supabase (Edge Functions → Secrets) : `STRIPE_SECRET_KEY` et `STRIPE_WEBHOOK_SECRET`. Ne jamais les mettre dans le site.
- Notifications Stripe à envoyer vers `https://xyyffpfrzfeimddieoti.supabase.co/functions/v1/stripe-webhook` : `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`.
- Prix Stripe retrouvés par leur clé de recherche : `dehors_plus_annual`, `dehors_plus_monthly`, `dehors_founder`, `dehors_pass_season`.
- `PAY_LIVE` (en haut du script) ouvre le paiement à tous. Tant qu'il vaut `false`, seuls les administrateurs voient le vrai paiement (Stripe en mode test) et les autres joueurs s'inscrivent pour être prévenus à l'ouverture.
- Offrir Dehors+ (test, partenaire, concours) : Classement → espace administrateur → « Dehors+ ». Le même encadré montre la liste d'attente et le parcours des 7 derniers jours.
