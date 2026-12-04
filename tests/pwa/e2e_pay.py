"""Parcours de paiement Dehors+ dans l'app (fonction serveur « plus » imitée, base locale)."""
import json, os, re, sys, threading, time
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
HERE = os.path.dirname(os.path.abspath(__file__)); SP = os.path.join(HERE, ".out"); os.makedirs(SP, exist_ok=True); REPO = os.path.dirname(os.path.dirname(HERE)); sys.path.insert(0, HERE)
import psycopg
DSN = "host=127.0.0.1 port=5432 dbname=dehors_test user=postgres password=test"
def admin(sql, p=None):
    with psycopg.connect(DSN, autocommit=True) as c:
        cur = c.cursor(); cur.execute(sql, p); return cur.fetchall() if cur.description else None
admin("truncate public.accounts cascade; truncate public.venues; delete from auth.users; truncate public.funnel")
import shim2
from playwright.sync_api import sync_playwright

SITE = SP + "/site16t"; os.makedirs(SITE, exist_ok=True)
src = open(os.environ.get("SRC", os.path.join(REPO, "dehors-site", "index.html"))).read()
a = 'const SUPA_URL = "https://xyyffpfrzfeimddieoti.supabase.co";'; assert src.count(a) == 1
open(SITE + "/index.html", "w").write(src.replace(a, 'const SUPA_URL = "http://127.0.0.1:8791";'))
class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", 8791), shim2.H).serve_forever, daemon=True).start()
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", 8790), partial(Q, directory=SITE)).serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8790/index.html"
PARIS = {"latitude": 48.8566, "longitude": 2.3522}; LYON = {"latitude": 45.764, "longitude": 4.8357}; NICE = {"latitude": 43.7102, "longitude": 7.262}
SHOTS = SP + "/shots16"; os.makedirs(SHOTS, exist_ok=True)
ok = 0; bad = []; errors = []; PUMP = []; CALLS = []; REPLY = {}
def check(name, cond, info=""):
    global ok
    if cond: ok += 1; print("  ✓", name, flush=True)
    else: bad.append(f"{name} :: {info}"); print("  ✗", name, "::", info, flush=True)
def wait_db(sql, p, pred, timeout=25):
    t = time.time(); r = None
    while time.time() - t < timeout:
        r = admin(sql, p)
        if pred(r): return r
        PUMP[-1].wait_for_timeout(250)
    return r
def wait_js(page, expr, timeout=20000):
    try: page.wait_for_function(expr, timeout=timeout); return True
    except Exception: return False
def shot(page, name, sel=None):
    if sel: page.evaluate("s=>{const e=document.querySelector(s);e&&e.scrollIntoView({block:'center'})}", sel)
    page.wait_for_timeout(450); page.screenshot(path=f"{SHOTS}/{name}.png")
def calm(p): p.evaluate("localStorage.setItem('dehors_secure',JSON.stringify({n:4,at:Date.now()-5*864e5,g:0,r:0}));localStorage.setItem('dehors_plus',JSON.stringify({last:Date.now(),rk:4}))")
def fn_route(route):
    body = json.loads(route.request.post_data or "{}"); CALLS.append(body)
    act = body.get("action"); r = REPLY.get(act, {"error": "server"})
    if callable(r): r = r(body)
    route.fulfill(status=200, headers={"Access-Control-Allow-Origin": "*"}, content_type="application/json", body=json.dumps(r))
def pid(name): return admin("select id from public.players where pseudo=%s", (name,))[0][0]

with sync_playwright() as pw:
    br = pw.chromium.launch()
    def ctx(geo, scheme="dark"):
        c = br.new_context(viewport={"width": 390, "height": 844}, geolocation=geo, permissions=["geolocation"], color_scheme=scheme, locale="fr-FR")
        c.route(re.compile(r"^https?://(?!127\.0\.0\.1).*"), lambda r: r.abort())
        c.route("http://127.0.0.1:8791/functions/v1/plus", fn_route); return c
    def page_of(c):
        p = c.new_page(); p.on("pageerror", lambda e: errors.append(str(e))); p.on("dialog", lambda d: d.accept()); PUMP.append(p); return p
    def onboard(p, name):
        p.goto(URL); p.wait_for_selector("#welcome[open]"); calm(p)
        p.click("#obNext"); p.click("#obNext"); p.wait_for_selector("#pseudoInput:visible")
        p.fill("#pseudoInput", name); p.click("#obGo"); wait_js(p, "!document.getElementById('welcome').open")
        wait_js(p, "S.checkins.length>0", 30000); p.wait_for_timeout(400); wait_js(p, "!toastBusy&&!toastQ.length", 60000)
    def by_mail(p, email, code="123456"):
        p.click("#authMail"); p.fill("#authEmail", email); p.click("#authSend")
        wait_js(p, "!document.getElementById('authCodeForm').hidden"); p.fill("#authCode", code); p.click("#authVerify")
    def close_all(p): p.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
    def refresh(p): p.evaluate("acctAt=0;refreshAccount()"); p.wait_for_timeout(900)

    print("1. Administratrice, compte sécurisé : essai de 14 jours puis activation")
    cA = ctx(PARIS); A = page_of(cA); onboard(A, "Léa")
    admin("update public.accounts set auth_email='lea@ex.fr' where id=%s", (pid("Léa"),)); admin("insert into public.admins(id) values (%s)", (pid("Léa"),))
    refresh(A); check("droits d'administration chargés", wait_js(A, "canEdit&&acctEmail==='lea@ex.fr'"))
    A.evaluate("openPlus('menu')"); A.wait_for_selector("#plusDlg[open]")
    check("paiement ouvert pour l'administratrice", A.evaluate("payOn()") and A.inner_text("#plusGo") == "Commencer mes 14 jours gratuits", A.inner_text("#plusGo"))
    check("mentions : essai, résiliation, mode test", all(x in A.inner_text("#plusFine") for x in ["14 jours", "3 clics", "Mode test"]), A.inner_text("#plusFine"))
    shot(A, "1_paiement_admin")
    def ok_checkout(b):
        uid = pid("Léa")
        def later():
            time.sleep(3)
            admin("update public.accounts set plan='plus', plan_until=now()+interval '14 days', plan_source='stripe', stripe_customer_id='cus_L', "
                  "stripe_subscription_id='sub_L', plan_started=now() where id=%s", (uid,))
        threading.Thread(target=later, daemon=True).start()
        return {"url": URL + "?plus=ok", "trial": True}
    REPLY["checkout"] = ok_checkout
    with A.expect_navigation(url=re.compile(r"plus=ok"), timeout=15000): A.click("#plusGo")
    check("demande de paiement envoyée", CALLS and CALLS[-1].get("action") == "checkout" and CALLS[-1].get("offer") == "annual" and re.fullmatch(r"[0-9A-HJKMNP-TV-Z]{16}", CALLS[-1].get("key", "")), CALLS[-1:])
    check("compté : ouverture du paiement", wait_db("select coalesce(sum(n),0) from public.funnel where step='checkout:annual'", None, lambda r: r[0][0] >= 1)[0][0] >= 1)
    check("retour : « Dehors+ s'active »", wait_js(A, "document.getElementById('status').textContent.includes('s\\'active')", 8000), A.inner_text("#status"))
    check("adresse nettoyée", wait_js(A, "!location.search.includes('plus=')", 5000), A.evaluate("location.href"))
    check("activation dès que Stripe confirme", wait_js(A, "isPlus()", 20000))
    check("bienvenue dans Dehors+", wait_js(A, "document.getElementById('tL1').textContent==='Bienvenue dans Dehors+'||document.getElementById('status').textContent.includes('bienvenue')", 15000))
    wait_js(A, "!toastBusy&&!toastQ.length", 30000); close_all(A)
    A.click("#tabbar [data-tab=profil]"); A.wait_for_selector(".plusmem")
    txt = A.inner_text(".plusmem")
    check("carte membre : gérer, résilier, se rétracter", all(x in txt for x in ["Gérer mon abonnement", "Résilier mon abonnement", "Me rétracter"]), txt)
    shot(A, "2_carte_abonne", ".plusmem")
    REPLY["portal"] = lambda b: {"url": URL + "?plus=portal"}
    with A.expect_navigation(url=re.compile(r"plus=portal"), timeout=15000): A.click(".plusmem .linkbtn:has-text('Résilier mon abonnement')")
    check("bouton Résilier : portail Stripe, page de résiliation", CALLS[-1] == {"key": CALLS[-1]["key"], "action": "portal", "flow": "cancel"}, CALLS[-1])
    check("retour du portail : compte relu", wait_js(A, "!location.search.includes('plus=')&&isPlus()", 10000))
    wait_js(A, "!toastBusy&&!toastQ.length", 30000); close_all(A)
    A.click("#tabbar [data-tab=profil]"); A.wait_for_selector(".plusmem")
    with A.expect_navigation(url=re.compile(r"plus=portal"), timeout=15000): A.click(".plusmem .ghost:has-text('Gérer mon abonnement')")
    check("bouton Gérer : portail Stripe", CALLS[-1].get("action") == "portal" and CALLS[-1].get("flow") == "", CALLS[-1])
    wait_js(A, "isPlus()", 10000); wait_js(A, "!toastBusy&&!toastQ.length", 30000); close_all(A)
    def withdraw(b):
        admin("update public.accounts set plan='free', plan_until=now(), stripe_subscription_id=null, plan_started=null where id=%s", (pid("Léa"),))
        return {"ok": True, "at": "2026-11-22T15:02:00Z", "refunded": 0}
    REPLY["withdraw"] = withdraw
    A.click("#tabbar [data-tab=profil]"); A.wait_for_selector(".plusmem")
    A.click(".plusmem .linkbtn:has-text('Me rétracter')")
    check("rétractation : confirmation horodatée", wait_js(A, "document.getElementById('status').textContent.includes('Rétractation enregistrée le')", 10000) and "Rien n'a été prélevé" in A.inner_text("#status"), A.inner_text("#status"))
    check("rétractation : Dehors+ s'arrête", wait_js(A, "!isPlus()", 10000) and CALLS[-1].get("action") == "withdraw")

    print("2. Fondateur : la case de renonciation, place épuisée")
    A.evaluate("openPlus('menu')"); A.wait_for_selector("#plusDlg[open]")
    A.click("#plusOffers [data-k=founder]")
    check("case de renonciation affichée", A.is_visible("#plusWaiveRow") and A.inner_text("#plusGo") == "Devenir Fondateur pour 59 €")
    n0 = len(CALLS); A.click("#plusGo")
    check("sans la case : pas de paiement", "Coche la case" in A.inner_text("#plusErr") and len(CALLS) == n0, A.inner_text("#plusErr"))
    REPLY["checkout"] = {"error": "sold_out"}
    A.check("#plusWaive"); A.click("#plusGo")
    check("places épuisées : message clair", wait_js(A, "document.getElementById('plusErr').textContent.includes('300 places')", 8000) and CALLS[-1].get("offer") == "founder", CALLS[-1])
    check("bouton rétabli", A.inner_text("#plusGo") == "Devenir Fondateur pour 59 €" and not A.evaluate("document.getElementById('plusGo').disabled"))
    shot(A, "3_fondateur_case")
    REPLY["checkout"] = {"error": "config"}
    A.click("#plusOffers [data-k=pass]"); A.check("#plusWaive"); A.click("#plusGo")
    check("paiement pas encore configuré : message", wait_js(A, "document.getElementById('plusErr').textContent.includes('pas encore configuré')", 8000))
    close_all(A)
    A.goto(URL + "?plus=cancel")
    check("paiement annulé : rien de prélevé", wait_js(A, "document.getElementById('status').textContent.includes('Paiement annulé')", 15000))

    print("3. Joueuse sans droits d'administration : liste d'attente")
    cB = ctx(LYON); B = page_of(cB); onboard(B, "Zoé")
    admin("update public.accounts set auth_email='zoe@ex.fr' where id=%s", (pid("Zoé"),)); refresh(B)
    B.evaluate("openPlus('menu')"); B.wait_for_selector("#plusDlg[open]")
    n0 = len(CALLS)
    check("paiement fermé au public", not B.evaluate("payOn()") and B.inner_text("#plusGo") == "Me prévenir à l'ouverture", B.inner_text("#plusGo"))
    B.click("#plusGo"); B.wait_for_timeout(800)
    check("inscription sans appel au paiement", len(CALLS) == n0 and wait_db("select count(*) from public.plus_interest", None, lambda r: r[0][0] == 1)[0][0] == 1)
    close_all(B)
    admin("update public.accounts set plan='plus', plan_until=now()+interval '30 days', plan_source='stripe', stripe_customer_id='cus_Z', "
          "stripe_subscription_id='sub_Z', plan_started=now()-interval '20 days' where id=%s", (pid("Zoé"),))
    refresh(B); wait_js(B, "isPlus()", 10000); wait_js(B, "!toastBusy&&!toastQ.length", 30000); close_all(B)
    B.click("#tabbar [data-tab=profil]"); B.wait_for_selector(".plusmem")
    check("après 14 jours : plus de bouton de rétractation", "Me rétracter" not in B.inner_text(".plusmem") and "Résilier mon abonnement" in B.inner_text(".plusmem"), B.inner_text(".plusmem"))
    admin("update public.accounts set plan='free', plan_until=null, stripe_subscription_id=null, plan_started=null where id=%s", (pid("Zoé"),))
    admin("insert into public.season_passes(account_id, season) values (%s, %s)", (pid("Zoé"), B.evaluate("seasonInfo(Date.now()).key")))
    refresh(B); B.click("#tabbar [data-tab=recap]"); B.click("#tabbar [data-tab=profil]"); B.wait_for_selector(".pluscard")
    check("Pass Saison en cours affiché", "est actif" in B.inner_text(".pluscard"), B.inner_text(".pluscard"))
    check("Pass : parcours premium ouvert, pas le reste", B.evaluate("seasonPlusOK()&&!isPlus()"))

    print("4. Administrateur sans compte sécurisé : sécurisation puis paiement direct")
    cC = ctx(NICE, "light"); C = page_of(cC); onboard(C, "Gus")
    admin("insert into public.admins(id) values (%s)", (pid("Gus"),)); refresh(C); wait_js(C, "canEdit", 10000)
    C.evaluate("openPlus('menu')"); C.wait_for_selector("#plusDlg[open]")
    check("mention : relier son e-mail d'abord", "relier ton compte à ton e-mail" in C.inner_text("#plusFine"), C.inner_text("#plusFine"))
    shot(C, "4_paiement_clair")
    C.click("#plusOffers [data-k=monthly]")
    REPLY["checkout"] = lambda b: {"url": URL + "?plus=cancel"}
    C.click("#plusGo")
    check("sécurisation demandée", wait_js(C, "document.getElementById('authDlg').open") and C.inner_text("#authH") == "D'abord, sécurise ton compte")
    with C.expect_navigation(url=re.compile(r"plus=cancel"), timeout=20000): by_mail(C, "gus@ex.fr")
    check("paiement lancé juste après", CALLS[-1].get("action") == "checkout" and CALLS[-1].get("offer") == "monthly", CALLS[-1])
    check("de retour, compte bien sécurisé", wait_js(C, "acctEmail==='gus@ex.fr'", 15000))
    br.close()

print(f"\n{ok} vérifications OK, {len(bad)} échec(s), {len(errors)} erreur(s) JS")
for b in bad: print(" ✗", b)
for e in errors[:10]: print(" JS:", e)
