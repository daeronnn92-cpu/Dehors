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
| `src/app/(tabs)/index.tsx` | Accueil : série de jours (flamme), rang compact, tes derniers hauts faits (un toucher ouvre leur carte), défi du jour (un lieu tout près prouvé par GPS, sinon un défi en photo avec le nombre de joueurs qui l'ont relevé ; confettis, « Défier un ami »), « Je suis là » (et, juste dessous, ce qui a manqué et quoi faire), la saison, 3 hauts faits faciles autour de toi, « Inviter un ami » |
| `src/app/(tabs)/carte.tsx` | Carte (Plans d'Apple sur iPhone) avec recherche, filtres, fiche rapide et une flèche pour se situer |
| `src/components/map.tsx`, `map.web.tsx` | La carte (react-native-maps) ; sur le web, un encadré la remplace car elle n'y fonctionne pas |
| `src/app/(tabs)/hauts-faits.tsx` | Tous les hauts faits par catégorie, avec en première tuile ta liste de rêves ; appui long pour valider sur l'honneur |
| `src/app/(tabs)/profil.tsx` | Profil, d'où viennent tes points, personnalisation, vitrine, tes collections (par thème, puis tes villes), liens vers le classement (avec tes points prouvés), tes souvenirs, ta chaîne YouTube, le rappel du soir et le compte |
| `src/app/collection.tsx` | Collection d'une ville (albums par thème, médailles, Légende) ou collection par thème (Stades de légende, Saveurs de France…) : ce qui reste à faire du plus proche au plus loin |
| `src/app/souvenirs.tsx` | Tes souvenirs : la photo de chaque défi du jour relevé (elles restent sur le téléphone) |
| `src/app/fiche/[id].tsx` | Fiche d'un lieu : photos créditées, mission (3 validations sur l'honneur par jour ; le défi du jour s'y relève aussi en photo ; combien de joueurs l'ont), barre de progression, étapes d'un grand accomplissement, résumé Wikipédia, mini-carte, itinéraire |
| `src/app/youtube.tsx` | Ta chaîne YouTube : « Relier avec Google » (connexion dans le navigateur du téléphone, retour dans l'app par `dehors://` ou `exp://`), ou lien de la chaîne et code à mettre dans sa description ; paliers d'abonnés |
| `src/app/classement.tsx`, `liste.tsx` | Classement (seulement les hauts faits prouvés, rang sur tous les points), Ma liste de rêves (glisser une ligne vers la gauche pour la supprimer ; cocher un rêve lance la fête « Rêve réalisé ») |
| `src/app/compte.tsx` | Ton compte : ce qui est enregistré en ligne (ou ce qui l'empêche, avec « Réessayer »), l'adresse qui l'ouvre (ou « Ajouter mon e-mail »), te déconnecter, supprimer ton compte |
| `src/app/connexion.tsx` | Enregistre ta progression : ton e-mail, puis un code à 6 chiffres ; rejoindre le compte que cette adresse ouvre déjà ; se reconnecter si le compte est introuvable |
| `src/app/recuperation.tsx` | Code de récupération : un simple secours, par un lien discret de Ton compte |
| `src/app/supprimer.tsx` | Supprimer mon compte (depuis Ton compte) : ce qui sera effacé, un bouton rouge, une confirmation |
| `src/components/welcome.tsx` | Premier lancement : l'accroche, tes rêves (ils vont dans ta liste de rêves), ton pseudo ; ou « J'ai déjà un compte » : ton e-mail et le code reçu |
| `src/components/signin.tsx` | Les champs de la connexion (adresse, code, bouton Google), partagés entre le premier lancement et `connexion.tsx` |
| `src/components/why.tsx` | Pourquoi l'app demande la position, juste avant la fenêtre de l'iPhone : un seul bouton, « Continuer » |
| `src/components/bottom.tsx` | Le cadre des cartes qui montent du bas de l'écran |
| `src/components/sheet.tsx` | La carte d'un haut fait gagné, qui monte du bas : quand, comment il a été validé, combien de joueurs l'ont (rareté), s'il compte au classement |
| `src/components/dream.tsx` | « Rêve réalisé » : la fête plein écran quand tu coches un rêve écrit avec tes mots (médaille, confettis, depuis quand il attendait, le combien-tième, le prochain haut fait de la liste, partager) |
| `src/components/swipe.tsx` | Glisser une ligne vers la gauche pour faire apparaître « Supprimer » (react-native-gesture-handler ; racine `GestureHandlerRootView` dans `_layout.tsx`) |

La mémoire du jeu est dans `src/lib/game.tsx` (progression, compte sans mot de passe, envoi au serveur, médailles des collections, limite sur l'honneur, chaîne YouTube). Les écrans y lisent `S`, une copie de la progression refaite à chaque changement ; pour la relire juste après un geste, `latest()`. Les règles du classement viennent de `core/src/board.ts`. Le défi du jour (lieu tout près prouvé par GPS, tirage, « un autre », photo, nombre de joueurs qui l'ont relevé) est dans `src/lib/daily.ts` ; l'appareil photo, la vérification de la photo et les souvenirs dans `src/lib/photo.ts`. La rareté (combien de joueurs ont un haut fait, fonction `ach_rarity`) est dans `src/lib/rarity.ts`, gardée 10 minutes. La chaîne YouTube passe par la fonction serveur `youtube` (`edge()` dans `src/lib/api.ts`). Le rappel du soir est dans `src/lib/reminder.ts` : une notification programmée sur le téléphone (`expo-notifications`), qui marche dans Expo Go ; `reminder.web.ts` le remplace par rien sur le web. La connexion par e-mail ou Google (Supabase Auth) est dans `src/lib/signin.ts`, et la demande « Enregistre ta progression » dans `src/lib/offer.ts` (règle `secureWhy` de `core/src/secure.ts`). La position passe toujours par `src/lib/where.ts` : ce que l'iPhone permet, l'explication avant la demande (`src/lib/why.ts`), et où tu es ; sans réseau, les positions attendent dans `src/lib/waiting.ts`. La validation automatique est dans `src/lib/auto.ts`, et ses demandes dans `src/lib/ask.ts`. Les appels au serveur sont dans `src/lib/api.ts`, et Wikipédia et Commons dans `src/lib/wiki.ts`. Le partage (feuille de partage d'iOS, adresse du site au bout) est dans `src/lib/share.ts`.

## Vérifier

```bash
npx tsc --noEmit
npx expo lint
npx expo export --platform ios
```
