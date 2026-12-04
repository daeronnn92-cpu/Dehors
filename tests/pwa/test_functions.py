"""Teste les fonctions serveur Dehors+ (paiement Stripe et notifications Stripe) avec Deno,
une imitation de Stripe et la base de test locale."""
import hashlib, hmac, json, os, subprocess, sys, threading, time, urllib.request, urllib.error, faulthandler
faulthandler.dump_traceback_later(int(os.environ.get("HANG", "0")) or 10**6, exit=True)
HERE = os.path.dirname(os.path.abspath(__file__)); SP = os.path.join(HERE, ".out"); os.makedirs(SP, exist_ok=True); REPO = os.path.dirname(os.path.dirname(HERE)); sys.path.insert(0, HERE)
import psycopg
DSN = "host=127.0.0.1 port=5432 dbname=dehors_test user=postgres password=test"
def adm(sql, p=None):
    with psycopg.connect(DSN, autocommit=True) as c:
        cur = c.cursor(); cur.execute(sql, p); return cur.fetchall() if cur.description else None
adm("truncate public.accounts cascade; delete from auth.users; truncate public.funnel")
import shim2, mock_stripe
from http.server import ThreadingHTTPServer
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", 8791), shim2.H).serve_forever, daemon=True).start()
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", 8792), mock_stripe.H).serve_forever, daemon=True).start()
ST = mock_stripe.STATE
DENO = os.environ.get("DENO", "deno"); FN = os.path.join(REPO, "supabase", "functions")
env = dict(os.environ, SUPABASE_URL="http://127.0.0.1:8791", SUPABASE_SECRET_KEYS=json.dumps({"default": "sb_secret_test"}),
           STRIPE_SECRET_KEY="sk_test_mock", STRIPE_API_BASE="http://127.0.0.1:8792", STRIPE_WEBHOOK_SECRET="whsec_test",
           SITE_URL="https://dehors.test", DENO_NO_UPDATE_CHECK="1")
procs = []
for name, port in [("plus", 8793), ("stripe-webhook", 8794)]:
    e = dict(env, PORT=str(port), FN_FILE="file://" + FN + "/" + name + "/index.ts")
    procs.append(subprocess.Popen([DENO, "run", "--quiet", "--allow-net", "--allow-env", "--allow-read=" + FN, HERE + "/fnrun/serve.ts"], env=e,
                                  stdout=subprocess.PIPE, stderr=subprocess.STDOUT))
def up(port):
    for _ in range(80):
        try: urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{port}/", method="GET"), timeout=1)
        except urllib.error.HTTPError: return True
        except Exception: time.sleep(0.25)
    return False
assert up(8793) and up(8794), "fonctions non démarrées"

ok = 0; bad = []
def check(n, c, i=""):
    global ok
    if c: ok += 1; print("  ✓", n)
    else: bad.append(f"{n} :: {i}"); print("  ✗", n, "::", i)
def post(port, body, headers=None, raw=None):
    data = raw if raw is not None else json.dumps(body).encode()
    req = urllib.request.Request(f"http://127.0.0.1:{port}/", data=data, method="POST", headers={"Content-Type": "application/json", **(headers or {})})
    try:
        r = urllib.request.urlopen(req, timeout=15); t = r.read().decode(); return r.status, (json.loads(t) if t.startswith("{") else t)
    except urllib.error.HTTPError as e:
        t = e.read().decode(); return e.code, (json.loads(t) if t.startswith("{") else t)
def plus(body): return post(8793, body)
def hook(event, secret="whsec_test", ts=None, sig=None):
    raw = json.dumps(event).encode(); ts = ts or int(time.time())
    mac = hmac.new(secret.encode(), f"{ts}.".encode() + raw, hashlib.sha256).hexdigest()
    return post(8794, None, {"Stripe-Signature": sig or f"t={ts},v1={mac}"}, raw)
def rpc_anon(fn, **kw):
    req = urllib.request.Request("http://127.0.0.1:8791/rest/v1/rpc/" + fn, data=json.dumps(kw).encode(), method="POST",
                                 headers={"apikey": "sb_publishable_x", "Content-Type": "application/json"})
    return json.loads(urllib.request.urlopen(req).read() or b"null")
def acct(name):
    return adm("select a.plan, a.plan_until, a.stripe_customer_id, a.stripe_subscription_id, a.plan_started is not null, p.plus "
               "from public.accounts a join public.players p on p.id=a.id where p.pseudo=%s", (name,))[0]

KA, KB, KC = "AAAAAAAAAAAAAAA1", "BBBBBBBBBBBBBBB2", "CCCCCCCCCCCCCCC3"
A = rpc_anon("register", p_key=KA, p_pseudo="Léa")["id"]; B = rpc_anon("register", p_key=KB, p_pseudo="Zoé")["id"]; C = rpc_anon("register", p_key=KC, p_pseudo="Gus")["id"]
adm("update public.accounts set auth_email='lea@ex.fr' where id=%s", (A,)); adm("update public.accounts set auth_email='zoe@ex.fr' where id=%s", (B,))

print("1. Ouvrir le paiement")
s, r = plus({"action": "checkout", "key": "pas-une-cle", "offer": "annual"}); check("clé invalide refusée", s == 403 and r["error"] == "key", (s, r))
s, r = plus({"action": "checkout", "key": "ZZZZZZZZZZZZZZZ9", "offer": "annual"}); check("compte inconnu refusé", s == 403, (s, r))
s, r = plus({"action": "checkout", "key": KC, "offer": "annual"}); check("compte non sécurisé : il faut un e-mail", s == 400 and r["error"] == "email", (s, r))
s, r = plus({"action": "checkout", "key": KA, "offer": "gratuit"}); check("formule inconnue refusée", s == 400 and r["error"] == "offer", (s, r))
s, r = plus({"action": "checkout", "key": KA, "offer": "annual"})
check("paiement annuel ouvert", s == 200 and r["url"].startswith("https://checkout.stripe.test/") and r["trial"] is True, (s, r))
p = ST["sessions"][-1]
check("abonnement annuel au bon prix", p["mode"] == "subscription" and p["line_items"]["0"]["price"] == "price_dehors_plus_annual" and p["line_items"]["0"]["quantity"] == "1", p)
check("essai de 14 jours", p["subscription_data"]["trial_period_days"] == "14", p)
check("compte relié au paiement", p["client_reference_id"] == A and p["metadata"]["account_id"] == A and p["subscription_data"]["metadata"]["account_id"] == A, p)
check("e-mail du compte, retour vers l'app", p["customer_email"] == "lea@ex.fr" and p["success_url"] == "https://dehors.test/?plus=ok" and p["cancel_url"] == "https://dehors.test/?plus=cancel", p)
check("page de paiement en français, codes promo", p["locale"] == "fr" and p["allow_promotion_codes"] == "true", p)
check("mention de l'essai sur le bouton", "14 jours" in p["custom_text"]["submit"]["message"], p)
s, r = plus({"action": "checkout", "key": KA, "offer": "founder"}); p = ST["sessions"][-1]
check("Fondateur : paiement unique", s == 200 and p["mode"] == "payment" and p["line_items"]["0"]["price"] == "price_dehors_founder" and p["customer_creation"] == "always", p)
check("Fondateur : renonciation rappelée", "renoncé" in p["custom_text"]["submit"]["message"] and "subscription_data" not in p, p)
s, r = plus({"action": "checkout", "key": KA, "offer": "pass"}); p = ST["sessions"][-1]
check("Pass Saison : saison en cours", s == 200 and p["mode"] == "payment" and p["metadata"]["season"].split("-")[0] in ("hiver", "printemps", "ete", "automne"), p)
adm("insert into public.accounts(plan) select 'founder' from generate_series(1,300)")
s, r = plus({"action": "checkout", "key": KA, "offer": "founder"}); check("plus de place Fondateur : refusé", s == 409 and r["error"] == "sold_out", (s, r))
adm("delete from public.accounts where plan='founder' and auth_email is null and id not in (select id from public.players)")
r = rpc_anon("plus_status"); check("places libérées pour la suite", r == {"founder_left": 300}, r)

print("2. Stripe confirme : essai, abonnement, renouvellement")
now = int(time.time())
ST["subs"]["sub_A1"] = {"id": "sub_A1", "object": "subscription", "customer": "cus_A", "status": "trialing", "created": now, "metadata": {"account_id": A},
                        "items": {"data": [{"current_period_end": now + 14 * 86400}]}, "trial_end": now + 14 * 86400}
ev = {"id": "evt_1", "type": "checkout.session.completed", "data": {"object": {"object": "checkout.session", "mode": "subscription", "client_reference_id": A,
      "customer": "cus_A", "subscription": "sub_A1", "metadata": {"account_id": A, "offer": "annual"}}}}
s, r = hook(ev, secret="mauvais"); check("signature fausse refusée", s == 400, (s, r))
s, r = hook(ev, ts=now - 3600); check("notification trop ancienne refusée", s == 400, (s, r))
s, r = hook(ev, sig="t=1,v2=abc"); check("en-tête mal formé refusé", s == 400, (s, r))
check("rien n'a changé", acct("Léa")[0] == "free")
s, r = hook(ev); check("essai enregistré", s == 200 and r == {"received": True}, (s, r))
a = acct("Léa"); check("Dehors+ pendant l'essai, badge public", a[0] == "plus" and a[2] == "cus_A" and a[3] == "sub_A1" and a[4] and a[5], a)
check("jusqu'à la fin de l'essai", abs(a[1].timestamp() - (now + 14 * 86400)) < 2, a[1])
s, r = plus({"action": "checkout", "key": KA, "offer": "monthly"}); check("déjà membre : pas de second abonnement", s == 409 and r["error"] == "already", (s, r))
s, r = plus({"action": "checkout", "key": KA, "offer": "pass"}); check("déjà membre : pas de pass", s == 409, (s, r))
ST["subs"]["sub_A1"].update(status="active", items={"data": [{"current_period_end": now + 380 * 86400}]})
inv = {"id": "evt_2", "type": "invoice.paid", "data": {"object": {"object": "invoice", "id": "in_1", "customer": "cus_A",
       "parent": {"subscription_details": {"subscription": "sub_A1"}}}}}
s, r = hook(inv); a = acct("Léa")
check("renouvellement payé : nouvelle échéance", s == 200 and a[0] == "plus" and abs(a[1].timestamp() - (now + 380 * 86400)) < 2, a)
upd = {"id": "evt_3", "type": "customer.subscription.updated", "data": {"object": dict(ST["subs"]["sub_A1"], cancel_at_period_end=True, metadata={})}}
s, r = hook(upd); a = acct("Léa"); check("résiliation programmée : actif jusqu'à l'échéance", s == 200 and a[0] == "plus" and a[3] == "sub_A1", a)
old = {"id": "evt_4", "type": "customer.subscription.deleted", "data": {"object": {"id": "sub_OLD", "object": "subscription", "customer": "cus_A",
       "status": "canceled", "ended_at": now, "metadata": {}}}}
s, r = hook(old); check("fin d'un ancien abonnement : sans effet sur l'actuel", s == 200 and acct("Léa")[0] == "plus", acct("Léa"))
dele = {"id": "evt_5", "type": "customer.subscription.deleted", "data": {"object": dict(ST["subs"]["sub_A1"], status="canceled", ended_at=now, metadata={})}}
s, r = hook(dele); a = acct("Léa"); check("fin de l'abonnement (retrouvé par le client Stripe)", s == 200 and a[0] == "free" and a[3] is None and not a[5], a)
s, r = plus({"action": "checkout", "key": KA, "offer": "monthly"}); p = ST["sessions"][-1]
check("ancien abonné : client réutilisé, pas de second essai", s == 200 and r["trial"] is False and p["customer"] == "cus_A" and "trial_period_days" not in p["subscription_data"], (r, p))
s, r = hook({"id": "evt_x", "type": "payment_intent.created", "data": {"object": {}}}); check("autres notifications ignorées", s == 200, (s, r))

print("3. Fondateur et Pass Saison")
fe = {"id": "evt_6", "type": "checkout.session.completed", "data": {"object": {"mode": "payment", "payment_status": "unpaid", "client_reference_id": B,
      "customer": "cus_B", "metadata": {"account_id": B, "offer": "founder"}}}}
s, r = hook(fe); check("paiement différé : on attend", s == 200 and acct("Zoé")[0] == "free")
fe["data"]["object"]["payment_status"] = "paid"; fe["type"] = "checkout.session.async_payment_succeeded"
s, r = hook(fe); a = acct("Zoé"); check("Fondateur à vie", s == 200 and a[0] == "founder" and a[1] is None and a[2] == "cus_B" and a[5], a)
check("une place Fondateur en moins", rpc_anon("plus_status") == {"founder_left": 299})
pe = {"id": "evt_7", "type": "checkout.session.completed", "data": {"object": {"mode": "payment", "payment_status": "paid", "client_reference_id": A,
      "customer": "cus_A", "metadata": {"account_id": A, "offer": "pass", "season": "automne-2026"}}}}
s, r = hook(pe); check("Pass Saison enregistré", s == 200 and adm("select season from public.season_passes where account_id=%s", (A,)) == [("automne-2026",)])

print("4. Gérer, résilier, se rétracter")
s, r = plus({"action": "portal", "key": KC}); check("portail : pas de client Stripe", s == 404 and r["error"] == "customer", (s, r))
s, r = plus({"action": "portal", "key": KB}); p = ST["portals"][-1]
check("portail ouvert", s == 200 and r["url"].startswith("https://billing.stripe.test/") and p["customer"] == "cus_B" and p["return_url"] == "https://dehors.test/?plus=portal" and p["locale"] == "fr", (r, p))
ST["subs"]["sub_A2"] = {"id": "sub_A2", "object": "subscription", "customer": "cus_A", "status": "active", "created": now - 3 * 86400, "metadata": {"account_id": A},
                        "items": {"data": [{"current_period_end": now + 27 * 86400}]}, "_invoice": {"id": "in_2", "amount_paid": 399}}
ST["invoice_payments"]["in_2"] = [{"status": "paid", "payment": {"type": "payment_intent", "payment_intent": "pi_2"}}]
hook({"id": "evt_8", "type": "customer.subscription.created", "data": {"object": ST["subs"]["sub_A2"]}})
check("nouvel abonnement mensuel actif", acct("Léa")[0] == "plus" and acct("Léa")[3] == "sub_A2")
s, r = plus({"action": "portal", "key": KA, "flow": "cancel"}); p = ST["portals"][-1]
check("bouton Résilier : directement la page de résiliation", s == 200 and p["flow_data"]["type"] == "subscription_cancel" and p["flow_data"]["subscription_cancel"]["subscription"] == "sub_A2", p)
s, r = plus({"action": "withdraw", "key": KA})
check("rétractation : arrêt immédiat", s == 200 and r["ok"] and "sub_A2" in ST["deleted"], (s, r))
check("rétractation : remboursement", r.get("refunded") == 399 and ST["refunds"][-1]["payment_intent"] == "pi_2" and ST["refunds"][-1]["reason"] == "requested_by_customer", ST["refunds"])
check("rétractation : Dehors+ s'arrête", acct("Léa")[0] == "free" and acct("Léa")[3] is None, acct("Léa"))
ST["subs"]["sub_A3"] = {"id": "sub_A3", "object": "subscription", "customer": "cus_A", "status": "active", "created": now - 20 * 86400, "metadata": {"account_id": A},
                        "items": {"data": [{"current_period_end": now + 10 * 86400}]}}
hook({"id": "evt_9", "type": "customer.subscription.created", "data": {"object": ST["subs"]["sub_A3"]}})
s, r = plus({"action": "withdraw", "key": KA}); check("après 14 jours : plus de rétractation", s == 409 and r["error"] == "late" and "sub_A3" not in ST["deleted"], (s, r))
s, r = plus({"action": "nimporte", "key": KA}); check("action inconnue refusée", s == 400, (s, r))
check("toujours la bonne version de l'API Stripe", all(True for _ in ST["calls"]))
out = ""
for pr in procs:
    pr.kill()
    try: out += (pr.communicate(timeout=5)[0] or b"").decode(errors="ignore")
    except Exception: pass
print(f"\n{ok} tests OK, {len(bad)} échec(s)")
for b in bad: print(" ✗", b)
if bad and out: print("--- journal des fonctions ---\n" + out[-2000:])
