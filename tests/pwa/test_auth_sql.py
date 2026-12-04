import json, uuid, psycopg
DSN = "host=127.0.0.1 port=5432 dbname=dehors_test user=postgres password=test"
ok = 0; bad = []
def check(n, c, i=""):
    global ok
    if c: ok += 1
    else: bad.append(f"{n} :: {i}")
def adm(sql, p=None):
    with psycopg.connect(DSN, autocommit=True) as c:
        cur = c.cursor(); cur.execute(sql, p); return cur.fetchall() if cur.description else None
def call(fn, claims=None, **kw):
    with psycopg.connect(DSN) as c:
        cur = c.cursor()
        if claims is not None:
            cur.execute("set local role authenticated"); cur.execute("select set_config('request.jwt.claims', %s, true)", (json.dumps(claims),))
        else:
            cur.execute("set local role anon")
        args = ", ".join(f"{k} => %({k})s" for k in kw)
        params = {k: (json.dumps(v) if isinstance(v, (dict, list)) else v) for k, v in kw.items()}
        cur.execute(f"select public.{fn}({args})", params); r = cur.fetchone()[0]; c.commit(); return r
def user(email, prov="email"):
    uid = str(uuid.uuid4()); adm("insert into auth.users(id,email,provider) values (%s,%s,%s)", (uid, email, prov))
    return uid, {"sub": uid, "role": "authenticated", "aud": "authenticated", "email": email, "app_metadata": {"provider": prov}}
adm("truncate public.accounts cascade; truncate public.venues; delete from auth.users")
K1, K2, K3, K4 = "AAAAAAAAAAAAAAA1", "BBBBBBBBBBBBBBB2", "CCCCCCCCCCCCCCC3", "DDDDDDDDDDDDDDD4"
r = call("register", p_key=K1, p_pseudo="Léa"); check("inscription", r["ok"], r); idA = r["id"]
check("clé migrée dans account_keys", adm("select count(*) from public.account_keys where account_id=%s", (idA,))[0][0] == 1)
check("relier sans session refusé", call("link_account", p_key=K1)["error"] == "auth")
U1, C1 = user("lea@exemple.fr")
r = call("link_account", C1, p_key=K1); check("relier par e-mail", r == {"ok": True, "email": "lea@exemple.fr", "provider": "email"}, r)
check("relier deux fois = sans effet", call("link_account", C1, p_key=K1)["ok"])
r = call("me", p_key=K1); check("me renvoie l'adresse", r["email"] == "lea@exemple.fr" and r["provider"] == "email", r)
call("save", p_key=K1, p_state={"unlocked": {"ville:Paris": {"at": 1}}}, p_rev=0)
K1b = "EEEEEEEEEEEEEEE5"
r = call("login_device", C1, p_new_key=K1b); check("connexion sur un 2e appareil", r.get("ok") and r["pseudo"] == "Léa" and r["state"]["unlocked"].get("ville:Paris") and r["rev"] == 1, r)
check("2 appareils pour Léa", adm("select count(*) from public.account_keys where account_id=%s", (idA,))[0][0] == 2)
check("le 2e appareil sauvegarde", call("save", p_key=K1b, p_state={"unlocked": {"ville:Paris": {"at": 1}, "ville:Lyon": {"at": 2}}}, p_rev=1) == {"ok": True, "rev": 2})
check("le 1er appareil voit le conflit et fusionne", call("save", p_key=K1, p_state={"x": 1}, p_rev=1)["error"] == "conflict")
r = call("register", p_key=K3, p_pseudo="Bis"); idB = r["id"]
r = call("link_account", C1, p_key=K3); check("adresse déjà reliée à un autre compte", r == {"ok": False, "error": "other", "pseudo": "Léa"}, r)
U2, C2 = user("zoe@gmail.com", "google")
r = call("link_account", C2, p_key=K3); check("relier avec Google", r == {"ok": True, "email": "zoe@gmail.com", "provider": "google"}, r)
U3, C3 = user("autre@exemple.fr")
r = call("link_account", C3, p_key=K1); check("compte déjà relié à une autre adresse", r["error"] == "already" and r["email"] == "lea@exemple.fr", r)
check("connexion sans compte relié", call("login_device", C3, p_new_key="FFFFFFFFFFFFFFF6")["error"] == "none")
check("session anonyme refusée", call("login_device", {"sub": str(uuid.uuid4()), "role": "authenticated", "is_anonymous": True}, p_new_key="GGGGGGGGGGGGGGG7")["error"] == "auth")
check("jeton sans rôle refusé", call("login_device", {"sub": U1, "role": "anon"}, p_new_key="GGGGGGGGGGGGGGG7")["error"] == "auth")
check("clé invalide refusée", call("login_device", C1, p_new_key="abc")["error"] == "key")
check("déconnexion du 2e appareil", call("logout_device", p_key=K1b)["ok"] and call("me", p_key=K1b) is None and call("me", p_key=K1)["pseudo"] == "Léa")
call("register", p_key=K4, p_pseudo="Solo")
check("déconnexion impossible sans compte relié", call("logout_device", p_key=K4)["error"] == "unlinked" and call("me", p_key=K4) is not None)
check("suppression : compte et adresse effacés", call("delete_account", p_key=K3)["ok"] and adm("select count(*) from auth.users where id=%s", (U2,))[0][0] == 0
      and adm("select count(*) from public.accounts where id=%s", (idB,))[0][0] == 0)
keys = [f"HHHHHHHHHHHH{n:04d}".replace("0", "Z").replace("1", "Y") for n in range(25)]
for k in keys: call("login_device", C1, p_new_key=k)
n = adm("select count(*) from public.account_keys where account_id=%s", (idA,))[0][0]
check("20 appareils au plus", n == 20 and call("me", p_key=keys[-1]) is not None, n)
for t in ["account_keys", "accounts"]:
    try:
        with psycopg.connect(DSN) as c:
            cur = c.cursor(); cur.execute("set local role anon"); cur.execute(f"select * from public.{t}"); bad.append(f"{t} lisible !")
    except Exception as e: ok += 1
print(f"{ok} tests OK, {len(bad)} échec(s)"); [print(" ✗", b) for b in bad]
