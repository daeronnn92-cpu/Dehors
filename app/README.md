# Dehors — l'app iPhone et Android (Expo)

La nouvelle version de Dehors, en React Native avec Expo. Elle garde la même base Supabase que la PWA : comptes, progression et classement sont partagés.
Les règles du jeu viennent de `../core` (`@dehors/core`), testées contre le code de la PWA.

## Lancer l'app sur ton iPhone

1. Installe **Expo Go** depuis l'App Store.
2. Dans le Terminal, depuis le dossier `app/` :

   ```bash
   export PATH="$HOME/.local/node/bin:$PATH"
   npx expo start
   ```

3. Scanne le QR code avec l'appareil photo de l'iPhone. Le Mac et l'iPhone doivent être sur le même Wi-Fi.

## Les écrans

| Fichier | Écran |
|---|---|
| `src/app/(tabs)/index.tsx` | Accueil : série de jours (flamme), rang compact, défi du jour (relevé en photo, combien de joueurs l'ont relevé aujourd'hui, confettis, « Défier un ami »), « Je suis là », la saison, 3 hauts faits faciles autour de toi, « Inviter un ami » |
| `src/app/(tabs)/carte.tsx` | Carte (Plans d'Apple sur iPhone) avec recherche, filtres et fiche rapide |
| `src/components/map.tsx`, `map.web.tsx` | La carte (react-native-maps) ; sur le web, un encadré la remplace car elle n'y fonctionne pas |
| `src/app/(tabs)/hauts-faits.tsx` | Tous les hauts faits par catégorie ; appui long pour valider sur l'honneur |
| `src/app/(tabs)/profil.tsx` | Profil, d'où viennent tes points, personnalisation, vitrine, tes collections (par thème, puis tes villes), liens vers le classement (avec tes points prouvés), tes souvenirs, ta liste de rêves, ta chaîne YouTube, le rappel du soir et le compte |
| `src/app/collection.tsx` | Collection d'une ville (albums par thème, médailles, Légende) ou collection par thème (Stades de légende, Saveurs de France…) : ce qui reste à faire du plus proche au plus loin |
| `src/app/souvenirs.tsx` | Tes souvenirs : la photo de chaque défi du jour relevé (elles restent sur le téléphone) |
| `src/app/fiche/[id].tsx` | Fiche d'un lieu : photos créditées, mission (3 validations sur l'honneur par jour ; le défi du jour s'y relève aussi en photo), barre de progression, étapes d'un grand accomplissement, résumé Wikipédia, mini-carte, itinéraire |
| `src/app/youtube.tsx` | Ta chaîne YouTube : « Relier avec Google » (connexion dans le navigateur du téléphone, retour dans l'app par `dehors://` ou `exp://`), ou lien de la chaîne et code à mettre dans sa description ; paliers d'abonnés |
| `src/app/classement.tsx`, `liste.tsx`, `compte.tsx` | Classement (seulement les hauts faits prouvés, rang sur tous les points), Ma liste de rêves, code de récupération |
| `src/components/welcome.tsx` | Premier lancement : l'accroche, tes rêves (ils vont dans ta liste de rêves), ton pseudo ; ou le code de récupération |

La mémoire du jeu est dans `src/lib/game.tsx` (progression, compte sans mot de passe, envoi au serveur, médailles des collections, limite sur l'honneur, chaîne YouTube). Les règles du classement viennent de `core/src/board.ts`. Le défi du jour (tirage, « un autre », photo, nombre de joueurs qui l'ont relevé) est dans `src/lib/daily.ts` ; l'appareil photo, la vérification de la photo et les souvenirs dans `src/lib/photo.ts`. La chaîne YouTube passe par la fonction serveur `youtube` (`edge()` dans `src/lib/api.ts`). Le rappel du soir est dans `src/lib/reminder.ts` : une notification programmée sur le téléphone (`expo-notifications`), qui marche dans Expo Go ; `reminder.web.ts` le remplace par rien sur le web. Les appels au serveur sont dans `src/lib/api.ts`, et Wikipédia et Commons dans `src/lib/wiki.ts`.

## Vérifier

```bash
npx tsc --noEmit
npx expo lint
npx expo export --platform ios
```
