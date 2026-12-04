# @dehors/core

Le cœur du jeu Dehors, sans écran : les données (villes, lieux mythiques, hauts faits…) et les règles (catalogue, points, rangs, saisons, « Je suis là », défis du téléphone, Ma liste, fusion entre appareils). L'app Expo s'en sert telle quelle.

C'est un portage fidèle de `dehors-site/index.html` : mêmes identifiants, mêmes points, mêmes règles. La progression des joueurs reste donc compatible entre la PWA et l'app.

## Ce qu'il y a dedans

| Fichier | Rôle |
|---|---|
| `src/data/game.json` | Les données, **générées** depuis la PWA (ne pas modifier à la main) |
| `src/data/index.ts` | Les mêmes données, typées, avec les spécialités locales ajoutées au catalogue sur l'honneur |
| `src/catalog.ts` | La liste de tous les hauts faits (`catalog`) |
| `src/facts.ts` | Statistiques du joueur, points, rang (`facts`, `totals`, `rankInfo`) |
| `src/progress.ts` | Déblocage en chaîne (`unlock`, `cascade`, récompenses Dehors+ en attente) |
| `src/checkin.ts` | « Je suis là » et défis du téléphone (`checkin`, `phoneChecks`, `sunMoon`) |
| `src/state.ts` | Progression : création, lecture, fusion entre appareils, Ma liste |
| `src/universe.ts` | Univers d'une ville ou d'un pays, lieux à découvrir autour de toi, hauts faits faciles autour de toi (`easyAround`, testé dans `test/easy.test.ts`) |
| `src/spots.ts` | Incontournables (Wikidata) venus du serveur |
| `src/account.ts` | Dehors+, titres, couleurs et avatars |

Rien ici ne lit l'heure, le GPS ou le réseau tout seul : l'app passe l'heure (`now`), la position et les incontournables proches dans un `Ctx`. Les fonctions renvoient des **événements** (haut fait débloqué, récompense en attente) que l'app transforme en notification, son et vibration.

## Commandes

```bash
npm install          # une fois
npm test             # compare le portage à la PWA sur des centaines de joueurs tirés au hasard
npm run typecheck    # vérifie les types
npm run extract      # régénère game.json après un changement de données dans index.html
```

Les tests font tourner le code d'origine de `index.html` à côté du code TypeScript et vérifient qu'ils donnent exactement les mêmes résultats : catalogue, statistiques, points, cascade, « Je suis là », soleil et lune, fusion, Ma liste, univers des villes, incontournables.
