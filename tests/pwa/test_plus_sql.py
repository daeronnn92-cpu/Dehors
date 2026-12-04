import json, psycopg
DSN = "host=127.0.0.1 port=5432 dbname=dehors_test user=postgres password=test"
ok = 0; bad = []
def check(n, c, i=""):
    global ok
    if c: ok += 1
    else: bad.append(f"{n} :: {i}")
def adm(sql, p=None):
    with psycopg.connect(DSN, autocommit=True) as c:
        cur = c.cursor(); cur.execute(sql, p); return cur.fetchall() if cur.description else None
def call(fn, role="anon", **kw):
    with psycopg.connect(DSN) as c:
        cur = c.cursor(); cur.execute(f"set local role {role}")
        args = ", ".join(f"{k} => %({k})s" for k in kw)
        params = {k: (json.dumps(v) if isinstance(v, (dict, list)) else v) for k, v in kw.items()}
        try:
            cur.execute(f"select to_jsonb(public.{fn}({args}))", params); r = cur.fetchone()[0]; c.commit(); return r
        except Exception as e:
            c.rollback(); return {"_err": str(e).splitlines()[0]}
adm("truncate public.accounts cascade; truncate public.venues; delete from auth.users; truncate public.funnel")
KA, KB, KC, KD = "AAAAAAAAAAAAAAA1", "BBBBBBBBBBBBBBB2", "CCCCCCCCCCCCCCC3", "DDDDDDDDDDDDDDD4"
A = call("register", p_key=KA, p_pseudo="Abo")["id"]; B = call("register", p_key=KB, p_pseudo="Fondatrice")["id"]
C = call("register", p_key=KC, p_pseudo="Invité")["id"]; D = call("register", p_key=KD, p_pseudo="Admin1")["id"]
adm("insert into public.admins(id) values (%s)", (D,))
r = call("me", p_key=KA); check("compte gratuit par défaut", r["plus"] is False and r["plan"] == "free" and r["passes"] == [] and r["managed"] is False, r)
check("l'app ne peut pas se donner Dehors+", "_err" in call("pay_apply", p_account=A, p_kind="founder") and "_err" in call("pay_account", p_key=KA))
for t in ["season_passes", "plus_interest", "funnel"]:
    try:
        with psycopg.connect(DSN) as c: c.execute("set local role anon"); c.execute(f"select * from public.{t}"); bad.append(t + " lisible")
    except Exception: ok += 1
r = call("pay_account", "service_role", p_key=KA); check("le serveur retrouve le compte", r["id"] == A and r["pseudo"] == "Abo", r)
r = call("pay_apply", "service_role", p_account=A, p_kind="subscription", p_until="2030-01-01T00:00:00Z", p_customer="cus_1", p_subscription="sub_1")
check("abonnement appliqué", r == {"ok": True, "plus": True}, r)
check("badge public", adm("select plus from public.players where id=%s", (A,))[0][0] is True)
r = call("me", p_key=KA); check("me : abonné, géré par Stripe", r["plus"] and r["plan"] == "plus" and r["managed"] and r["subscribed"] and r["plan_started"], r)
r = call("pay_account", "service_role", p_key=KA); check("le serveur voit l'abonnement", r["subscription"] == "sub_1" and r["customer"] == "cus_1" and r["plus"], r)
t0 = adm("select plan_started from public.accounts where id=%s", (A,))[0][0]
call("pay_apply", "service_role", p_account=A, p_kind="subscription", p_until="2031-01-01T00:00:00Z", p_subscription="sub_1")
check("renouvellement : date de début inchangée", adm("select plan_started, plan_until from public.accounts where id=%s", (A,))[0] == (t0, adm("select timestamptz '2031-01-01T00:00:00Z'")[0][0]))
check("compte par client Stripe", call("pay_account_by_customer", "service_role", p_customer="cus_1") == A)
check("suppression bloquée pendant l'abonnement", call("delete_account", p_key=KA)["error"] == "subscription")
check("cadeau sans effet sur un abonné Stripe", call("admin_gift_plus", p_key=KD, p_pseudo="Abo", p_days=0)["plus"] is True)
r = call("pay_apply", "service_role", p_account=A, p_kind="subscription_end", p_until="2026-11-22T00:00:00Z", p_subscription="sub_1")
check("fin d'abonnement", r["plus"] is False and adm("select plus from public.players where id=%s", (A,))[0][0] is False, r)
check("suppression possible ensuite", adm("select stripe_subscription_id, plan_started from public.accounts where id=%s", (A,))[0] == (None, None))
r = call("pay_apply", "service_role", p_account=A, p_kind="pass", p_season="automne-2026"); check("pass saison", r["ok"] and r["plus"] is False, r)
check("passes listés", call("me", p_key=KA)["passes"] == ["automne-2026"])
check("saison invalide refusée", call("pay_apply", "service_role", p_account=A, p_kind="pass", p_season="noel-2026")["error"] == "season")
check("places Fondateur : 300", call("plus_status") == {"founder_left": 300})
call("pay_apply", "service_role", p_account=B, p_kind="founder")
check("Fondateur à vie", call("me", p_key=KB)["plus"] is True and call("plus_status") == {"founder_left": 299})
check("cadeau refusé aux non-admins", call("admin_gift_plus", p_key=KA, p_pseudo="Invité", p_days=30)["error"] == "admin")
r = call("admin_gift_plus", p_key=KD, p_pseudo="invité", p_days=30); check("cadeau de 30 jours", r["ok"] and r["plus"], r)
check("Fondateur intact après cadeau", call("admin_gift_plus", p_key=KD, p_pseudo="Fondatrice", p_days=0)["plus"] is True)
check("retrait du cadeau", call("admin_gift_plus", p_key=KD, p_pseudo="Invité", p_days=0)["plus"] is False)
adm("update public.accounts set plan='plus', plan_until=now()-interval '1 day' where id=%s", (C,)); adm("update public.players set plus=true where id=%s", (C,))
check("abonnement expiré : badge retiré à l'ouverture", call("me", p_key=KC)["plus"] is False and adm("select plus from public.players where id=%s", (C,))[0][0] is False)
check("liste d'attente", call("plus_interest", p_key=KA, p_offer="annual")["ok"] and call("plus_interest", p_key=KA, p_offer="founder")["ok"]
      and adm("select offer from public.plus_interest where account_id=%s", (A,))[0][0] == "founder")
check("offre inconnue refusée", call("plus_interest", p_key=KA, p_offer="gratuit")["error"] == "offer")
for s in ["open", "open", "plus_view:rank", "evil'; drop", "checkout:annual"]: call("track", p_step=s)
f = dict(adm("select step, n from public.funnel"))
check("compteurs anonymes", f == {"open": 2, "plus_view:rank": 1, "checkout:annual": 1}, f)
check("classement : badge visible", call("board_position", p_points=0) is not None and adm("select count(*) from public.players where plus")[0][0] == 1)
six = [{"t": f"HF{i}", "icon": "star", "pts": 10, "col": "#F3EF5C"} for i in range(6)]
call("save", p_key=KA, p_player={"points": 10, "count": 1, "showcase": six})
check("vitrine gratuite : 3", adm("select jsonb_array_length(showcase) from public.players where id=%s", (A,))[0][0] == 3)
call("save", p_key=KB, p_player={"points": 10, "count": 1, "showcase": six})
check("vitrine Dehors+ : 6", adm("select jsonb_array_length(showcase) from public.players where id=%s", (B,))[0][0] == 6)
call("admin_gift_plus", p_key=KD, p_pseudo="Invité", p_days=30)
call("save", p_key=KC, p_player={"points": 10, "count": 1, "showcase": six})
check("vitrine offerte : 6", adm("select jsonb_array_length(showcase) from public.players where id=%s", (C,))[0][0] == 6)
call("admin_gift_plus", p_key=KD, p_pseudo="Invité", p_days=0)
call("save", p_key=KC, p_player={"points": 10, "count": 1, "showcase": six})
check("fin du cadeau : retour à 3", adm("select jsonb_array_length(showcase) from public.players where id=%s", (C,))[0][0] == 3)
big = [{"t": "x" * 600}] * 6
check("vitrine trop lourde ignorée", call("save", p_key=KB, p_player={"points": 10, "count": 1, "showcase": big})["ok"]
      and adm("select jsonb_array_length(showcase) from public.players where id=%s", (B,))[0][0] == 0)
check("statistiques réservées aux admins", call("admin_plus_stats", p_key=KA)["error"] == "admin")
st = call("admin_plus_stats", p_key=KD)
check("statistiques admin", st["ok"] and st["founders"] == 1 and st["waitlist"] == {"founder": 1} and st["funnel"].get("open") == 2 and st["passes"] == 1, st)
print(f"{ok} tests OK, {len(bad)} échec(s)"); [print(" ✗", b) for b in bad]
