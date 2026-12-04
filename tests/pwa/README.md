# Tests de l'app web (PWA) et du serveur

Harnais écrit pendant le développement de la PWA. Il teste la base (fonctions SQL), les fonctions Edge (Dehors+, Stripe) et l'app de bout en bout dans un navigateur. Il reste la référence de comportement pour la réécriture en React Native, qui garde le même serveur.

## Prérequis

- PostgreSQL 16 sur `127.0.0.1:5432`, utilisateur `postgres`, mot de passe `test` (ou `PGPASSWORD`), avec l'extension `unaccent`.
- Python 3 avec `psycopg` et `playwright` (navigateur Chromium installé).
- Deno pour `test_functions.py` (variable `DENO` si `deno` n'est pas dans le PATH).
- Node pour `jscheck.js`.

## Lancer

```bash
./run_all.sh                      # tout : parcours de bout en bout, base, fonctions
./rebuild_db.sh && python3 test_sql.py   # un seul fichier
SRC=chemin/vers/index.html python3 e2e_lieux.py   # tester une autre version de la page
```

Les copies de la page, captures d'écran et fichiers de travail vont dans `.out/` (ignoré par git).

## Ce que couvre chaque fichier

| Fichier | Contenu |
|---|---|
| `rebuild_db.sh` | Recrée la base `dehors_test` : auth émulé (`auth_schema.sql`) puis les fichiers de `supabase/` (sauf `05`, qui demande l'extension `http`) |
| `shim2.py` | Faux Supabase : API REST, appels de fonctions et Auth, branchés sur la base locale |
| `mock_stripe.py`, `fnrun/serve.ts` | Faux Stripe et lanceur des fonctions Edge sous Deno |
| `test_sql.py` | Comptes, sauvegarde, classement, lieux partenaires |
| `test_auth_sql.py` | Comptes reliés à une adresse e-mail ou à Google |
| `test_plus_sql.py` | Dehors+ : statut, passes de saison, liste d'attente, paiements appliqués |
| `test_functions.py` | Fonctions `plus` et `stripe-webhook` (signature, essai, Fondateur, rétractation…) |
| `e2e.py` | Parcours de base : accueil, validation GPS, hauts faits, classement, profil |
| `e2e_auth.py` | Sécurisation du compte, connexion par e-mail, code de récupération |
| `e2e_plus.py`, `e2e_pay.py` | Dehors+ dans l'app et paiement Stripe (mode test) |
| `e2e_lieux.py` | Incontournables, fiche lieu, recherche, Ma liste, défis du téléphone |
| `jscheck.js` | Vérifie la syntaxe du JavaScript d'une page |
