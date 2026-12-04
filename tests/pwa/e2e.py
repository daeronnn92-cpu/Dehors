"""Test de bout en bout : la vraie app, une base Postgres locale, une imitation de l'API Supabase."""
import json, os, re, sys, threading, time
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
HERE = os.path.dirname(os.path.abspath(__file__)); SP = os.path.join(HERE, ".out"); os.makedirs(SP, exist_ok=True); REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import psycopg
DSN = "host=127.0.0.1 port=5432 dbname=dehors_test user=postgres password=test"
def admin(sql, params=None):
    with psycopg.connect(DSN, autocommit=True) as c:
        cur = c.cursor(); cur.execute(sql, params); return cur.fetchall() if cur.description else None
admin("truncate public.accounts cascade; truncate public.venues; delete from auth.users")
import shim
from playwright.sync_api import sync_playwright

SITE = SP + "/site13"; os.makedirs(SITE, exist_ok=True)
src = open(os.environ.get("SRC", os.path.join(REPO, "dehors-site", "index.html"))).read()
src = src.replace('const SUPA_URL = "https://xyyffpfrzfeimddieoti.supabase.co";', 'const SUPA_URL = "http://127.0.0.1:8791";')
assert 'const SUPA_URL = "http://127.0.0.1:8791";' in src
open(SITE + "/index.html", "w").write(src)
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", 8791), shim.H).serve_forever, daemon=True).start()
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", 8790), partial(Quiet, directory=SITE)).serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8790/index.html"
PARIS = {"latitude": 48.8566, "longitude": 2.3522}; LYON = {"latitude": 45.764, "longitude": 4.8357}
MARSEILLE = {"latitude": 43.2965, "longitude": 5.3698}; ROUEN = {"latitude": 49.4432, "longitude": 1.0999}

ok = 0; bad = []; errors = []
def check(name, cond, info=""):
    global ok
    if cond: ok += 1; print("  ✓", name, flush=True)
    else: bad.append(f"{name} :: {info}"); print("  ✗", name, "::", info, flush=True)
PUMP = []   # une page ouverte, pour laisser le navigateur vivre pendant qu'on attend la base
def wait_db(sql, params, pred, timeout=20):
    t = time.time(); r = None
    while time.time() - t < timeout:
        r = admin(sql, params)
        if pred(r): return r
        PUMP[-1].wait_for_timeout(250) if PUMP else time.sleep(0.25)
    return r
def wait_js(page, expr, timeout=20000):
    try: page.wait_for_function(expr, timeout=timeout); return True
    except Exception: return False
def state(page): return page.evaluate("JSON.parse(localStorage.getItem('dehors_v1')||'{}')")
def acct(page): return page.evaluate("JSON.parse(localStorage.getItem('dehors_acct')||'null')")
def server_state(pseudo):
    r = admin("select g.state, g.rev from public.progress g join public.players p on p.id=g.id where p.pseudo=%s", (pseudo,))
    return r[0] if r else (None, None)
def pseudo_step(page):
    page.goto(URL); page.wait_for_selector("#welcome[open]")
    page.click("#obNext"); page.click("#obNext"); page.wait_for_selector("#pseudoInput:visible")

with sync_playwright() as pw:
    br = pw.chromium.launch()
    def ctx(geo, scheme="dark"):
        c = br.new_context(viewport={"width": 390, "height": 844}, geolocation=geo, permissions=["geolocation"], color_scheme=scheme, locale="fr-FR")
        c.route(re.compile(r"^https?://(?!127\.0\.0\.1).*"), lambda r: r.abort())   # pas d'Internet pendant le test
        return c
    def page_of(c):
        p = c.new_page(); p.on("pageerror", lambda e: errors.append(str(e))); p.on("dialog", lambda d: d.accept()); PUMP.append(p); return p

    print("1. Inscription et pseudo réservé")
    cA = ctx(PARIS); A = page_of(cA); pseudo_step(A)
    A.fill("#pseudoInput", "a"); A.click("#obGo"); check("pseudo trop court refusé", "entre 2 et 20" in A.inner_text("#obErr"), A.inner_text("#obErr"))
    A.fill("#pseudoInput", "Léo🔥"); A.click("#obGo"); check("emoji refusé", "pas d'emoji" in A.inner_text("#obErr"), A.inner_text("#obErr"))
    A.fill("#pseudoInput", "  Léa  "); A.click("#obGo")
    check("fenêtre fermée après réservation", wait_js(A, "!document.getElementById('welcome').open"))
    r = wait_db("select points, got, last_unlock from public.players where pseudo='Léa'", None, lambda r: r and r[0][0] > 0)
    check("Léa au classement avec des points (check-in auto à Paris)", r and r[0][0] > 0 and r[0][2] and r[0][2].get("t"), r)
    a = acct(A); check("compte enregistré sur le téléphone", a and a["ok"] and len(a["k"]) == 16, a)
    st, rev = server_state("Léa")
    check("progression en ligne (Paris)", st and "ville:Paris" in st.get("unlocked", {}), st and list(st.get("unlocked", {}))[:5])
    lat = st["checkins"][-1]["lat"] if st and st.get("checkins") else None
    check("positions arrondies à ~1 km en ligne", lat is not None and round(lat, 2) == lat and round(st["home"]["lat"], 2) == st["home"]["lat"], (lat, st and st.get("home")))
    check("position précise gardée sur le téléphone", state(A)["home"]["lat"] == 48.8566, state(A).get("home"))

    print("2. Deuxième joueur, classement")
    cB = ctx(LYON); B = page_of(cB); pseudo_step(B)
    B.fill("#pseudoInput", "léa"); B.click("#obGo")
    check("pseudo déjà pris (majuscules ignorées)", wait_js(B, "document.getElementById('obErr').textContent.includes('déjà pris')"), B.inner_text("#obErr"))
    B.fill("#pseudoInput", "Zoé"); B.click("#obGo"); wait_js(B, "!document.getElementById('welcome').open")
    wait_db("select count(*) from public.players where points>0", None, lambda r: r[0][0] == 2)
    B.click("#tabbar [data-tab=communaute]")
    check("classement affiché", wait_js(B, "document.querySelectorAll('.board .row').length===2"), B.inner_text("#view")[:300])
    txt = B.inner_text("#view"); check("Zoé repérée comme « toi »", "Zoé (toi)" in txt and "Léa" in txt, txt[:300])
    B.click(".board .row:has-text('Léa')"); check("profil de Léa consultable", wait_js(B, "document.getElementById('pdlg').open&&document.getElementById('pdlgBody').textContent.includes('Léa')"))
    B.keyboard.press("Escape")

    print("3. Code de récupération sur un autre appareil")
    A.click("#tabbar [data-tab=profil]"); A.wait_for_selector(".keybox")
    check("code masqué par défaut", "••••" in A.inner_text(".keybox code"))
    A.click(".keybox button:has-text('Afficher')"); code = A.inner_text(".keybox code")
    check("code affiché XXXX-XXXX-XXXX-XXXX", re.fullmatch(r"[0-9A-Z]{4}(-[0-9A-Z]{4}){3}", code or "") is not None, code)
    check("pied de page en ligne", "sauvegardée en ligne" in A.inner_text(".foot"), A.inner_text(".foot"))
    cC = ctx(MARSEILLE); C = page_of(cC); pseudo_step(C)
    check("lien « J'ai déjà un compte » visible", C.is_visible("#obRestore"))
    C.click("#obRestore")
    if C.is_visible("#authDlg"): C.click("#authAlt")   # avec la connexion par e-mail, le code passe par « J'ai un code de récupération »
    C.fill("#restoreInput", "ABCD"); C.click("#restoreGo")
    check("code incomplet signalé", "16 caractères" in C.inner_text("#restoreErr"))
    C.fill("#restoreInput", "ZZZZ-ZZZZ-ZZZZ-ZZZZ"); C.click("#restoreGo")
    check("code inconnu signalé", wait_js(C, "document.getElementById('restoreErr').textContent.includes('aucun compte')"))
    C.fill("#restoreInput", " " + code.lower().replace("-", " ") + " "); C.click("#restoreGo")
    check("compte retrouvé", wait_js(C, "!document.getElementById('welcome').open&&!document.getElementById('restoreDlg').open"))
    sc = state(C); check("pseudo et progression revenus", sc.get("pseudo") == "Léa" and "ville:Paris" in sc.get("unlocked", {}), (sc.get("pseudo"), list(sc.get("unlocked", {}))[:4]))
    st = wait_db("select g.state from public.progress g join public.players p on p.id=g.id where p.pseudo='Léa'", None,
                 lambda r: r and "ville:Marseille" in r[0][0].get("unlocked", {}))
    check("Marseille ajoutée depuis le 2e appareil", st and "ville:Marseille" in st[0][0]["unlocked"])

    print("4. Deux appareils en même temps : rien ne se perd")
    A.evaluate("unlock('ville:Lyon',catalog());commit()")   # A, resté sur une vieille version, débloque Lyon
    st = wait_db("select g.state from public.progress g join public.players p on p.id=g.id where p.pseudo='Léa'", None,
                 lambda r: r and "ville:Lyon" in r[0][0].get("unlocked", {}))
    u = st[0][0]["unlocked"] if st else {}
    check("fusion : Paris + Marseille + Lyon en ligne", all(k in u for k in ["ville:Paris", "ville:Marseille", "ville:Lyon"]), list(u)[:8])
    check("le 1er appareil a récupéré Marseille", wait_js(A, "JSON.parse(localStorage.getItem('dehors_v1')).unlocked['ville:Marseille']"))
    pts = admin("select points from public.players where pseudo='Léa'")[0][0]
    check("points du classement à jour après fusion", wait_db("select points from public.players where pseudo='Léa'", None, lambda r: r[0][0] >= pts)[0][0] >= pts)

    print("5. Ancien joueur (avant la base) dont le pseudo est pris")
    cD = ctx(ROUEN)
    cD.add_init_script("""if(!sessionStorage.getItem('seed')){sessionStorage.setItem('seed','1');
      localStorage.setItem('dehors_v1',JSON.stringify({pseudo:'Zoé',unlocked:{'ville:Rouen':{at:Date.now()-86400000}},checkins:[],home:null,days:['2026-11-18'],profile:{avatar:'🦊',color:'#80CB9E',title:'',bio:'Ancienne',showcase:[],_t:1}}))}""")
    D = page_of(cD); D.goto(URL)
    check("demande d'un nouveau pseudo", wait_js(D, "document.getElementById('welcome').open&&document.getElementById('obH').textContent.includes('nouveau pseudo')"), D.inner_text("#welcome"))
    check("message explicite", "déjà pris" in D.inner_text("#obP"), D.inner_text("#obP"))
    D.keyboard.press("Escape"); check("impossible de fermer sans choisir", D.evaluate("document.getElementById('welcome').open"))
    D.fill("#pseudoInput", "Zoé R"); D.click("#obGo"); wait_js(D, "!document.getElementById('welcome').open")
    st = wait_db("select g.state from public.progress g join public.players p on p.id=g.id where p.pseudo='Zoé R'", None, lambda r: r and "ville:Rouen" in r[0][0].get("unlocked", {}))
    check("progression d'avant conservée et en ligne", st and "ville:Rouen" in st[0][0]["unlocked"])
    check("profil d'avant conservé", wait_db("select bio, avatar from public.players where pseudo='Zoé R'", None, lambda r: r and r[0][0] == "Ancienne") == [("Ancienne", "🦊")])

    print("6. Lieux partenaires")
    uidA = admin("select id from public.players where pseudo='Léa'")[0][0]
    admin("insert into public.admins(id) values (%s)", (uidA,))
    A.reload(); A.wait_for_load_state(); A.click("#tabbar [data-tab=communaute]")
    check("espace établissements visible pour l'admin", wait_js(A, "document.body.textContent.includes('Espace établissements')"))
    check("espace caché aux autres", "Espace établissements" not in B.inner_text("#view"))
    A.fill(".pro input[placeholder='Nom du lieu']", "Chez Paul"); A.fill(".pro input[placeholder='Ville']", "Rouen")
    A.select_option(".pro select", "food"); A.click(".pro button[type=submit]")
    check("lieu créé avec un code secret", wait_js(A, "/Code : [0-9A-Z]{4}-[0-9A-Z]{4}/.test(document.querySelector('.pro').textContent)"), A.inner_text(".pro")[-200:])
    vcode = re.search(r"Code : ([0-9A-Z]{4}-[0-9A-Z]{4})", A.inner_text(".pro")).group(1)
    pub = B.evaluate("fetch('http://127.0.0.1:8791/rest/v1/venues?select=secret',{headers:{apikey:'x'}}).then(r=>r.status)")
    check("le code secret n'est pas lisible publiquement", pub == 401, pub)
    B.evaluate("openCode()"); B.fill("#codeInput", vcode.lower()); B.click("#codeForm button[type=submit]")
    check("haut fait du lieu débloqué par le code", wait_js(B, "Object.keys(JSON.parse(localStorage.getItem('dehors_v1')).unlocked).some(k=>k.startsWith('lieu:food-chez-paul'))"))
    B.goto(URL + "#tag-" + vcode.replace("-", "")); B.wait_for_load_state()
    check("QR code (lien) reconnu", wait_js(B, "document.getElementById('status').textContent.includes('déjà découvert Chez Paul')"), B.inner_text("#status"))
    B.evaluate("openCode()"); B.fill("#codeInput", "AAAA-AAAA"); B.click("#codeForm button[type=submit]")
    check("mauvais code refusé", wait_js(B, "document.body.textContent.includes('aucun lieu partenaire')"))

    print("7. Hors connexion à l'inscription")
    cG = ctx(PARIS); G = page_of(cG)
    cG.route("http://127.0.0.1:8791/**", lambda r: r.abort())
    pseudo_step(G); G.fill("#pseudoInput", "Nomade"); G.click("#obGo")
    check("hors ligne : on peut quand même commencer", wait_js(G, "!document.getElementById('welcome').open"))
    check("compte en attente", (acct(G) or {}).get("ok") is False, acct(G))
    G.click("#tabbar [data-tab=communaute]")
    check("classement : message d'erreur et bouton Réessayer", wait_js(G, "document.body.textContent.includes(\"n'a pas pu être chargé\")"))
    cG.unroute("http://127.0.0.1:8791/**"); G.evaluate("regTry=0"); G.click("#fab")
    check("pseudo réservé dès le retour du réseau", wait_db("select count(*) from public.players where pseudo='Nomade'", None, lambda r: r[0][0] == 1)[0][0] == 1)
    G.click("button:has-text('Réessayer')") if G.is_visible("button:has-text('Réessayer')") else None
    check("classement chargé après le retour du réseau", wait_js(G, "document.querySelectorAll('.board .row').length>=3"))

    print("8. Hors du top 30 : sa place reste visible")
    admin("""insert into public.accounts(id) select gen_random_uuid() from generate_series(1,40) g;
             insert into public.players(id,pseudo,points) select id, 'Pro'||row_number() over (), 5000 from public.accounts where id not in (select id from public.players);""")
    G.evaluate("boardAt=0"); G.click("#tabbar [data-tab=recap]"); G.click("#tabbar [data-tab=communaute]")
    check("ligne « toi » sous le top 30", wait_js(G, "document.querySelector('.board.mine')&&document.querySelector('.board.mine').textContent.includes('Nomade (toi)')"), G.inner_text("#view")[-300:])
    check("position et total affichés", "chasseurs" in (G.inner_text(".board.mine") if G.query_selector(".board.mine") else ""), G.inner_text(".board.mine") if G.query_selector(".board.mine") else "")

    print("9. Suppression du compte")
    B.click("#tabbar [data-tab=profil]"); B.click(".foot button:has-text('Supprimer mon compte')")
    check("compte supprimé en ligne", wait_db("select count(*) from public.players where pseudo='Zoé'", None, lambda r: r[0][0] == 0)[0][0] == 0)
    check("retour à l'accueil", wait_js(B, "document.getElementById('welcome').open"))
    check("plus de clé sur le téléphone", acct(B) is None, acct(B))

    shots = SP + "/shots13"; os.makedirs(shots, exist_ok=True)
    def shot(page, sel, name):
        page.wait_for_timeout(3500)
        page.evaluate("s=>document.querySelector(s).scrollIntoView({block:'center'})", sel); page.wait_for_timeout(500)
        page.screenshot(path=f"{shots}/{name}.png")
    for pg in (A, G):
        print("  fenêtres ouvertes :", pg.evaluate("[...document.querySelectorAll('dialog[open]')].map(d=>d.id).join(',')||'aucune'"))
        pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
    A.click("#tabbar [data-tab=profil]"); A.wait_for_selector(".keybox"); shot(A, ".acct", "profil_dark")
    shot(G, ".board.mine", "classement_moi_dark")
    cL = ctx(PARIS, "light"); L = page_of(cL); pseudo_step(L); L.fill("#pseudoInput", "Lou"); L.click("#obGo"); wait_js(L, "!document.getElementById('welcome').open")
    L.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
    L.click("#tabbar [data-tab=profil]"); L.wait_for_selector(".keybox"); L.click(".keybox button:has-text('Afficher')"); shot(L, ".acct", "profil_light")
    L.set_viewport_size({"width": 320, "height": 640}); shot(L, ".acct", "profil_light_320")
    A.click("#tabbar [data-tab=communaute]"); A.wait_for_selector(".pro .venue") if A.query_selector(".pro .venue") else None
    A.fill(".pro input[placeholder='Nom du lieu']", "Le Fournil"); A.fill(".pro input[placeholder='Ville']", "Rouen"); A.click(".pro button[type=submit]")
    wait_js(A, "document.querySelectorAll('.pro .venue').length>=1"); shot(A, ".pro form", "admin_dark")
    br.close()

print(f"\n{ok} vérifications OK, {len(bad)} échec(s), {len(errors)} erreur(s) JS")
for b in bad: print(" ✗", b)
for e in errors[:10]: print(" JS:", e)
