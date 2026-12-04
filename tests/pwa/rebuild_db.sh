#!/bin/bash
# Recrée la base de test locale (PostgreSQL 16) : auth émulé + schéma Dehors + comptes reliés + Dehors+ + incontournables
set -e
export PGPASSWORD=${PGPASSWORD:-test}
H="-h 127.0.0.1 -U postgres"
D=$(cd "$(dirname "$0")" && pwd); REPO=$(cd "$D/../.." && pwd)
psql $H -d postgres -qc "drop database if exists dehors_test with (force)" -c "create database dehors_test"
psql $H -d dehors_test -q -v ON_ERROR_STOP=1 -f "$D/auth_schema.sql" > /dev/null
for f in schema.sql 02_comptes_relies.sql 03_dehors_plus.sql 04_incontournables.sql; do
  psql $H -d dehors_test -q -v ON_ERROR_STOP=1 -f "$REPO/supabase/$f" > /dev/null
done
# Comme sur Supabase (droits par défaut) : le rôle serveur peut appeler toutes les fonctions publiques
psql $H -d dehors_test -qc "grant execute on all functions in schema public to service_role"
echo "base prête"
