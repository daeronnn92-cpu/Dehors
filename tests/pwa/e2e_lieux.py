"""Test de bout en bout v17 : incontournables, fiche lieu, recherche, Ma liste, défis du téléphone."""
import base64, json, os, re, sys, threading, time, zlib, struct
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse, parse_qs, unquote
HERE = os.path.dirname(os.path.abspath(__file__)); SP = os.path.join(HERE, ".out"); os.makedirs(SP, exist_ok=True); REPO = os.path.dirname(os.path.dirname(HERE)); sys.path.insert(0, HERE)
import psycopg
DSN = "host=127.0.0.1 port=5432 dbname=dehors_test user=postgres password=test"
def admin(sql, p=None):
    with psycopg.connect(DSN, autocommit=True) as c:
        cur = c.cursor(); cur.execute(sql, p); return cur.fetchall() if cur.description else None
admin("truncate public.accounts cascade; truncate public.venues; delete from auth.users; truncate public.spots")
# Quelques incontournables de Marseille (et un doublon de lieu mythique, caché)
SPOTS = [
 ("Q1619084", "Palais Longchamp", "château d'eau", "monument de Marseille", 43.30452, 5.39417, "culture", 150, 1, 11, "Marseille", 3, "Palais Longchamp", None, "Palais%20Longchamp%20Marseille.jpg", False),
 ("Q83013", "Musée des Beaux-Arts de Marseille", "musée d'art", "musée à Marseille", 43.30470, 5.39470, "culture", 150, 1, 14, "Marseille", 2, "Musée des Beaux-Arts de Marseille", None, None, False),
 ("Q1858504", "Abbaye Saint-Victor de Marseille", "monastère", "abbaye à Marseille", 43.29050, 5.36550, "culture", 150, 1, 17, "Marseille", 1, "Abbaye Saint-Victor de Marseille", None, "Abbaye%20Saint-Victor.jpg", False),
 ("Q2426692", "Le Panier", "quartier", "quartier de Marseille", 43.29850, 5.36800, "culture", 250, 1, 7, "Marseille", 5, "Le Panier", None, None, False),
 ("Q1464953", "Îles du Frioul", "archipel", "archipel de Marseille", 43.27970, 5.30750, "nature", 1500, 2, 19, "Marseille", 4, "Îles du Frioul", None, None, False),
 ("Q3086101", "Musée Cantini", "musée d'art", "musée à Marseille", 43.28980, 5.37870, "culture", 150, 1, 12, "Marseille", 6, None, "Cantini Museum", None, False),
 ("Q975925", "Basilique Notre-Dame-de-la-Garde", "église", "basilique de Marseille", 43.28400, 5.37130, "culture", 150, 1, 30, "Marseille", None, "Basilique Notre-Dame-de-la-Garde", None, None, True),
]
for q, n, k, d, la, lo, cat, r, t, sl, city, rank, fr, en, img, hid in SPOTS:
    admin("insert into public.spots (qid,name,name_norm,kind,descr,lat,lng,cat,radius,tier,sl,city,rank,fr,en,img,hidden,site) "
          "values (%s,%s,private.norm(%s),%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
          (q, n, n, k, d, la, lo, cat, r, t, sl, city, rank, fr, en, img, hid, "bonnemere" if hid else None))
import shim2
from playwright.sync_api import sync_playwright

SITE = SP + "/site17t"; os.makedirs(SITE, exist_ok=True)
src = open(os.environ.get("SRC", os.path.join(REPO, "dehors-site", "index.html"))).read()
a = 'const SUPA_URL = "https://xyyffpfrzfeimddieoti.supabase.co";'; assert src.count(a) == 1
src = src.replace(a, 'const SUPA_URL = "http://127.0.0.1:8791";')
open(SITE + "/index.html", "w").write(src)
class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", 8791), shim2.H).serve_forever, daemon=True).start()
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", 8790), partial(Q, directory=SITE)).serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8790/index.html"
LONGCHAMP = {"latitude": 43.30455, "longitude": 5.39420}; PARIS = {"latitude": 48.8566, "longitude": 2.3522}
SHOTS = SP + "/shots17"; os.makedirs(SHOTS, exist_ok=True)
ok = 0; bad = []; errors = []; PUMP = []; WIKI_HITS = []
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
def shot(page, name, sel=None, full=False):
    if sel: page.evaluate("s=>{const e=document.querySelector(s);e&&e.scrollIntoView({block:'center'})}", sel)
    page.wait_for_timeout(500); page.screenshot(path=f"{SHOTS}/{name}.png", full_page=full)
def calm(p): p.evaluate("localStorage.setItem('dehors_secure',JSON.stringify({n:4,at:Date.now()-5*864e5,g:0,r:0}))")

# Une petite image PNG (dégradé) pour les fausses photos
def png(w=64, h=40):
    raw = b"".join(b"\x00" + b"".join(bytes([(80 + x * 2) % 256, (140 + y * 3) % 256, 200]) for x in range(w)) for y in range(h))
    def chunk(t, d): return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")
PNG = png()

def wiki_routes(page):
    def summary(route):
        t = unquote(urlparse(route.request.url).path.rsplit("/", 1)[1]).replace("_", " "); WIKI_HITS.append(("summary", t))
        if "Cantini" in t and "en.wikipedia" not in route.request.url: return route.fulfill(status=404, body="{}")
        lang = "en" if "en.wikipedia" in route.request.url else "fr"
        body = {"type": "standard", "title": t, "extract": (f"Le {t} est un monument emblématique de Marseille, construit au XIXe siècle pour célébrer l'arrivée des eaux de la Durance." if lang == "fr" else f"The {t} is an art museum in Marseille."),
                "content_urls": {"mobile": {"page": f"https://{lang}.m.wikipedia.org/wiki/" + t.replace(" ", "_")}}}
        route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
    def media(route):
        WIKI_HITS.append(("media", route.request.url))
        route.fulfill(status=200, content_type="application/json", body=json.dumps({"items": [
            {"type": "image", "title": "Fichier:Palais_Longchamp_2.jpg", "showInGallery": True},
            {"type": "image", "title": "Fichier:Logo_Marseille.svg", "showInGallery": False},
            {"type": "image", "title": "Fichier:Palais_Longchamp_nuit.jpg", "showInGallery": True}]}))
    def commons(route):
        qs = parse_qs(urlparse(route.request.url).query); titles = qs.get("titles", [""])[0].split("|"); WIKI_HITS.append(("commons", titles))
        pages = {}
        for i, t in enumerate(titles):
            pages[str(-i - 1) if "nuit" in t else str(100 + i)] = {"title": t} if "nuit" in t else {"title": t, "imageinfo": [{
                "thumburl": f"https://upload.wikimedia.org/thumb/{i}.png", "url": f"https://upload.wikimedia.org/{i}.png",
                "descriptionurl": "https://commons.wikimedia.org/wiki/" + t.replace(" ", "_"),
                "extmetadata": {"Artist": {"value": "<a href='https://x'>Jean Photo</a><img src=x onerror=window.__xss=1>"}, "LicenseShortName": {"value": "CC BY-SA 4.0"}}}]}
        route.fulfill(status=200, content_type="application/json", body=json.dumps({"query": {"pages": pages}}))
    page.route(re.compile(r"^https://(fr|en)\.wikipedia\.org/api/rest_v1/page/summary/.*"), summary)
    page.route(re.compile(r"^https://(fr|en)\.wikipedia\.org/api/rest_v1/page/media-list/.*"), media)
    page.route(re.compile(r"^https://commons\.wikimedia\.org/w/api\.php.*"), commons)
    page.route(re.compile(r"^https://(upload\.wikimedia\.org|commons\.wikimedia\.org/wiki/Special:FilePath)/.*"), lambda r: r.fulfill(status=200, content_type="image/png", body=PNG))
    page.route(re.compile(r"^https://www\.openstreetmap\.org/export/embed\.html.*"), lambda r: r.fulfill(status=200, content_type="text/html", body="<html><body style='margin:0;background:#d8e4d0;font:14px sans-serif'><p style='padding:70px 0;text-align:center'>carte</p></body></html>"))

# Position contrôlée par le test : altitude, vitesse (le navigateur de test ne sait pas les simuler)
GEO_INIT = """(()=>{const real=navigator.geolocation;window.__geo=null;window.__speeds=null;
 const wrap={getCurrentPosition(ok,err,o){if(window.__geo){setTimeout(()=>ok({coords:Object.assign({accuracy:10,altitude:null,altitudeAccuracy:null,heading:null,speed:null},window.__geo),timestamp:Date.now()}),20);return}return real.getCurrentPosition(ok,err,o)},
  watchPosition(ok,err,o){if(window.__speeds){let i=0;const id=setInterval(()=>{if(!window.__speeds)return;const v=window.__speeds[Math.min(i++,window.__speeds.length-1)];ok({coords:{latitude:45,longitude:5,accuracy:10,altitude:null,altitudeAccuracy:null,heading:null,speed:v},timestamp:Date.now()})},120);return id}return real.watchPosition(ok,err,o)},
  clearWatch(id){clearInterval(id);try{real.clearWatch(id)}catch(e){}}};
 Object.defineProperty(navigator,"geolocation",{value:wrap,configurable:true});})();"""

with sync_playwright() as pw:
    br = pw.chromium.launch()
    def ctx(geo, scheme="dark"):
        c = br.new_context(viewport={"width": 390, "height": 844}, geolocation=geo, permissions=["geolocation"], color_scheme=scheme, locale="fr-FR", timezone_id="Europe/Paris")
        c.route(re.compile(r"^https?://(?!127\.0\.0\.1).*"), lambda r: r.abort()); c.add_init_script(GEO_INIT); return c
    def page_of(c):
        p = c.new_page(); p.on("pageerror", lambda e: errors.append(str(e) + " @ " + (e.stack or "").split("\n")[1:3].__str__())); p.on("dialog", lambda d: d.accept()); PUMP.append(p); wiki_routes(p); return p
    def onboard(p, name):
        p.goto(URL); p.wait_for_selector("#welcome[open]"); calm(p)
        p.click("#obNext"); p.click("#obNext"); p.wait_for_selector("#pseudoInput:visible")
        p.fill("#pseudoInput", name); p.click("#obGo"); wait_js(p, "!document.getElementById('welcome').open")
        wait_js(p, "S.checkins.length>0", 30000); p.wait_for_timeout(400); wait_js(p, "!toastBusy&&!toastQ.length", 60000)
    def close_all(p): p.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
    def checkin(p, geo=None):
        if geo is not None: p.evaluate("g=>{window.__geo=g}", geo)
        n = p.evaluate("S.checkins.length"); p.evaluate("lastAuto=0;checkin(false)")
        wait_js(p, f"S.checkins.length>{n}&&!locating", 20000); p.wait_for_timeout(300)

    print("1. Sur place au Palais Longchamp : l'incontournable se débloque tout seul")
    cA = ctx(LONGCHAMP); A = page_of(cA); onboard(A, "Nora")
    check("Palais Longchamp débloqué", A.evaluate("!!S.unlocked['spot:Q1619084']"))
    check("Musée des Beaux-Arts débloqué (même endroit)", A.evaluate("!!S.unlocked['spot:Q83013']"))
    check("Abbaye Saint-Victor pas débloquée (à 2,5 km)", A.evaluate("!S.unlocked['spot:Q1858504']"))
    check("le doublon d'un lieu mythique n'est jamais proposé", A.evaluate("!Object.keys(spotMem).some(k=>spotMem[k].some(s=>s.qid==='Q975925'))"))
    check("Marseille débloquée aussi", A.evaluate("!!S.unlocked['ville:Marseille']"))
    pts = A.evaluate("catalog().find(a=>a.id==='spot:Q1619084').pts")
    check("10 points pour un incontournable connu", pts == 10, pts)
    check("ses infos sont gardées pour le catalogue", A.evaluate("Array.isArray(S.spots.Q1619084)&&S.spots.Q1619084[1]==='Palais Longchamp'"))
    check("le score compte l'incontournable", A.evaluate("totals(catalog()).pts>=10"))
    check("position envoyée arrondie (spots_near)", A.evaluate("Object.keys(spotMem).includes(nearKey(S.checkins[0].lat,S.checkins[0].lng))&&/^n:-?\\d+(\\.\\d{1,2})?,-?\\d+(\\.\\d{1,2})?$/.test(nearKey(S.checkins[0].lat,S.checkins[0].lng))"), A.evaluate("Object.keys(spotMem)"))

    print("2. Accueil : recherche en haut, autour de toi, Ma liste")
    A.click("#tabbar [data-tab=recap]"); A.wait_for_selector(".hsearch")
    check("barre de recherche en tête de l'accueil", A.evaluate("document.querySelector('#view .stack').firstElementChild.classList.contains('hsearch')"))
    near = A.evaluate("[...document.querySelectorAll('.near .nrow b')].map(b=>b.textContent)")
    check("des incontournables proches proposés", any(x in near for x in ["Le Panier", "Abbaye Saint-Victor de Marseille", "Musée Cantini"]), near)
    check("carte Ma liste sur l'accueil", A.is_visible(".lcard"))
    shot(A, "01_accueil")
    A.click(".hsearch"); A.wait_for_selector("#view .search")
    check("la recherche s'ouvre, prête à taper", A.evaluate("document.activeElement&&document.activeElement.classList.contains('search')"))
    check("puce Ma liste dans les suggestions", A.evaluate("[...document.querySelectorAll('.sugg .chip2')].some(b=>b.textContent.includes('Ma liste'))"))

    print("3. Recherche : un lieu par son nom, une ville, une envie")
    A.fill("#view .search", "longchamp"); A.wait_for_function("[...document.querySelectorAll('#view .row-a .t')].some(t=>t.textContent==='Palais Longchamp')", timeout=8000)
    check("« longchamp » trouve le Palais Longchamp", True)
    check("section Lieux", A.evaluate("[...document.querySelectorAll('#view .ugh b')].some(b=>b.textContent==='Lieux')"))
    shot(A, "02_recherche_lieu")
    A.fill("#view .search", "zzzqxw"); A.wait_for_function("document.querySelector('#view .empty')&&document.querySelector('#view .empty').textContent.includes('Aucun résultat')", timeout=8000)
    check("rien trouvé : message clair", True)
    A.fill("#view .search", "marseille"); A.wait_for_selector(".inc .pcard:not(.skel)")
    cards = A.evaluate("[...document.querySelectorAll('.inc .pcard b')].map(b=>b.textContent)")
    check("univers de Marseille : incontournables en photo", "Palais Longchamp" in cards and len(cards) == 6, cards)
    check("ordre : le plus connu d'abord", cards[0] == "Abbaye Saint-Victor de Marseille", cards)
    check("compteur découverts", A.inner_text(".inc .ugh > span:last-child") == "2 / 6", A.inner_text(".inc .ugh > span:last-child"))
    check("photo des cartes (vignette Commons)", A.evaluate("[...document.querySelectorAll('.inc .pcard img')].some(i=>i.src.includes('Special:FilePath/Palais%20Longchamp%20Marseille.jpg?width=360'))"))
    check("coche sur les lieux découverts", A.evaluate("document.querySelectorAll('.inc .pcard.on .pok').length===2"))
    check("spécialité locale dans l'univers (bouillabaisse)", A.evaluate("[...document.querySelectorAll('#view .row-a .t')].some(t=>t.textContent==='Bouillabaisse')"))
    shot(A, "03_univers_marseille", ".inc")
    A.fill("#view .search", "musée marseille"); A.wait_for_function("document.querySelector('#view .sh2')&&document.querySelector('#view .sh2').textContent.includes('à Marseille')", timeout=8000)
    res = A.evaluate("[...document.querySelectorAll('#view .row-a .t')].map(t=>t.textContent)")
    check("« musée marseille » : les musées de Marseille", "Musée Cantini" in res and "Musée des Beaux-Arts de Marseille" in res and "Le Panier" not in res, res)
    A.fill("#view .search", "plage a nice"); A.wait_for_function("document.querySelector('#view .sh2')&&document.querySelector('#view .sh2').textContent.includes('à Nice')", timeout=8000)
    check("« plage a nice » compris (ville + envie)", True)

    print("4. La fiche d'un lieu : photos, description, carte, Google Maps")
    A.fill("#view .search", "marseille"); A.wait_for_selector(".inc .pcard:not(.skel)")
    A.evaluate("[...document.querySelectorAll('.inc .pcard')].find(b=>b.querySelector('b').textContent==='Palais Longchamp').click()")
    A.wait_for_selector("#sheet[open] .pgal figure img"); A.wait_for_function("document.querySelector('#sheet .wdesc')&&document.querySelector('#sheet .wdesc').textContent.includes('monument')", timeout=8000)
    figs = A.evaluate("document.querySelectorAll('#sheet .pgal figure').length")
    check("photos du lieu (la photo de nuit sans image est écartée)", figs == 2, figs)
    cap = A.inner_text("#sheet .pgal figcaption")
    check("crédit photo : auteur et licence", "Jean Photo" in cap and "CC BY-SA 4.0" in cap, cap)
    check("le crédit n'exécute jamais de HTML", A.evaluate("!window.__xss"))
    check("description Wikipédia", "Durance" in A.inner_text("#sheet .wdesc"))
    check("lien vers Wikipédia", A.evaluate("document.querySelector('#sheet .wsrc').href.startsWith('https://fr.m.wikipedia.org/wiki/Palais')"))
    check("carte OpenStreetMap", A.evaluate("document.querySelector('#sheet .mapw iframe').src.includes('openstreetmap.org/export/embed.html')&&document.querySelector('#sheet .mapw iframe').src.includes('marker=43.30452%2C5.39417')"))
    gm = A.evaluate("[...document.querySelectorAll('#sheet .mapbtns a')].map(a=>a.href)")
    check("bouton itinéraire Google Maps", any(h.startswith("https://www.google.com/maps/dir/?api=1&destination=43.30452") for h in gm), gm)
    check("bouton Google Maps (nom + ville)", any("query=Palais%20Longchamp%2C%20Marseille" in h for h in gm), gm)
    check("distance affichée", "Tu y es" in A.inner_text("#sheet .pdist"))
    check("déjà débloqué : pas de bouton Ma liste", A.evaluate("![...document.querySelectorAll('#sheet .sact button')].some(b=>b.textContent.includes('ma liste'))"))
    shot(A, "04_fiche_longchamp")
    A.evaluate("document.getElementById('sheet').scrollTop=9999"); shot(A, "05_fiche_longchamp_bas")
    close_all(A)
    # Sans article français : résumé anglais
    A.evaluate("openSheet(spotAch(spotMem['c:Marseille'].find(s=>s.qid==='Q3086101')))")
    A.wait_for_function("document.querySelector('#sheet .wdesc')&&document.querySelector('#sheet .wdesc').textContent.includes('art museum')", timeout=8000)
    check("sans article en français : Wikipédia en anglais, signalé", "en anglais" in A.inner_text("#sheet .wsrc"))
    close_all(A)
    # La fiche d'une ville et d'un lieu mythique
    A.evaluate("openSheet(catalog().find(a=>a.id==='ville:Marseille'))"); A.wait_for_selector("#sheet[open] .mapw")
    check("fiche ville : carte et description", A.evaluate("document.querySelector('#sheet .mapw iframe').src.includes('bbox=')") and wait_js(A, "document.querySelector('#sheet .wdesc')&&document.querySelector('#sheet .wdesc').textContent.length>20", 8000))
    close_all(A)
    A.evaluate("openSheet(catalog().find(a=>a.id==='site:bonnemere'))"); A.wait_for_selector("#sheet[open] .mapw")
    check("fiche lieu mythique : carte et boutons", A.evaluate("document.querySelectorAll('#sheet .mapbtns a').length===2"))
    check("fiche lieu mythique : son article Wikipédia", wait_js(A, "document.querySelector('#sheet .wdesc')&&document.querySelector('#sheet .wdesc').textContent.includes('Notre-Dame-de-la-Garde')", 8000))
    check("fiche lieu mythique : Google Maps avec le vrai nom", A.evaluate("[...document.querySelectorAll('#sheet .mapbtns a')].some(a=>a.href.includes('query=Notre-Dame-de-la-Garde%2C%20Marseille'))"))
    close_all(A)

    print("5. Ma liste")
    A.evaluate("openSheet(spotAch(spotMem['c:Marseille'].find(s=>s.qid==='Q1464953')))"); A.wait_for_selector("#sheet[open] .sact")
    btn = A.locator("#sheet .sact button", has_text="Ajouter à ma liste")
    check("bouton « Ajouter à ma liste »", btn.count() == 1)
    btn.click(); A.wait_for_selector("#sheet .sact button.inlist")
    check("ajouté : « Dans ta liste »", A.evaluate("inList('spot:Q1464953')&&!!S.spots.Q1464953"))
    close_all(A)
    A.evaluate("go('liste')"); A.wait_for_selector(".chead")
    check("vue Ma liste", A.inner_text(".chead h2") == "Ma liste")
    check("Îles du Frioul à faire", A.evaluate("[...document.querySelectorAll('#view .sec .row-a .t')].some(t=>t.textContent==='Îles du Frioul')"))
    A.fill(".ladd input", "Voir les aurores boréales en Laponie"); A.click(".ladd button")
    A.wait_for_function("S.list.some(x=>x.t==='Voir les aurores boréales en Laponie')")
    check("idée écrite à la main ajoutée", True)
    A.fill(".ladd input", "voir les aurores boréales en laponie"); A.click(".ladd button"); A.wait_for_timeout(300)
    check("pas de doublon", A.evaluate("S.list.filter(x=>x.t&&x.t.toLowerCase().includes('aurores')).length===1"))
    A.locator("#view .packs .pack", has_text="Les merveilles du monde").click(); A.wait_for_timeout(500)
    n = A.evaluate("S.list.length")
    check("pack « merveilles » ajouté d'un coup", n >= 16, n)
    check("haut fait « Rêveur » (10 idées)", wait_js(A, "!!S.unlocked['liste:n10']", 8000))
    A.wait_for_timeout(300); wait_js(A, "!toastBusy&&!toastQ.length", 30000)
    A.locator("#view .row-a", has_text="Voir les aurores boréales").click(); A.wait_for_selector("#sheet[open] .big")
    A.click("#sheet .big"); A.wait_for_function("S.list.find(x=>x.t&&x.t.startsWith('Voir les aurores')).done>0")
    check("idée cochée : faite", A.evaluate("document.querySelector('#view .chead .pd').textContent.startsWith('1 sur')"), A.inner_text("#view .chead .pd"))
    A.click("#view .linkbtn"); A.fill(".ladd input >> nth=0", "100 choses à faire avant mes 30 ans"); A.click(".ladd button >> nth=0")
    A.wait_for_function("S.listName==='100 choses à faire avant mes 30 ans'")
    check("liste renommée", A.inner_text(".chead h2") == "100 choses à faire avant mes 30 ans")
    shot(A, "06_ma_liste")
    A.evaluate("window.__shared=null;navigator.share=d=>{window.__shared=d;return Promise.resolve()}")
    A.locator("#view .ghost", has_text="Partager ma liste").click(); A.wait_for_function("!!window.__shared")
    sh = A.evaluate("window.__shared.text")
    check("partager la liste : texte prêt pour une story", sh.startswith("100 choses à faire avant mes 30 ans · 1/") and "✅ Voir les aurores boréales en Laponie" in sh and "⬜ Îles du Frioul" in sh, sh[:160])
    A.evaluate("go('recap')"); A.wait_for_selector(".lcard")
    check("accueil : progression de la liste", "1 sur" in A.inner_text(".lcard"), A.inner_text(".lcard"))
    r = wait_db("select p.state from public.progress p join public.players pl on pl.id=p.id where pl.pseudo='Nora'", None,
                lambda r: r and r[0][0] and isinstance(r[0][0].get('list'), list) and len(r[0][0]['list']) >= 17 and 'Q1464953' in (r[0][0].get('spots') or {}), 30)
    check("liste et lieux enregistrés en ligne", bool(r) and len(r[0][0]['list']) >= 17, r and len(r[0][0].get('list', [])))
    check("positions en ligne arrondies (2 décimales)", bool(r) and all(abs(c['lat'] * 100 - round(c['lat'] * 100)) < 1e-6 for c in r[0][0]['checkins']))

    print("6. Défis détectés par le téléphone")
    checkin(A, {"latitude": 45.9237, "longitude": 6.8694, "accuracy": 15, "altitude": 2120, "altitudeAccuracy": 12})
    check("altitude 2 120 m : Haut perché + Au-dessus des nuages", A.evaluate("!!S.unlocked['tel:alt1000']&&!!S.unlocked['tel:alt2000']&&!S.unlocked['tel:alt3000']"))
    check("altitude gardée dans la position", A.evaluate("S.checkins[S.checkins.length-1].alt===2120"))
    checkin(A, {"latitude": 45.9237, "longitude": 6.8694, "accuracy": 15, "altitude": 3400, "altitudeAccuracy": 200})
    check("mesure d'altitude imprécise : ignorée", A.evaluate("!S.unlocked['tel:alt3000']"))
    checkin(A, {"latitude": 43.5, "longitude": 5.4, "accuracy": 15, "altitude": 40, "altitudeAccuracy": 10})
    check("grand écart (montagne puis plaine le même jour)", wait_js(A, "!!S.unlocked['tel:grandecart']", 5000))
    checkin(A, {"latitude": 49.31, "longitude": 0.0004, "accuracy": 10})
    check("méridien de Greenwich", A.evaluate("!!S.unlocked['tel:greenwich']"))
    checkin(A, {"latitude": -20.88, "longitude": 55.45, "accuracy": 10})
    check("hémisphère sud + tropiques", A.evaluate("!!S.unlocked['tel:sud']&&!!S.unlocked['tel:tropiques']&&!S.unlocked['tel:equateur']"))
    checkin(A, {"latitude": 48.8566, "longitude": 2.3522, "accuracy": 10})
    check("deux pays, un jour : pas encore (Paris + Réunion = France)", A.evaluate("!S.unlocked['tel:deuxpays']"))
    checkin(A, {"latitude": 50.8503, "longitude": 4.3517, "accuracy": 10})
    check("deux pays, un jour (France + Belgique)", wait_js(A, "!!S.unlocked['tel:deuxpays']", 5000))
    h = A.evaluate("new Date().getHours()")
    check("heure du jour retenue", A.evaluate(f"(S.hrs&(1<<{h}))>0"))
    wait_js(A, "!toastBusy&&!toastQ.length", 60000)
    # Zone blanche : sans réseau
    cA.set_offline(True); checkin(A, {"latitude": 43.2965, "longitude": 5.3698, "accuracy": 10}); cA.set_offline(False)
    check("zone blanche (position validée sans réseau)", A.evaluate("!!S.unlocked['tel:zoneblanche']"))
    wait_js(A, "!toastBusy&&!toastQ.length", 60000)
    # Le compteur de vitesse
    A.evaluate("window.__speeds=[10,40,75,80]"); A.evaluate("openSheet(catalog().find(a=>a.id==='tel:v250'))")
    A.wait_for_selector("#sheet[open] .big"); check("bouton « Lancer le compteur »", "compteur" in A.inner_text("#sheet .big"))
    A.click("#sheet .big"); check("Grande vitesse au compteur (288 km/h)", wait_js(A, "!!S.unlocked['tel:v250']", 10000))
    check("pas de vitesse de croisière", A.evaluate("!S.unlocked['tel:v600']"))
    A.evaluate("window.__speeds=null"); wait_js(A, "!toastBusy&&!toastQ.length", 60000)
    A.click("#tabbar [data-tab=cats]"); A.evaluate("go('defis')"); A.wait_for_selector(".chead")
    subs = A.evaluate("[...document.querySelectorAll('.sec .sh b')].map(b=>b.textContent)")
    check("section « Détectés par ton téléphone »", "Détectés par ton téléphone" in subs, subs)
    shot(A, "07_defis_telephone", ".sec:has(.row-a)")

    print("7. Lever du soleil et pleine lune (heure simulée)")
    cB = ctx(LONGCHAMP); B = page_of(cB)
    B.clock.set_fixed_time("2026-12-01T06:57:00Z")
    onboard(B, "Sol")
    check("Premier rayon au lever du soleil", B.evaluate("!!S.unlocked['tel:lever']"))
    check("pas de coucher le matin", B.evaluate("!S.unlocked['tel:coucher']"))
    B.clock.set_fixed_time("2026-12-24T01:30:00Z"); checkin(B, {"latitude": 43.2965, "longitude": 5.3698, "accuracy": 10})
    check("Nuit de pleine lune (24 décembre 2026)", B.evaluate("!!S.unlocked['tel:lune']"))
    B.clock.set_fixed_time("2026-12-21T12:00:00Z"); checkin(B, {"latitude": 43.2965, "longitude": 5.3698, "accuracy": 10})
    check("solstice d'hiver (hémisphère nord)", B.evaluate("!!S.unlocked['tel:solstice_hiver']&&!S.unlocked['tel:solstice_ete']"))

    print("8. Thème clair")
    cC = ctx(LONGCHAMP, "light"); C = page_of(cC); onboard(C, "Clara")
    C.evaluate("openSearch('marseille')"); C.wait_for_selector(".inc .pcard:not(.skel)")
    shot(C, "08_univers_clair", ".inc")
    C.evaluate("openSheet(spotAch(spotMem['c:Marseille'].find(s=>s.qid==='Q1858504')))"); C.wait_for_selector("#sheet[open] .pgal figure img")
    shot(C, "09_fiche_clair")
    close_all(C); C.evaluate("go('liste')"); C.wait_for_selector(".packs"); shot(C, "10_liste_vide_clair", full=True)

    br.close()

print()
print(f"{ok} vérifications OK, {len(bad)} échec(s), {len(errors)} erreur(s) JS")
for b in bad: print("  -", b)
for e in errors[:10]: print("  JS:", e)
