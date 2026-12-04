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
| `src/app/(tabs)/index.tsx` | Accueil : rang, « Je suis là », 3 hauts faits faciles autour de toi, la saison |
| `src/app/(tabs)/carte.tsx` | Carte (Plans d'Apple sur iPhone) avec recherche, filtres et fiche rapide |
| `src/components/map.tsx`, `map.web.tsx` | La carte (react-native-maps) ; sur le web, un encadré la remplace car elle n'y fonctionne pas |
| `src/app/(tabs)/hauts-faits.tsx` | Tous les hauts faits par catégorie ; appui long pour valider sur l'honneur |
| `src/app/(tabs)/profil.tsx` | Profil, personnalisation, vitrine, liens vers le classement, Ma liste et le compte |
| `src/app/fiche/[id].tsx` | Fiche d'un lieu : photos créditées, mission, résumé Wikipédia, mini-carte, itinéraire |
| `src/app/classement.tsx`, `liste.tsx`, `compte.tsx` | Classement, Ma liste, code de récupération |
| `src/components/welcome.tsx` | Premier lancement : pseudo ou code de récupération |

La mémoire du jeu est dans `src/lib/game.tsx` (progression, compte sans mot de passe, envoi au serveur). Les appels au serveur sont dans `src/lib/api.ts`, et Wikipédia et Commons dans `src/lib/wiki.ts`.

## Vérifier

```bash
npx tsc --noEmit
npx expo lint
npx expo export --platform ios
```
