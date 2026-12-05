# Dehors — mémo pour Claude Code

Ce fichier condense tout l'historique du projet (conversation avec Claude, novembre–décembre 2026). Claude Code le lit au démarrage : le tenir à jour à chaque décision importante.

## Le projet en bref

- **Dehors** : les « hauts faits » de la vraie vie, dans l'esprit des succès Xbox/WoW et de Pokémon Go. On sort, on découvre des villes, des pays, des lieux célèbres, on fait du sport, on goûte des spécialités, et on collectionne des hauts faits validés par GPS ou sur l'honneur, avec des points, des rangs, des saisons et un classement.
- Né à contre-courant de la sortie de GTA 6 (19/11/2026) : « sors au lieu de jouer ».
- Porté par une seule personne (auto-entrepreneur), débutante sur GitHub et Vercel : expliquer simplement, en français, en tutoyant.
- Testée en vrai un week-end à Marseille : l'idée plaît. Mais l'app web est jugée **pas assez fluide, fouillis et pas assez ergonomique**. Décision : **la recréer en React Native (Expo)**. Voir « La suite » plus bas.

## Où tout se trouve

| Quoi | Où |
|---|---|
| Dépôt | github.com/daeronnn92-cpu/Dehors, branche `main` |
| App web actuelle (PWA) | `dehors-site/index.html` : un seul fichier HTML/CSS/JS sans framework (~3 000 lignes), plus `manifest.json` et les icônes |
| Mise en ligne | Vercel publie `dehors-site` à chaque push sur `main` : https://dehors-sandy.vercel.app (projet `prj_hV4KJrMmqP1szuE6lTaKS4dps52f`, équipe `team_eSu7gaTdE3kIof4tzim5vSyK`) |
| Base de données | Supabase, projet `xyyffpfrzfeimddieoti` (https://xyyffpfrzfeimddieoti.supabase.co) |
| Schéma SQL | `supabase/schema.sql`, `02_comptes_relies.sql`, `03_dehors_plus.sql`, `04_incontournables.sql`, `05_incontournables_wikidata.sql`, `06_liens_lieux_mythiques.sql`, `07_parcs_et_nature.sql`, `08_classement_et_youtube.sql`, `09_lieux_de_memoire.sql` (dans cet ordre) |
| Fonctions serveur | `supabase/functions/plus`, `supabase/functions/stripe-webhook` et `supabase/functions/youtube` (Deno) |
| Tests de la PWA | `tests/pwa` (voir son README) |
| Documentation fonctionnelle | `README.md` |
| Plan de monétisation (Claude Doc) | https://claude.ai/artifact/AGcZ9YUhsoq2UwmS6eJEos |
| Maquettes de l'app iPhone (canevas Design) | https://claude.ai/artifact/Eoo1fZ2dGY6XZcu7wN75Fh (accueil, carte, fiche lieu, profil) |

## Règles à respecter

- **Secrets** : jamais dans le code ni dans la conversation. L'utilisateur colle lui-même les clés dans les tableaux de bord (Supabase → Edge Functions → Secrets, GitHub → Secrets, Stripe, Expo). Seule la clé publiable Supabase va dans l'app : `sb_publishable__IvqVXXzRKDmT3LnhfLmsw_71lABbUm`, envoyée dans l'en-tête `apikey` uniquement. Ne jamais demander ni utiliser la clé `service_role` ou une clé secrète.
- **Base** : l'app n'écrit jamais directement dans les tables. Tout passe par des fonctions `security definer` avec `set search_path = ''`, qui vérifient la clé du joueur. RLS activé partout, droits retirés à `public`/`anon` sur ce qui ne doit pas être appelé.
- **Vie privée** : une position envoyée au serveur est arrondie à environ 1 km (2 décimales). La position exacte reste sur le téléphone.
- **Contenus Wikimedia** : toujours créditer les photos (auteur et licence). Le texte de Wikipédia s'affiche en texte brut, jamais injecté en HTML.
- **Ton de l'app** : français, tutoiement, phrases courtes, pas de jargon.
- **Livraison** : l'utilisateur veut que les changements soient poussés directement sur GitHub (`main`), pour que le site se mette à jour tout seul. Messages de commit en français.
- **HTML de la PWA** : modifications chirurgicales uniquement.

## Comptes, sans mot de passe

- Chaque appareil crée une clé : un code de récupération de 16 caractères (base32 Crockford). La base n'en garde qu'une empreinte. Le code permet de retrouver sa progression sur un autre appareil (Profil → Ton compte). Une clé par appareil, plusieurs appareils par compte (`account_keys`).
- On peut relier son compte à une adresse e-mail (Supabase Auth, actif : `AUTH_EMAIL = true`) ou à Google (`AUTH_GOOGLE = false` : le client Google OAuth n'est pas encore configuré). La session Auth sert seulement à relier ou retrouver le compte, puis elle est refermée.
- « Sécurise ta progression » : proposé après le 5e haut fait, puis au rang suivant ou 10 hauts faits plus tard, jamais deux fois en 3 jours, 4 fois au plus. Le faire débloque « Coffre-fort ».
- Administrateurs : table `admins`. Le propriétaire (pseudo `Daeronnn`) est admin.

## Base Supabase

- Tables : `players` (classement public ; `points` = hauts faits prouvés, `rank` = rang de 0 à 4 sur tous les points), `progress` (état privé en jsonb, 400 Ko au plus), `accounts` (compte, plan Dehors+, client Stripe…), `account_keys`, `admins`, `venues` (lieux partenaires et leur code secret), `season_passes`, `plus_interest` (liste d'attente), `funnel` (compteurs anonymes du parcours), `spots` (incontournables), `youtube` (chaîne YouTube vérifiée d'un compte, une ligne par compte). Schéma `private` : fonctions d'aide et construction Wikidata.
- Fonctions appelées par l'app : `register`, `me`, `save`, `login_device`, `logout_device`, `link_account`, `delete_account`, `board_position`, `venue_find`, `venue_add`, `venue_delete`, `venue_admin_list`, `plus_status`, `plus_interest`, `track`, `admin_gift_plus`, `admin_plus_stats`, `spots_city`, `spots_near`, `spots_search`.
- Réservées au serveur (`service_role`, appelées par les fonctions Edge) : `pay_account`, `pay_account_by_customer`, `pay_apply`, et pour YouTube `yt_get`, `yt_try`, `yt_start`, `yt_save`, `yt_unlink`.
- La progression est enregistrée en entier (`save`) puis fusionnée entre appareils côté app (`merge` : union des hauts faits, positions, jours, liste, lieux…). Les points du classement sont calculés par l'app (seulement les hauts faits prouvés, voir « Contre la triche ») ; `save` reçoit aussi `rank`.
- Extensions : `unaccent`, `http` (construction des incontournables), `pg_cron`.

## Dehors+ (offre payante), encore en mode test

- Contenu : parcours premium de chaque saison (défis en plus et une couronne), indices des secrets, cadre de rang et badge « + » au classement, couleurs, avatars et titres exclusifs, vitrine de 6 hauts faits. Sans Dehors+, une récompense premium réussie attend jusqu'à la fin de sa saison.
- Formules : annuel 29,99 € et mensuel 3,99 € (essai de 14 jours, un seul essai par client), Fondateur 59 € à vie (300 places, compteur réel), Pass Saison 6,99 €.
- Stripe (compte bac à sable `acct_1Ue0c5RuMBf8IDHQ`) : Checkout, portail client (gérer, résilier), rétractation sous 14 jours avec remboursement. Les prix sont retrouvés par leur clé : `dehors_plus_annual`, `dehors_plus_monthly`, `dehors_founder`, `dehors_pass_season`. Version de l'API figée : `2025-03-31.basil`.
- Fonctions Edge (`verify_jwt = false`) : `plus` (checkout, portail, rétractation) et `stripe-webhook` (signature vérifiée à la main, tolérance 300 s), à l'adresse https://xyyffpfrzfeimddieoti.supabase.co/functions/v1/stripe-webhook. Événements : `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created/updated/deleted`, `invoice.paid`. Secrets déjà en place : `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`.
- `PAY_LIVE = false` : seuls les admins voient le vrai paiement (Stripe en test), les autres s'inscrivent sur la liste d'attente. Le propriétaire a un essai mensuel de test qui se termine le 6/12/2026.
- Avant le paiement réel : activer Stripe en mode réel (recréer les produits), CGV, mentions légales et politique de confidentialité, e-mails Stripe (rappel de fin d'essai, renouvellement annuel au titre de la loi Chatel), mention « TVA non applicable, art. 293 B du CGI » en franchise de TVA, e-mail d'accusé de rétractation. Puis `PAY_LIVE = true`.
- **Dans une app native** : Apple et Google imposent leur paiement intégré pour débloquer des fonctions. Prévoir RevenueCat (App Store et Google Play) ; Stripe reste pour le web.

## Le contenu du jeu (à reprendre tel quel)

- Identifiants des hauts faits, **à ne jamais changer** car la progression des joueurs en dépend : `ville:<nom>`, `pays:<nom>`, `site:<id>` (lieux mythiques), `spot:<QID Wikidata>` (incontournables), `lieu:<code>` (lieux partenaires), `honneur:<catégorie>:<clé>` (sur l'honneur), `tel:<clé>` (détectés par le téléphone), `liste:<clé>`, plus les secrets, jalons et saisons.
- Points par palier : `TIER_PTS = [0, 10, 25, 50, 100, 250]` (de Facile à Légendaire). Rangs : 0 Touriste, 250 Randonneur, 1 000 Explorateur, 3 000 Aventurier, 8 000 Légende du monde réel.
- Titres (`TITLES`, identifiant du haut fait → titre) : 17 titres ajoutés le 4/12/2026 aux hauts faits Légendaires les plus durs (sport, voyage, séries, défis du téléphone), à la demande de l'utilisateur (« un titre que tout le monde n'a pas »). Le profil garde l'identifiant du titre choisi ; le classement reçoit son texte (40 caractères au plus).
- Villes finies à 100 % : `S.legends` (`{ "Marseille": { at } }`), titre `legende:<ville>` (« Légende de Marseille », « d'Étretat », « du Caire »). Fusion entre appareils (la date la plus ancienne gagne) et titres dans `merge` et `allTitles`, **dans l'app et dans la PWA** (deux lignes ajoutées à `index.html`, testées par la parité). Seule l'app décerne les Légendes.
- Données dans `index.html` : `CITIES` (287 villes, 65 pays : `[nom, pays, lat, lng, rayon en km, capitale]` ; 138 villes d'Europe ajoutées le 5/12/2026, voir plus bas), `SITES` (89 lieux mythiques : `[id, titre, catégorie, lat, lng, rayon en m, palier, emoji, description]`), `SITE_WIKI` (article Wikipédia de chaque lieu mythique), `HONOR` (catalogue sur l'honneur par catégorie), `LOCAL` (52 spécialités et expériences locales rattachées à leurs villes), `PHONE` (22 défis du téléphone), `LIST_PACKS`, `YT_SUBS` (paliers d'abonnés YouTube), les saisons, les secrets et les titres. Les fonctions `catalog()`, `facts()`, `checkin()`, `merge()` et `sunMoon()` portent l'essentiel de la logique.

## Contre la triche (5/12/2026)

Demande de l'utilisateur : des hauts faits trop faciles à valider depuis son lit (« Passer une journée avec tes parents »), l'envie de vérifier les abonnés YouTube, un titre « Milliardaire » vérifié par la banque. Décision : pas de vérification bancaire (données trop sensibles, rien de fiable pour un auto-entrepreneur), mais ces quatre règles, **dans l'app et dans la PWA** (`proven`, `boardPts`, `honorToday` dans `index.html` ; `core/src/board.ts`, testé par la parité et `core/test/board.test.ts`) :

- **Classement = hauts faits prouvés** : GPS (villes, pays, lieux), téléphone, lieux partenaires, saisons qui en dépendent, méta-hauts faits dont tous les critères sont prouvés, paliers YouTube atteints par la chaîne vérifiée. Ne comptent pas au classement : `honneur:*` (sauf YouTube prouvé), `liste:*`, les secrets qui comptent tout (`collection25`, `rafale`, `mille`, `dixmille`, `cent`), les défis de saison sur l'honneur ou qui comptent tout, la couronne. Le rang (Touriste → Légende) compte tous les points : l'app l'envoie dans `players.rank`, affiché au classement.
- **3 validations sur l'honneur par jour** (`HONOR_PER_DAY`), message « Reviens demain ».
- **Jours dehors** : `unlock` n'ajoute plus le jour pour un haut fait sur l'honneur (ni un test) : sinon la série se gonflait depuis son lit. `checkin` ajoute toujours le jour.
- **Chaîne YouTube** : code `DEHORS-XXXXXX` (valable 24 h, même code si on recommence avec la même chaîne) à mettre dans la description, lu par la fonction Edge `youtube` (actions `state`, `start`, `check`, `refresh`, `unlink` ; un appel à YouTube toutes les 10 s au plus par compte). `best` = record d'abonnés vérifié : un palier atteint reste acquis. Une chaîne ne compte que pour un compte (le dernier qui l'a prouvée). Abonnés cachés : refusé à la liaison, record gardé ensuite. `me` renvoie `yt` (`title`, `subs`, `best`, `at`, `checked`) ou null. Dans l'app, les paliers ne se valident plus sur l'honneur : ils se débloquent à la vérification et à l'ouverture du compte ; les abonnés sont relus une fois par jour. La PWA n'a pas d'écran YouTube : elle lit seulement `me.yt` pour le classement.
  - **À faire par l'utilisateur** : créer une clé « YouTube Data API v3 » dans Google Cloud (gratuit, 10 000 unités par jour, 1 unité par lecture) et la coller dans Supabase → Edge Functions → Secrets sous le nom `YOUTUBE_API_KEY`. Sans elle, l'écran répond « pas encore ouverte ».
- Testé : fonctions SQL en production dans une transaction annulée (rang, code, vérification, transfert, droits), fonction Edge avec un faux YouTube (38 vérifications, banc d'essai à refaire si besoin : faux `Deno`, faux `fetch`).

## Ce que fait la PWA aujourd'hui

- **Accueil** : recherche en haut, rang et progression, derniers hauts faits, « À découvrir autour de toi », Ma liste, saison en cours, hauts faits presque débloqués, code partenaire.
- **Validation GPS** : bouton « Je suis là » et vérification automatique toutes les 10 minutes quand l'app est ouverte. Elle couvre la ville (dans son rayon), les lieux mythiques (rayon plus la précision, 150 m au plus), les incontournables proches (`spots_near` avec la position arrondie, puis distance exacte sur le téléphone), la côte et la montagne, les heures (lève-tôt, noctambule…) et les capteurs.
- **Sur l'honneur** : appui long pour valider.
- **Recherche** : villes, pays, lieux célèbres par leur nom (`spots_search`), envies dans une ville (« musée Marseille », « plage à Nice »), univers d'une ville (incontournables en photos et tout ce qu'on peut y faire).
- **Fiche lieu** (incontournables, lieux mythiques, villes) : photos Wikimedia Commons créditées, résumé Wikipédia (en français, sinon en anglais), carte OpenStreetMap, boutons « Itinéraire » et « Google Maps », distance.
- **Ma liste** : idées perso, hauts faits et lieux ajoutés depuis leur fiche, packs (« 100 choses à faire dans sa vie », merveilles du monde, tour de France, saveurs, ciel), nom personnalisable (« 100 choses à faire avant mes 30 ans »), partage en texte, hauts faits Rêveur, Coché ! et Cent choses.
- **Défis du téléphone** : lever et coucher du soleil, pleine lune (formules de SunCalc), solstices et équinoxes, altitude (1 000, 2 000, 3 000 m, avion au-delà de 8 000 m, sous le niveau de la mer), grand écart d'altitude dans la journée, compteur de vitesse (250 et 600 km/h), méridien de Greenwich, équateur, tropiques, cercle polaire, hémisphère sud, deux pays le même jour, zone blanche (validation hors ligne), tour du cadran (les 24 heures).
- Saisons avec parcours gratuit et premium, classement, profil personnalisable (avatar, couleur, titre, vitrine), lieux partenaires (code secret à saisir sur place), espace admin (lieux, Dehors+ offert, liste d'attente, parcours des 7 derniers jours), thèmes clair et sombre.

## Incontournables (Wikidata)

- État (5/12/2026, 10 h 16 UTC) : les 287 villes sont construites (Europe comprise), 8 885 lieux visibles, dont 2 712 de nature ; 457 cachés, dont 57 doubles des lieux mythiques et 19 lieux de mémoire ou faux lieux. Aucune tâche pg_cron en cours.
- État (4/12/2026, 23 h à Paris) : 149 villes construites, lieux connus puis parcs et nature. 5 408 lieux visibles, dont 1 723 de nature (1 380 ajoutés par le passage nature) ; 336 cachés, dont 57 doubles des lieux mythiques. Paris a 25 lieux de nature, dont le Parc de Sceaux (renvoyé par `spots_near` autour d'Antony). Dix villes n'ont reçu aucun lieu de nature de plus (Annecy, Arles, Bastia, Bonifacio, Calais, Deauville, Malé, Nîmes, Santorin, Troyes). La tâche pg_cron `dehors-spots` est terminée (elle se retire seule), `SPOTS_SINCE` est à 22 h 20 UTC.
- Faux lieux : les langues ont parfois des coordonnées dans Wikidata. « Français », « Espagnol », « Norvégien »… sortaient premiers à Paris, Madrid, Oslo, New York. `spots_finish` cache les types « langue » et « dialecte » depuis le 4/12/2026 (en production et dans la version 3 de `05_incontournables_wikidata.sql`).
- Construction : `private.spots_build` lance une requête SPARQL autour de chaque ville (lieux classés par nombre d'éditions de Wikipédia, avec des filtres de types), puis `private.spots_finish` rattache chaque lieu à la ville la plus proche, écarte les faux lieux (organisations, cérémonies, prix, objets…), cache les doublons des lieux mythiques et numérote les rangs.
- Pièges rencontrés : les hiérarchies de classes de Wikidata (`P279*`) sont trompeuses (« concept », « occurrence » ou « city » excluaient le Colisée, Big Ben ou l'Acropole). La requête est découpée en trois étages pour rester sous le délai de 60 s de Wikidata, et les erreurs 429 doivent être respectées. `execute_sql` de Supabase coupe à 2 minutes, d'où pg_cron avec `set statement_timeout = '9min'`.
- **Doublons des lieux mythiques** (corrigés le 4/12/2026, `06_liens_lieux_mythiques.sql`) : un incontournable n'est caché comme double d'un lieu mythique que dans deux cas. Soit c'est le même élément Wikidata : `private.spot_sites.qids` contient l'élément de l'article Wikipédia de `SITE_WIKI`, plus quelques éléments du même endroit (parc national des Calanques, abbaye du Mont-Saint-Michel, Aiguille du Midi pour le Mont Blanc, Montmartre pour « Butte Montmartre »). Soit il porte le même nom (vrai nom ou titre) à 1 km au plus. C'est `private.spots_link_sites`, appelée par `spots_finish`.
  - Avant, on cachait le lieu le plus connu tout près (l'Opéra de Marseille à la place du Vieux-Port). `spots_sites_lookup`, supprimée, ajoutait aussi des éléments sans rapport : ils restent cachés (`site_by = 'extra'`).
  - Résultat : 13 lieux cachés (Vieux-Port, Croisette, Pyramides de Gizeh, Sacré-Cœur, Promenade des Anglais…, plus « Razzie Awards » et « Golden Foot ») et 12 revenus (Opéra de Marseille, La Rambla, Arc de Constantin, Vieille Bourse…).
  - En production, `spots_finish` et `spots_cron` de la version 2 ont reçu les mêmes changements. L'état d'avant est copié dans `private.spots_avant_liaison`, à supprimer quand tout va bien.
- **Parcs et nature** (demande de l'utilisateur, 4/12/2026, `07_parcs_et_nature.sql`) : le classement par nombre d'éditions de Wikipédia ne retenait que les lieux célèbres dans le monde ; un parc aimé des gens du coin n'entrait jamais. Exemple signalé : le Parc de Sceaux, à Antony (6 éditions, monument historique, jardin remarquable, 181 ha), quand les lieux de Paris retenus en ont 38 au moins. Paris n'avait aussi que des lieux à moins de 7,6 km : la requête des lieux connus n'y passe qu'à 5 km.
  - Un second passage (`private.spots_green`) cherche autour de chaque ville (rayon de la ville + 3 km, 20 au plus) les parcs, jardins, jardins botaniques, zoos, réserves, parcs nationaux, forêts, plages, lacs, cascades et points de vue (types de Wikidata pris tels quels, sans `P279*`). Il garde les plus remarquables (`sl` + 10 si protégé + jusqu'à 20 pour la surface), 25 pour une capitale, 5 à 15 ailleurs, sans toucher aux lieux déjà connus. Le nom est le titre de l'article Wikipédia s'il est plus court (« Parc de Sceaux »). Une surface n'est crue que pour un lieu protégé ou assez connu (Wikidata a des squares de 4 500 ha).
  - Requête rapide : `hint:Query hint:optimizer "None"` fait passer la recherche autour du point en premier (sinon Wikidata parcourt tous les parcs du monde et dépasse 60 s). Au-delà de 12 km, ou après un échec, la zone est découpée en 7 cercles (`private.green_tiles`).
  - Villes trop denses : le soir du 4/12/2026, Wikidata était chargé (erreurs 502, 504 et 429) et Paris échouait même en 7 morceaux. Après trois essais, `private.spots_green_fine` recoupe chaque morceau en 7 (49 cercles d'environ 4 km, une quinzaine de secondes chacun) et garde les réponses dans `private.green_scratch`, pour reprendre d'un passage à l'autre ; `spots_cron` l'appelle (7 passages au plus par ville) avant la fin. Paris a été fait ainsi par une tâche à part (`dehors-paris`), pendant que `dehors-spots` attendait en pause.
  - Rang dans chaque ville (`private.spots_rank`, appelée par `spots_finish`) : un lieu de nature tous les trois lieux, pour que les parcs se voient dans les 8 premiers lieux de la fiche d'une ville. Dans chaque groupe : `sl` + 10 si protégé + 2 avec photo.
  - En production, `spots_finish` (version 2) appelle `spots_rank` et `spots_cron` enchaîne lieux connus, nature, puis fin. Colonne `public.spots.heritage` ajoutée (remplie pour la nature seulement tant que la version 3 n'est pas appliquée).
- **Europe** (5/12/2026, demande de l'utilisateur : « l'Europe d'abord ») : 138 villes parmi les plus touristiques, dans 18 pays de plus (Vatican, Saint-Marin, Liechtenstein, Andorre, Slovaquie, Slovénie, Malte, Chypre, pays baltes, Roumanie, Bulgarie, Serbie, Monténégro, Bosnie-Herzégovine, Albanie, Macédoine du Nord). Articles et positions vérifiés sur Wikipédia (`CITY_WIKI` pour les homonymes : « Grenade (Espagne) », « Bled (Slovénie) »…), centres touristiques corrigés à la main (Héraklion, Nicosie, Belgrade…). Auschwitz volontairement écarté (on ne fait pas un jeu d'un lieu de mémoire). Ajoutées à `private.spot_cities`, construites par `dehors-spots` relancée le 5/12 à 00 h 14 UTC (lieux connus, puis nature, puis fin), terminée vers 1 h 30 UTC.
- **Lieux de mémoire** (5/12/2026, accord de l'utilisateur, `09_lieux_de_memoire.sql`) : avec l'Europe, des camps de concentration, des ghettos et des mémoriaux de la Shoah sortaient comme des monuments à débloquer (le ghetto de Varsovie était 1er à Varsovie). Même principe qu'Auschwitz : on ne fait pas un jeu d'un lieu de mémoire. `private.spots_memoire()`, appelée par `spots_finish` (version 2 en production, version 3 dans 05) juste après les faux lieux, les cache à chaque construction : un par un dans `private.spot_hide` (élément Wikidata et raison), et par leur nom, type ou description (camp de concentration, d'extermination ou d'internement, Shoah, Holocauste, génocide, ghetto des nazis, pas les anciens quartiers juifs comme Venise).
  - 19 lieux cachés : camps (Milles, Los Almendros, Banjica, Sajmište, Płaszów, Varsovie), ghettos (Varsovie, Cracovie, Riga, Vilnius), mémoriaux (Berlin, Chaussures au bord du Danube, monument aux héros du ghetto, musée de l'Holocauste de Montréal), prison de la Gestapo Pawiak, Maison Anne Frank ; et trois faux lieux : Aktion T4 (un programme), l'agenouillement de Willy Brandt (un geste), l'arbre d'Anne Frank (tombé en 2010).
  - Gardés volontairement : musées d'histoire (Mémorial de Caen, musée de la Résistance de Grenoble, Maison de la terreur à Budapest, musée POLIN), cimetières, monuments aux morts, mémoriaux de l'esclavage ou du communisme, anciennes prisons devenues monuments (Conciergerie, Kilmainham). À revoir avec l'utilisateur s'il le souhaite.
  - Pour en cacher un autre : l'ajouter à `private.spot_hide`, puis `select private.spots_finish();` (quelques secondes, refait aussi les rangs), puis avancer `SPOTS_SINCE`.
- Les téléphones gardent les lieux 7 jours. Après un changement côté serveur, avancer `SPOTS_SINCE` dans `app/src/lib/game.tsx` et `dehors-site/index.html` pour qu'ils les redemandent (10 h 30 UTC le 5/12/2026, après le retrait des lieux de mémoire).
- Les 89 articles de `SITE_WIKI` existent sur Wikipédia (vérifié le 4/12/2026 ; trois titres corrigés : « Statue du Christ Rédempteur », « Marché aux poissons de Tsukiji », « Château de Nice » pour la colline du Château). Un article manquant laisse la fiche sans résumé ni photos.
- **En attente** : la version 3 du tri est écrite dans `05_incontournables_wikidata.sql`, avec la nouvelle liaison, mais **n'est pas appliquée**. Elle garde le patrimoine protégé (`P1435`) et les attractions touristiques, retire « concept », filtre mieux les faux lieux et fait remonter les monuments protégés (le Palais Longchamp est aujourd'hui 16e à Marseille). Supabase a demandé une confirmation restée sans réponse. Pour l'appliquer, avec l'accord de l'utilisateur :
  - migrer les fonctions (la colonne `heritage` existe déjà, et `spots_finish` de la version 3 appelle déjà `spots_rank` et `spots_memoire`) ;
  - relancer avec `update private.spot_cities set done_at = null, tries = 0, err = null;` puis `select cron.schedule('dehors-spots', '* * * * *', 'set statement_timeout = ''9min''; select private.spots_cron();');` (environ 1 h 30 de construction en fond).

## La suite : Dehors en React Native

**Décisions du 4/12/2026** :

- Téléphone de test : **iPhone** (Expo Go d'abord, puis TestFlight).
- Identité visuelle : **garder le style actuel (jaune citron, médailles, thème sombre), en plus épuré**.
- Ce qui gêne le plus dans la PWA : **accueil trop chargé, manque de fluidité, pas de vraie carte**. Pas de souci de navigation signalé.
- Périmètre de la première version **validé** (voir plus bas). Dehors+ via RevenueCat, lieux partenaires et admin viendront ensuite.
- Restent à voir : apps de référence pour le ressenti, et le compte Apple Developer au moment des builds. Le compte Expo, lui, est nécessaire dès les premiers essais (voir plus bas).

**Avancement** :

- Étape 1 faite (4/12/2026) : `core/` (`@dehors/core`) contient les données et les règles du jeu en TypeScript, sans écran. Les données (`core/src/data/game.json`) sont **générées** depuis `index.html` par `npm run extract`. Les tests (`npm test` dans `core/`) font tourner le code d'origine de la PWA à côté du portage et vérifient des résultats identiques. Voir `core/README.md`.
- Étape 2 faite : maquettes validées (lien dans « Où tout se trouve ») : 4 onglets (Accueil, Carte, Hauts faits, Profil) ; accueil réduit à rang, bouton « Je suis là », 3 hauts faits et la saison ; recherche sur la carte ; Ma liste et compte dans le profil ; fiche lieu sans onglets, avec « Itinéraire » en bas.
- Étape 3 faite (4/12/2026), **pas encore essayée sur un vrai iPhone** : l'app Expo est dans `app/` (SDK 58, expo-router, onglets natifs, react-native-maps, police Onest). Elle importe `core/` (`"@dehors/core": "file:../core"`, plus `watchFolders` dans `metro.config.js`). Voir `app/README.md` pour les écrans et le lancement (`npx expo start`, puis Expo Go).
  - Même stockage que la PWA (`dehors_v1`, `dehors_acct`, `dehors_spots`) et même contrat serveur (`register`, `me`, `save`, `spots_near`, `spots_city`, `spots_search`, `board_position`) : la progression passe d'un appareil à l'autre avec le code de récupération.
  - Pas encore dans l'app : relier un e-mail ou Google (« Sécurise ta progression »), vérification automatique toutes les 10 minutes, Dehors+ (RevenueCat), lieux partenaires, admin. Icônes de l'app : encore celles du modèle Expo.
  - Xcode n'est pas installé sur ce Mac : pas de simulateur. Vérifications faites : `npx tsc --noEmit`, `npx expo lint`, `npx expo export --platform ios`.
- **Expo Go exige un compte Expo** (constaté le 4/12/2026, Expo CLI 58.1) : sans lui, l'iPhone affiche « You need to be signed in to Expo Go and Expo CLI to open your project ». Il faut être connecté sur le Mac (`npx expo login`, connexion dans le navigateur, faite par l'utilisateur) et dans Expo Go sur l'iPhone, avec le même compte, et le projet doit avoir un identifiant EAS (`extra.eas.projectId` dans `app/app.json`, créé par `npx eas-cli init`) : Expo CLI ne signe le projet pour Expo Go qu'à ces conditions (`getExpoRootDevelopmentCodeSigningInfoAsync` dans `@expo/cli`).
- Accueil, « Faciles autour de toi » (demande de l'utilisateur, 4/12/2026, à la place de « Le plus proche ») : pour pousser à passer vite à l'action, 2 lieux Faciles ou Moyens à moins de 5 km (temps à pied affiché, un Moyen compte double) et 1 haut fait sur l'honneur facile de la ville (ses spécialités d'abord, appui long pour valider). Règle `easyAround` dans `core/src/universe.ts`, testée dans `core/test/easy.test.ts`. S'il n'y a rien de facile à portée, l'accueil montre « Le plus proche » comme avant.
- Hauts faits, « Presque débloqués » (demande de l'utilisateur, 4/12/2026) : en haut de l'onglet, les 6 hauts faits commencés les plus avancés, comme sur l'accueil de la PWA. Un toucher ouvre la fiche ; l'accueil de l'app reste léger. Règle `almostDone` dans `core/src/progress.ts`, testée contre le code de `index.html` (lu tel quel). Ce bloc n'est pas mesuré : le parcours (`funnel`) ne compte que l'ouverture, l'inscription, la sécurisation, le 5e haut fait et Dehors+.
- **Donner envie de revenir** (demande de l'utilisateur, 4/12/2026 : « rendre les gens un peu addicts » ; choix : série, collections, alerte près d'un lieu ; plus ses idées de titres pour les défis durs, de récompense quand on a tout fait dans une ville, et de montre connectée) :
  - Série de jours dehors : `streakNow` (`core/src/streak.ts`), jours de suite dans `S.days` (une position validée par jour), jusqu'à aujourd'hui ou hier. Flamme en haut de l'accueil (grise tant qu'aujourd'hui ne compte pas) et une phrase sous « Je suis là » : la série à sauver, l'offre du rappel, ou le prochain palier (7, 30, 100, 365 jours : hauts faits existants).
  - Rappel du soir : `streakReminder` (19 h, le jour où la série risque de s'arrêter), programmé par `app/src/lib/reminder.ts` avec `expo-notifications` (notification locale, marche dans Expo Go ; l'avertissement d'Expo Go sur les notifications à distance est masqué). Choix gardé sur le téléphone (`dehors_rappel`), proposé sur l'accueil après une validation, interrupteur dans le profil. Pas de plugin `expo-notifications` dans `app.json` : inutile pour des notifications locales.
  - Collections : `cityCollection` (`core/src/collections.ts`) : la ville, ses lieux mythiques (bord + 12 km), ses incontournables (`spots_city`, 80 au plus) et ses expériences locales (`LOCAL` seulement, pas les exploits sur l'honneur faisables partout comme le marathon). Albums par thème d'après l'icône du lieu (`themeOf` ; un « Musée… » mal typé va avec les musées), 3 hauts faits au moins. Médailles : bronze au quart, argent à la moitié, or quand tout est fait. L'app suit les villes ouvertes (`rememberCity` dans `game.tsx`) et annonce les médailles gagnées ; une liste vide (hors ligne) n'est jamais jugée. Écran `app/src/app/collection.tsx`, « Tes collections » dans le profil, carte sur la fiche d'un lieu.
  - Légendes : quand toute la collection d'une ville est faite (3 hauts faits au moins), `earnLegend` note la ville dans `S.legends` : titre et couronne d'or, gardés même si la ville gagne de nouveaux lieux.
  - **Décidé pour la version TestFlight** (impossible dans Expo Go) : l'alerte quand on passe près d'un lieu à débloquer (position en arrière-plan, `expo-location` + `expo-task-manager`, zones autour des lieux proches) et Apple Santé / Apple Watch (HealthKit : pas, distance, séances de sport) pour mieux suivre les défis sportifs.
- Contre la triche (5/12/2026, voir la section plus haut) : classement avec `boardPoints` et `rank`, limite de 3 par jour dans `honor()`, écran `app/src/app/youtube.tsx` (Profil → Ta chaîne YouTube ; bouton « Relier ma chaîne YouTube » sur la fiche des paliers).
- Ensuite : essai sur iPhone avec Expo Go, retours de l'utilisateur, puis builds de test (TestFlight).
- Poste de travail : dépôt cloné dans `~/Documents/Dehors`. Node 24 est installé dans `~/.local/node` (sans Homebrew) : préfixer les commandes par `export PATH="$HOME/.local/node/bin:$PATH"` tant que l'utilisateur ne l'a pas ajouté à son `~/.zprofile`. Git n'a pas encore d'identifiants GitHub sur ce Mac.

Proposition de départ :

- **Expo** (TypeScript, expo-router) avec **la même base Supabase** : comptes, progression et classement sont conservés. Une seule base de code pour iPhone, Android et le web ; la version web pourra remplacer la PWA, et l'espace admin peut rester sur le web.
- Ce que le natif apporte : vraie carte (react-native-maps : Apple Plans sur iPhone, Google Maps sur Android, qui demande une clé Google), transitions et gestes fluides, retours haptiques, listes performantes, mode hors ligne, et Apple Santé / Health Connect (qui demandent un build de développement, pas Expo Go).
- Méthode proposée :
  1. Extraire les données et la logique de `index.html` en modules TypeScript testés, avec les mêmes identifiants et les mêmes points.
  2. Montrer des maquettes des écrans clés et les valider avec l'utilisateur (navigation plus simple, moins de fouillis).
  3. Construire les écrans.
  4. Builds de test (TestFlight, test interne Google Play).
- Première version proposée : accueil, carte, validation GPS, hauts faits, fiche lieu, Ma liste, classement, profil. Ensuite Dehors+ (RevenueCat), lieux partenaires et admin.
- **Questions posées au démarrage** (réponses dans « Décisions » ci-dessus) :
  1. Ce qui gêne le plus (écrans, gestes, moments où on se perd), et 2 ou 3 apps de référence pour le ressenti (Strava, Polarsteps, Airbnb…).
  2. Téléphone de test : iPhone ou Android ?
  3. Garder l'identité visuelle actuelle (jaune citron, médailles, thème sombre) ou repartir de zéro ?
  4. Comptes : Expo (gratuit ; en local, `npx expo start` et l'app Expo Go suffisent pour tester ; `eas login` est fait par l'utilisateur lui-même pour les builds), Apple Developer (99 € par an, en son nom), Google Play Console (25 $ une fois), RevenueCat plus tard.
  5. Valider le périmètre de la première version, et RevenueCat pour Dehors+.
- Autres pistes notées : défis météo (pluie, neige, grand froid, via une fonction serveur), incontournables hors des 149 villes (requête Wikidata à la demande avec cache), carte Google intégrée sur le web (clé Maps Embed gratuite).

## Tester

- Vérifier la syntaxe de la PWA : `node tests/pwa/jscheck.js dehors-site/index.html` (il laisse une copie `dehors-site/index.html.js`, ignorée par git : ne pas la publier).
- App Expo : `cd app && npx tsc --noEmit && npx expo lint`.
- Cœur du jeu partagé : `cd core && npm test` (parité avec la PWA) et `npm run typecheck`. Après un changement de données dans `index.html`, relancer `npm run extract`, puis les tests.
- Aperçu dans Claude (`.claude/launch.json`) : `site-pwa` sert `dehors-site` sur le port 8000 avec `.claude/serve-site.mjs` (Node, sans rien installer ; `python3 -m http.server` lancé par l'aperçu n'a pas le droit de lire `~/Documents` et renvoie 404). `app-web` lance l'app Expo pour le web sur le port 8082 (4/12/2026). Sur le web, `app/src/components/map.web.tsx` remplace la carte par un encadré, car `react-native-maps` ne marche que sur iPhone et Android ; l'iPhone garde la vraie carte (`map.tsx`). L'aperçu ne lit pas le `launch.json` du projet mais celui du dossier de départ de la session : y copier le fichier avec des chemins complets.
  - Le site et l'app locaux parlent à la vraie base Supabase. Ne pas choisir de pseudo en test : ça crée un joueur. Pour regarder un écran, mettre un état d'essai **sans pseudo** dans `localStorage` (`dehors_v1`) : sans pseudo ni compte, rien n'est écrit sur le serveur. L'écran de bienvenue reste par-dessus ; le masquer seulement pour regarder, puis effacer l'état d'essai.
- Harnais complet (base locale PostgreSQL 16, faux Supabase, faux Stripe, parcours Playwright) : `tests/pwa/run_all.sh`. Les fonctions SQL et Edge y sont testées : ces tests restent valables pour l'app React Native, qui garde le même serveur.
