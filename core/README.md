# @dehors/core

Le cœur du jeu Dehors, sans écran : les données (villes, lieux mythiques, hauts faits…) et les règles (catalogue, points, rangs, saisons, « Je suis là », défis du téléphone, Ma liste, fusion entre appareils). L'app Expo s'en sert telle quelle.

C'est un portage fidèle de `dehors-site/index.html` : mêmes identifiants, mêmes points, mêmes règles. La progression des joueurs reste donc compatible entre la PWA et l'app.

## Ce qu'il y a dedans

| Fichier | Rôle |
|---|---|
| `src/data/game.json` | Les données, **générées** depuis la PWA (ne pas modifier à la main) |
| `src/data/index.ts` | Les mêmes données, typées, avec les spécialités locales ajoutées au catalogue sur l'honneur |
| `src/data/moved.ts` | Les lieux mythiques que l'app place mieux que le site : là où l'on va vraiment, sans danger, et où mène « Itinéraire » (`MOVED`). `SITES` en tient compte, `PWA_SITES` garde les points du site. Testé dans `test/moved.test.ts` |
| `src/catalog.ts` | La liste de tous les hauts faits (`catalog`), avec les textes de l'app ; `pwaCatalog` garde ceux du site |
| `src/words.ts` | Les textes que l'app écrit autrement que le site (`WORDS`, `reword`) : jamais les identifiants ni les points, testé dans `test/words.test.ts` |
| `src/safe.ts` | Ce que l'app ne propose pas, pour que personne ne se mette en danger, mineurs compris (`GONE`, `keepSafe`) : un défi déjà gagné reste, testé dans `test/safe.test.ts` |
| `src/facts.ts` | Statistiques du joueur, points, rang (`facts`, `totals`, `rankInfo`), et les totaux montrés au joueur, saisons passées comprises (`lifetimeTotals`) |
| `src/progress.ts` | Déblocage en chaîne (`unlock`, `cascade`, récompenses Dehors+ en attente) |
| `src/checkin.ts` | « Je suis là » et défis du téléphone (`checkin`, `phoneChecks`, `sunMoon`, `sky`) |
| `src/where.ts` | Quand on ne sait pas (bien) où est le joueur : ce qui manque et quoi faire (`missOf`, `vagueMiss`), et quand arrêter de chercher (`goodFix`) |
| `src/arrive.ts` | Validation automatique : les lieux à surveiller, ce qu'une arrivée débloque (`watchRegions`, `arrivalAt`, `replayArrivals`), et les lieux visités sans réseau (`lateSpots`) |
| `src/state.ts` | Progression : création, lecture, fusion entre appareils, Ma liste. Dans l'app, le dernier geste gagne sur l'autre téléphone (`listDrop`, `listPutBack`, `listTick`, `listRename`, `setLook`), testé dans `test/phones.test.ts` avec des centaines de parties à plusieurs téléphones |
| `src/util.ts` | Petits outils : distances, dates, nombres à la française, des textes que le serveur sait toujours lire (`cutText` coupe sans casser un emoji, `cleanAll` nettoie) et les coupures du français (`glue`), testés dans `test/text.test.ts` ; la largeur du plus long mot (`widest`), pour qu'il rapetisse au lieu de se couper |
| `src/universe.ts` | Univers d'une ville ou d'un pays, lieux à découvrir autour de toi, hauts faits faciles autour de toi (`easyAround`, testé dans `test/easy.test.ts`) |
| `src/spots.ts` | Incontournables (Wikidata) venus du serveur |
| `src/account.ts` | Dehors+, titres, couleurs et avatars |
| `src/board.ts` | Contre la triche : classement des seuls hauts faits prouvés (`proven`, `boardPoints`), 3 validations sur l'honneur par jour |
| `src/points.ts` | D'où viennent les points d'un joueur : prouvés, sur l'honneur (dont les défis du jour), bonus (`pointsBreakdown`) |
| `src/look.ts` | Couleur de médaille, icône et profil public, comme dans la PWA |
| `src/seasons.ts` | Les saisons (type, dates, nom) |
| `src/streak.ts` | Série de jours dehors et rappel du soir (`streakNow`, `streakReminder`) |
| `src/secure.ts` | Quand proposer d'enregistrer sa progression avec un e-mail (`secureWhy`), comme sur le site |
| `src/collections.ts` | Collections d'une ville et par thème, médailles, Légendes |
| `src/daily.ts` | Le défi du jour, le même pour tout le monde (`dailyPick`) |
| `src/photo.ts` | Vérification de la photo du défi du jour : ni noire ni d'une seule couleur (`decodePng`, `photoVerdict`) |
| `src/pictures.ts` | Les photos d'une fiche : le lieu, jamais une carte, un plan, un blason ou un logo (`isPicture`, `pictureFiles`) |
| `src/dreams.ts` | Les rêves proposés au premier lancement (`DREAMS`), et ce que dit la fête « Rêve réalisé » (`dreamSince`, `dreamGoal`, `ordinal`) |
| `src/pseudo.ts` | Le pseudo du premier lancement : ce qui gêne, pendant la frappe (`pseudoIssue`, `pseudoCheck`), et trois variantes quand il est pris, sans jamais couper un mot (`pseudoIdeas`) |
| `src/first.ts` | Le tout premier haut fait : qui est un nouveau joueur (`isNew`), et ce qu'on fête ensemble (`firstWins`) |
| `src/outings.ts` | Loin de tout : que faire quand rien de facile n'est à portée (`outings`), et de quand à quand dure le prochain coucher de soleil (`skyNext`) |
| `src/report.ts` | « Signaler un problème » : les raisons selon le lieu (`reportWhys`), quand on peut envoyer (`reportReady`), la file de ce qui attend, et ce que lisent les administrateurs (`readReports`, `countWhys`), testés dans `test/report.test.ts` |
| `src/rarity.ts` | Ce que raconte un haut fait gagné : sa rareté (« 12 % des joueurs l'ont », Rare, Très rare, Rarissime), comment il a été validé, quand (`rarity`, `howWon`, `wonWhen`) |
| `src/search.ts`, `src/regions.ts` | Recherche des hauts faits dans l'app (`achSearch`) : une phrase, une région, un pays ou une catégorie |

Les règles propres à l'app (premier lancement, défi du jour, position, validation automatique, signalements, recherche, collections, série, rêves, photo, détail des points) n'existent pas dans la PWA : elles ont leurs propres tests dans `test/`.

Rien ici ne lit l'heure, le GPS ou le réseau tout seul : l'app passe l'heure (`now`), la position et les incontournables proches dans un `Ctx`. Les fonctions renvoient des **événements** (haut fait débloqué, récompense en attente) que l'app transforme en notification, son et vibration.

## Commandes

```bash
npm install          # une fois
npm test             # compare le portage à la PWA sur des centaines de joueurs tirés au hasard
npm run typecheck    # vérifie les types
npm run extract      # régénère game.json après un changement de données dans index.html
```

Les tests font tourner le code d'origine de `index.html` à côté du code TypeScript et vérifient qu'ils donnent exactement les mêmes résultats : catalogue, statistiques, points, cascade, « Je suis là », soleil et lune, fusion, Ma liste, univers des villes, incontournables.
