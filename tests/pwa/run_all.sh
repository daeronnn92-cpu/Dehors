#!/bin/bash
# Tous les tests de l'ancienne PWA : parcours de bout en bout, base et fonctions
cd "$(dirname "$0")"
SRC=${SRC:-../../dehors-site/index.html}
for t in e2e_lieux.py e2e.py e2e_auth.py e2e_plus.py e2e_pay.py; do
  ./rebuild_db.sh >/dev/null
  echo "=== $t"
  SRC=$SRC timeout 1200 python3 -u $t 2>&1 | grep "✗\|vérifications\|JS:"
done
./rebuild_db.sh >/dev/null
echo "=== base et fonctions"
python3 test_sql.py | tail -1; python3 test_auth_sql.py | tail -1; ./rebuild_db.sh >/dev/null; python3 test_plus_sql.py | tail -1
pkill -f "fnrun/serve.ts"; ./rebuild_db.sh >/dev/null; HANG=150 timeout 200 python3 -u test_functions.py 2>&1 | grep "✗\|tests OK"
