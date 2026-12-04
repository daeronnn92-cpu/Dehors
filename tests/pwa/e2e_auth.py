"""Test de bout en bout de la connexion Google / e-mail (Supabase Auth imité localement)."""
import json, os, re, sys, threading, time
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
HERE = os.path.dirname(os.path.abspath(__file__)); SP = os.path.join(HERE, ".out"); os.makedirs(SP, exist_ok=True); REPO = os.path.dirname(os.path.dirname(HERE)); sys.path.insert(0, HERE)
import psycopg
DSN = "host=127.0.0.1 port=5432 dbname=dehors_test user=postgres password=test"
def admin(sql, p=None):
    with psycopg.connect(DSN, autocommit=True) as c:
        cur = c.cursor(); cur.execute(sql, p); return cur.fetchall() if cur.description else None
admin("truncate public.accounts cascade; truncate public.venues; delete from auth.users")
import shim2
from playwright.sync_api import sync_playwright

SITE = SP + "/site14"; os.makedirs(SITE, exist_ok=True)
src = open(os.environ.get("SRC", os.path.join(REPO, "dehors-site", "index.html"))).read()
for a, b in [('const SUPA_URL = "https://xyyffpfrzfeimddieoti.supabase.co";', 'const SUPA_URL = "http://127.0.0.1:8791";'),
             ('const AUTH_EMAIL = false;', 'const AUTH_EMAIL = true;'), ('const AUTH_GOOGLE = false;', 'const AUTH_GOOGLE = true;')]:
    if a in src: src = src.replace(a, b)
assert 'const SUPA_URL = "http://127.0.0.1:8791";' in src and 'const AUTH_EMAIL = true;' in src and 'const AUTH_GOOGLE = true;' in src
open(SITE + "/index.html", "w").write(src)
class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", 8791), shim2.H).serve_forever, daemon=True).start()
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", 8790), partial(Q, directory=SITE)).serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8790/index.html"
PARIS = {"latitude": 48.8566, "longitude": 2.3522}; LYON = {"latitude": 45.764, "longitude": 4.8357}
MARSEILLE = {"latitude": 43.2965, "longitude": 5.3698}; ROUEN = {"latitude": 49.4432, "longitude": 1.0999}
SHOTS = SP + "/shots14"; os.makedirs(SHOTS, exist_ok=True)
ok = 0; bad = []; errors = []; PUMP = []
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
def leastate():
    r = admin("select g.state from public.progress g join public.players p on p.id=g.id where p.pseudo='Léa'"); return r[0][0] if r else {}
def keys_of(pseudo): return admin("select count(*) from public.account_keys k join public.players p on p.id=k.account_id where p.pseudo=%s", (pseudo,))[0][0]
def shot(page, name, sel=None):
    if sel: page.evaluate("s=>{const e=document.querySelector(s);e&&e.scrollIntoView({block:'center'})}", sel)
    page.wait_for_timeout(400); page.screenshot(path=f"{SHOTS}/{name}.png")

with sync_playwright() as pw:
    br = pw.chromium.launch()
    def ctx(geo, scheme="dark"):
        c = br.new_context(viewport={"width": 390, "height": 844}, geolocation=geo, permissions=["geolocation"], color_scheme=scheme, locale="fr-FR")
        c.route(re.compile(r"^https?://(?!127\.0\.0\.1).*"), lambda r: r.abort()); return c
    def page_of(c):
        p = c.new_page(); p.on("pageerror", lambda e: errors.append(str(e))); p.on("dialog", lambda d: d.accept()); PUMP.append(p); return p
    def pseudo_step(p):
        p.goto(URL); p.wait_for_selector("#welcome[open]"); p.click("#obNext"); p.click("#obNext"); p.wait_for_selector("#pseudoInput:visible")
    def onboard(p, name):
        pseudo_step(p); p.fill("#pseudoInput", name); p.click("#obGo"); wait_js(p, "!document.getElementById('welcome').open")
    def more(p, n=2):   # une nouvelle sortie : n villes de plus, après la fête du premier passage
        wait_js(p, "S.checkins.length>0", 30000); p.wait_for_timeout(500)
        wait_js(p, "!toastBusy&&!toastQ.length", 60000)
        p.evaluate("n=>{const L=catalog();L.filter(a=>a.id.startsWith('ville:')&&!S.unlocked[a.id]).slice(0,n).forEach(a=>unlock(a.id,L));commit()}", n)
    def by_mail(p, email, code="123456"):
        p.click("#authMail"); p.fill("#authEmail", email); p.click("#authSend")
        wait_js(p, "!document.getElementById('authCodeForm').hidden"); p.fill("#authCode", code); p.click("#authVerify")

    print("1. La demande arrive au bon moment, avec la phrase choc")
    cA = ctx(PARIS); A = page_of(cA); onboard(A, "Léa")
    wait_js(A, "!toastBusy&&!toastQ.length", 60000); A.wait_for_timeout(1500)
    check("pas de demande avant le 5e haut fait", not A.evaluate("document.getElementById('authDlg').open") and A.evaluate("totals(catalog()).got") < 5, A.evaluate("totals(catalog()).got"))
    more(A)
    check("pas de demande pendant la fête des hauts faits", wait_js(A, "toastBusy", 15000) and not A.evaluate("document.getElementById('authDlg').open"))
    check("demande juste après la fête", wait_js(A, "document.getElementById('authDlg').open", 90000))
    h = A.inner_text("#authH"); check("phrase choc avec ses points", re.fullmatch(r"\d[\d   ]* points qui ne tiennent qu'à ce téléphone\.", h) is not None, h)
    check("Google et e-mail proposés", A.is_visible("#authGoogle") and A.is_visible("#authMail"))
    shot(A, "1_demande_sombre")
    A.click("#authLater"); check("« Plus tard » ferme", wait_js(A, "!document.getElementById('authDlg').open"))
    A.evaluate("maybeAskSecure()"); A.wait_for_timeout(300); check("pas de relance immédiate", not A.evaluate("document.getElementById('authDlg').open"))

    print("2. Sécuriser par e-mail depuis le profil")
    A.click("#tabbar [data-tab=profil]"); A.wait_for_selector(".unsecured")
    check("rappel visible dans le profil", "ne tiennent qu'à ce téléphone" in A.inner_text(".unsecured"))
    shot(A, "2_profil_non_securise", ".unsecured")
    A.click(".unsecured .big"); A.wait_for_selector("#authDlg[open]")
    A.click("#authMail"); A.fill("#authEmail", "pas-un-email"); A.click("#authSend")
    check("adresse invalide signalée", "pas valide" in A.inner_text("#authMailErr"))
    A.fill("#authEmail", "Lea@Exemple.fr"); A.click("#authSend")
    check("étape du code", wait_js(A, "!document.getElementById('authCodeForm').hidden") and "lea@exemple.fr" in A.inner_text("#authP"))
    A.fill("#authCode", "000000"); A.click("#authVerify")
    check("mauvais code signalé", wait_js(A, "document.getElementById('authCodeErr').textContent.includes('incorrect')"))
    shot(A, "3_code")
    A.fill("#authCode", "123456"); A.click("#authVerify")
    check("fenêtre fermée", wait_js(A, "!document.getElementById('authDlg').open"))
    r = wait_db("select a.auth_email, a.auth_provider from public.accounts a join public.players p on p.id=a.id where p.pseudo='Léa'", None, lambda r: r and r[0][0])
    check("compte relié en base", r == [("lea@exemple.fr", "email")], r)
    check("haut fait Coffre-fort", wait_js(A, "!!S.unlocked.coffre"))
    check("profil : progression sécurisée", wait_js(A, "document.querySelector('.secured')&&document.querySelector('.secured').textContent.includes('lea@exemple.fr')") and A.query_selector(".unsecured") is None)
    check("Coffre-fort en ligne", wait_db("select g.state->'unlocked' ? 'coffre' from public.progress g join public.players p on p.id=g.id where p.pseudo='Léa'", None, lambda r: r and r[0][0])[0][0])

    print("3. Retrouver son compte sur un autre téléphone (e-mail)")
    cB = ctx(LYON); B = page_of(cB); pseudo_step(B); B.click("#obRestore")
    check("fenêtre « Retrouver mon compte »", wait_js(B, "document.getElementById('authDlg').open&&document.getElementById('authH').textContent==='Retrouver mon compte'"))
    check("le code de récupération reste proposé", B.is_visible("#authAlt"))
    shot(B, "4_retrouver")
    by_mail(B, "lea@exemple.fr")
    check("connectée sur le 2e appareil", wait_js(B, "!document.getElementById('welcome').open&&S.pseudo==='Léa'"))
    check("progression revenue", B.evaluate("!!S.unlocked['ville:Paris']&&!!S.unlocked.coffre"))
    check("2 appareils pour Léa", keys_of("Léa") == 2, keys_of("Léa"))
    check("clés différentes par appareil", B.evaluate("acctKey") != A.evaluate("acctKey"))

    print("4. Sécuriser avec Google")
    shim2.STATE["google_email"] = "zoe@gmail.com"
    cC = ctx(MARSEILLE); C = page_of(cC); onboard(C, "Zoé"); more(C)
    check("demande après la fête (Zoé)", wait_js(C, "document.getElementById('authDlg').open", 90000))
    C.click("#authGoogle")
    r = wait_db("select a.auth_email, a.auth_provider from public.accounts a join public.players p on p.id=a.id where p.pseudo='Zoé'", None, lambda r: r and r[0][0])
    check("retour de Google : compte relié", r == [("zoe@gmail.com", "google")], r)
    check("adresse de la page nettoyée", wait_js(C, "location.search===''"))
    check("Coffre-fort (Google)", wait_js(C, "!!S.unlocked.coffre"))

    print("5. Adresse déjà reliée à un autre compte : fusion")
    cD = ctx(ROUEN); D = page_of(cD); onboard(D, "Bis"); more(D)
    check("demande (Bis)", wait_js(D, "document.getElementById('authDlg').open", 90000))
    by_mail(D, "lea@exemple.fr")
    check("proposition de rejoindre Léa", wait_js(D, "!document.getElementById('authMerge').hidden&&document.getElementById('authH').textContent.includes('Léa')"))
    shot(D, "5_fusion")
    D.click("#authMergeGo")
    check("ce téléphone devient Léa", wait_js(D, "S.pseudo==='Léa'&&!document.getElementById('authDlg').open"))
    check("le pseudo Bis est libéré", wait_db("select count(*) from public.players where pseudo='Bis'", None, lambda r: r[0][0] == 0)[0][0] == 0)
    check("les hauts faits de Bis rejoignent Léa", "ville:Rouen" in (wait_db("select g.state from public.progress g join public.players p on p.id=g.id where p.pseudo='Léa'", None, lambda r: r and "ville:Rouen" in r[0][0].get("unlocked", {}))[0][0].get("unlocked", {})))

    print("6. Google annulé, Google sans compte, Google sur un nouvel appareil")
    shim2.STATE["google_mode"] = "cancel"
    cE = ctx(PARIS); E = page_of(cE); pseudo_step(E); E.click("#obRestore"); E.click("#authGoogle")
    check("annulation expliquée", wait_js(E, "document.getElementById('authDlg').open&&document.getElementById('authP').textContent.includes('annulée')"))
    shim2.STATE["google_mode"] = "ok"; shim2.STATE["google_email"] = "nouveau@gmail.com"
    E.click("#authGoogle")
    check("aucun compte relié : message clair", wait_js(E, "document.getElementById('authDlg').open&&document.getElementById('authP').textContent.includes('Aucun compte Dehors')"))
    shim2.STATE["google_email"] = "zoe@gmail.com"
    cG = ctx(PARIS); G = page_of(cG); pseudo_step(G); G.click("#obRestore"); G.click("#authGoogle")
    check("connexion Google sur un nouvel appareil", wait_js(G, "S.pseudo==='Zoé'&&!document.getElementById('welcome').open"))

    print("7. Se déconnecter d'un appareil")
    n0 = keys_of("Léa")
    B.click("#tabbar [data-tab=profil]"); B.wait_for_selector(".acct > .linkbtn"); B.click(".acct > .linkbtn")
    check("retour à l'accueil", wait_js(B, "document.getElementById('welcome').open"))
    check("la clé de cet appareil est retirée", keys_of("Léa") == n0 - 1, (n0, keys_of("Léa")))
    A.evaluate("unlock('ville:Lyon',catalog());commit()")
    check("les autres appareils continuent", "ville:Lyon" in wait_db("select g.state from public.progress g join public.players p on p.id=g.id where p.pseudo='Léa'", None, lambda r: r and "ville:Lyon" in r[0][0].get("unlocked", {}))[0][0]["unlocked"])
    check("sessions de connexion refermées", shim2.STATE["logouts"] >= 6, shim2.STATE["logouts"])

    print("8. Relance au nouveau rang (thème clair)")
    cI = ctx(PARIS, "light"); I = page_of(cI); onboard(I, "Gus"); more(I)
    check("demande (Gus)", wait_js(I, "document.getElementById('authDlg').open", 90000))
    shot(I, "6_demande_clair")
    I.click("#authLater"); wait_js(I, "!document.getElementById('authDlg').open")
    I.evaluate("""()=>{const L=catalog();let need=260-totals(L).pts;for(const a of L){if(need<=0)break;if(!S.unlocked[a.id]&&!a.test&&a.pts&&!a.gps){S.unlocked[a.id]={at:Date.now()};need-=a.pts}}
      saveLocal();S.rankSeen=rankInfo(totals(catalog()).pts).i;const st=JSON.parse(localStorage.getItem('dehors_secure'));st.at=Date.now()-4*864e5;localStorage.setItem('dehors_secure',JSON.stringify(st));maybeAskSecure()}""")
    check("relance au nouveau rang", wait_js(I, "document.getElementById('authDlg').open&&document.getElementById('authH').textContent.startsWith('Tu viens de passer Randonneur')"), I.inner_text("#authH"))
    I.click("#authLater"); I.click("#tabbar [data-tab=profil]"); I.wait_for_selector(".unsecured"); shot(I, "7_profil_clair", ".unsecured")
    A.click("#tabbar [data-tab=profil]"); A.wait_for_selector(".secured"); shot(A, "8_profil_securise", ".secured")
    br.close()

print(f"\n{ok} vérifications OK, {len(bad)} échec(s), {len(errors)} erreur(s) JS")
for b in bad: print(" ✗", b)
for e in errors[:10]: print(" JS:", e)
