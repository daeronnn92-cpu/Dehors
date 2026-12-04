"""Test de bout en bout de Dehors+ (Supabase imité localement, paiement pas encore branché)."""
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

SITE = SP + "/site15t"; os.makedirs(SITE, exist_ok=True)
src = open(os.environ.get("SRC", os.path.join(REPO, "dehors-site", "index.html"))).read()
a = 'const SUPA_URL = "https://xyyffpfrzfeimddieoti.supabase.co";'; assert src.count(a) == 1
src = src.replace(a, 'const SUPA_URL = "http://127.0.0.1:8791";')
open(SITE + "/index.html", "w").write(src)
class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", 8791), shim2.H).serve_forever, daemon=True).start()
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", 8790), partial(Q, directory=SITE)).serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8790/index.html"
PARIS = {"latitude": 48.8566, "longitude": 2.3522}; LYON = {"latitude": 45.764, "longitude": 4.8357}
MARSEILLE = {"latitude": 43.2965, "longitude": 5.3698}; ROUEN = {"latitude": 49.4432, "longitude": 1.0999}
SHOTS = SP + "/shots15"; os.makedirs(SHOTS, exist_ok=True)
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
def shot(page, name, sel=None):
    if sel: page.evaluate("s=>{const e=document.querySelector(s);e&&e.scrollIntoView({block:'center'})}", sel)
    page.wait_for_timeout(450); page.screenshot(path=f"{SHOTS}/{name}.png")
def is_open(p, d): return p.evaluate(f"document.getElementById('{d}').open")
def calm(p):   # pas de demande de sécurisation pendant ces tests (déjà faite il y a 5 jours)
    p.evaluate("localStorage.setItem('dehors_secure',JSON.stringify({n:4,at:Date.now()-5*864e5,g:0,r:0}))")

with sync_playwright() as pw:
    br = pw.chromium.launch()
    def ctx(geo, scheme="dark"):
        c = br.new_context(viewport={"width": 390, "height": 844}, geolocation=geo, permissions=["geolocation"], color_scheme=scheme, locale="fr-FR")
        c.route(re.compile(r"^https?://(?!127\.0\.0\.1).*"), lambda r: r.abort()); return c
    def page_of(c):
        p = c.new_page(); p.on("pageerror", lambda e: errors.append(str(e))); p.on("dialog", lambda d: d.accept()); PUMP.append(p); return p
    def onboard(p, name, quiet=True):
        p.goto(URL); p.wait_for_selector("#welcome[open]")
        if quiet: calm(p)
        p.click("#obNext"); p.click("#obNext"); p.wait_for_selector("#pseudoInput:visible")
        p.fill("#pseudoInput", name); p.click("#obGo"); wait_js(p, "!document.getElementById('welcome').open")
        wait_js(p, "S.checkins.length>0", 30000); p.wait_for_timeout(400); wait_js(p, "!toastBusy&&!toastQ.length", 60000)
    def unlock_n(p, prefix, n):
        p.evaluate("([pre,n])=>{const L=catalog();L.filter(a=>a.id.startsWith(pre)&&!S.unlocked[a.id]&&!a.plus).slice(0,n).forEach(a=>unlock(a.id,L));commit()}", [prefix, n])
    def by_mail(p, email, code="123456"):
        p.click("#authMail"); p.fill("#authEmail", email); p.click("#authSend")
        wait_js(p, "!document.getElementById('authCodeForm').hidden"); p.fill("#authCode", code); p.click("#authVerify")
    def close_all(p): p.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
    cur = None

    print("1. Joueur gratuit : le parcours Dehors+ est visible, verrouillé")
    cA = ctx(PARIS); A = page_of(cA); onboard(A, "Léa")
    cur = A.evaluate("seasonInfo(Date.now()).key")
    A.click("#tabbar [data-tab=cats]"); A.click(".tiles .scard"); A.wait_for_selector(".chead")
    secs = A.evaluate("[...document.querySelectorAll('.sec .sh b')].map(b=>b.textContent)")
    check("section « Parcours Dehors+ »", "Parcours Dehors+" in secs, secs)
    check("badge + dans l'en-tête de section", A.evaluate("!![...document.querySelectorAll('.sec .sh b')].find(b=>b.textContent==='Parcours Dehors+').querySelector('.plusb')"))
    n_plus = A.evaluate("catalog().filter(a=>a.plus&&a.season===seasonInfo(Date.now()).key).length")
    check("8 défis Dehors+ cette saison", n_plus == 8, n_plus)
    hd = A.inner_text(".chead .pd"); n_free = A.evaluate("catalog().filter(a=>a.cat==='saison'&&!a.legacy&&!a.plus).length")
    check("le compte de la saison ignore le parcours Dehors+", hd.endswith(f"sur {n_free}"), (hd, n_free))
    check("bandeau du parcours premium", "Le parcours premium" in A.inner_text(".sec .plusban"), A.inner_text("#view")[:400])
    A.click(".sec:has(.plusban) .more") if A.query_selector(".sec:has(.plusban) .more") else None
    A.click(".row-a:has-text('Brame du cerf')") if A.query_selector(".row-a:has-text('Brame du cerf')") else A.evaluate("openSheet(catalog().find(a=>a.id.endsWith(':p_brame')||a.id.endsWith(':p_ciel')||a.id.endsWith(':p_aube')||a.id.endsWith(':p_sauvage')))")
    A.wait_for_selector("#sheet[open]")
    check("fiche : puce Dehors+", A.is_visible("#sheet .chip.plus"))
    check("fiche : défi verrouillé", "fait partie de Dehors+" in A.inner_text("#sheet .how.plus"), A.inner_text("#sheetBody"))
    check("fiche : pas de bouton « c'est fait »", A.query_selector("#sheet .honor") is None)
    shot(A, "1_fiche_verrouillee")
    A.click("#sheet .sact .big:has-text('Découvrir Dehors+')")
    check("page Dehors+ ouverte", wait_js(A, "document.getElementById('plusDlg').open"))
    check("phrase du défi verrouillé", A.inner_text("#plusH") == "Ce défi fait partie de Dehors+." and "ouvre très bientôt" in A.inner_text("#plusP"), (A.inner_text("#plusH"), A.inner_text("#plusP")))
    offers = A.evaluate("[...document.querySelectorAll('#plusOffers .offer')].map(b=>[b.dataset.k,b.getAttribute('aria-checked')])")
    check("4 formules, annuel par défaut", [o[0] for o in offers] == ["annual", "monthly", "founder", "pass"] and offers[0][1] == "true", offers)
    check("annuel : −37 %", "−37 %" in A.inner_text("#plusOffers [data-k=annual]"))
    check("compteur Fondateur réel", wait_js(A, "document.querySelector('#plusOffers [data-k=founder] small').textContent.includes('300 places en tout')"), A.inner_text("#plusOffers [data-k=founder]"))
    check("pass de la saison en cours", A.evaluate("seasonInfo(Date.now()).label") in A.inner_text("#plusOffers [data-k=pass]"))
    check("sans compte sécurisé : prévenu après avoir relié son adresse", A.inner_text("#plusGo") == "Me prévenir à l'ouverture" and "relier ton compte" in A.inner_text("#plusFine"), (A.inner_text("#plusGo"), A.inner_text("#plusFine")))
    check("aucun paiement annoncé", "Aucun paiement aujourd'hui" in A.inner_text("#plusFine"))
    shot(A, "2_page_dehors_plus_sombre")
    A.focus("#plusOffers [data-k=annual]"); A.keyboard.press("ArrowDown")
    check("clavier : flèche vers le mensuel", A.evaluate("plusOffer") == "monthly" and A.evaluate("document.activeElement.dataset.k") == "monthly")
    A.click("#plusLater"); check("« Plus tard » ferme", wait_js(A, "!document.getElementById('plusDlg').open"))
    check("« Plus tard » retenu 3 jours", wait_js(A, "plusUI().later>Date.now()-60000", 5000), A.evaluate("plusUI()"))
    check("vue comptée (anonyme)", wait_db("select coalesce(sum(n),0) from public.funnel where step='plus_view:locked'", None, lambda r: r[0][0] >= 1)[0][0] >= 1)

    print("2. S'inscrire à l'ouverture : sécuriser son compte, puis la liste d'attente")
    A.click("#tabbar [data-tab=profil]"); A.wait_for_selector(".pluscard")
    check("carte Dehors+ du profil", "Démarque-toi au classement" in A.inner_text(".pluscard"))
    check("aperçu du cadre de rang", A.query_selector(".pluscard .av.fr") is not None)
    shot(A, "3_profil_carte_plus", ".pluscard")
    A.click(".pluscard"); A.wait_for_selector("#plusDlg[open]")
    check("phrase du profil", A.inner_text("#plusH") == "Démarque-toi au classement")
    A.click("#plusOffers [data-k=founder]"); l0 = A.evaluate("plusUI().later||0"); A.click("#plusGo")
    check("fenêtre de sécurisation Dehors+", wait_js(A, "document.getElementById('authDlg').open") and A.inner_text("#authH") == "D'abord, sécurise ton compte", A.inner_text("#authH"))
    check("la page Dehors+ s'efface sans compter comme « Plus tard »", not is_open(A, "plusDlg") and A.evaluate("plusUI().later||0") == l0)
    by_mail(A, "lea@exemple.fr")
    check("compte sécurisé", wait_js(A, "!document.getElementById('authDlg').open&&acctEmail==='lea@exemple.fr'"))
    r = wait_db("select i.offer from public.plus_interest i join public.players p on p.id=i.account_id where p.pseudo='Léa'", None, lambda r: bool(r))
    check("inscrite sur la liste (Fondateur)", r == [("founder",)], r)
    check("message de confirmation", wait_js(A, "document.getElementById('status').textContent.includes('on te prévient')"), A.inner_text("#status"))
    A.wait_for_timeout(500); wait_js(A, "!toastBusy&&!toastQ.length", 30000)
    A.evaluate("openPlus('menu')"); A.wait_for_selector("#plusDlg[open]")
    A.click("#plusOffers [data-k=founder]")
    check("déjà inscrite : bouton grisé", A.evaluate("document.getElementById('plusGo').disabled") and "on te prévient" in A.inner_text("#plusGo"), A.inner_text("#plusGo"))
    check("rappel de l'inscription", "Tu es sur la liste" in A.inner_text("#plusFine") and "lea@exemple.fr" in A.inner_text("#plusFine"))
    A.click("#plusOffers [data-k=annual]"); check("changer de formule", A.inner_text("#plusGo") == "Changer ma formule")
    A.click("#plusGo")
    check("écran « C'est noté ! »", wait_js(A, "document.getElementById('plusH').textContent==='C\\'est noté !'") and "lea@exemple.fr" in A.inner_text("#plusP"))
    check("formule changée en base", wait_db("select i.offer from public.plus_interest i join public.players p on p.id=i.account_id where p.pseudo='Léa'", None, lambda r: r == [("annual",)]) == [("annual",)])
    shot(A, "4_c_est_note")
    A.click("#plusLater"); A.wait_for_timeout(200)
    check("« Fermer » après inscription : pas de délai de 3 jours", not A.evaluate("plusUI().later>Date.now()-5000"))

    print("3. Récompense premium gagnée sans Dehors+")
    cB = ctx(LYON); B = page_of(cB); onboard(B, "Zoé")
    unlock_n(B, "ville:", 3); wait_js(B, "!toastBusy&&!toastQ.length", 60000); B.wait_for_timeout(1200)
    close_all(B)
    B.evaluate("setPlusUI({rk:4})")   # ici, seul compte la récompense gagnée (pas un nouveau rang)
    B.evaluate("""()=>{const si=seasonInfo(Date.now());const d=new Date(si.start);let n=0;
      for(let t=si.start;t<Math.min(si.end,Date.now())&&n<10;t+=864e5){const k=dayKey(t);if(!S.days.includes(k)){S.days.push(k);n++}}
      if(n<10)for(let i=0;n<10&&i<40;i++){const k=dayKey(Date.now()-i*864e5);if(!S.days.includes(k)&&Date.now()-i*864e5>=si.start){S.days.push(k);n++}}commit()}""")
    pid = f"saison:{cur}:p_jours"
    check("défi Dehors+ « gagné », pas débloqué", B.evaluate(f"!!S.earned['{pid}']&&!S.unlocked['{pid}']"), B.evaluate("[S.earned,S.days.length]"))
    check("notification « Récompense Dehors+ gagnée »", wait_js(B, "document.getElementById('tL1').textContent==='Récompense Dehors+ gagnée'", 30000))
    check("points inchangés tant qu'il n'est pas récupéré", B.evaluate(f"!S.unlocked['{pid}']"))
    check("proposition après la fête : récompense gagnée", wait_js(B, "document.getElementById('plusDlg').open", 60000))
    check("phrase « déjà gagné »", B.inner_text("#plusH") == "Tu as déjà gagné 1 récompense premium cette saison.", B.inner_text("#plusH"))
    check("la récompense est montrée, grisée", B.query_selector("#plusArt .md.earned") is not None)
    shot(B, "5_recompense_gagnee")
    B.click("#plusLater"); wait_js(B, "!document.getElementById('plusDlg').open")
    B.evaluate("maybeAskPlus()"); B.wait_for_timeout(300)
    check("une proposition par jour au plus", not is_open(B, "plusDlg"))
    B.evaluate("setPlusUI({last:Date.now()-2*864e5,es:null})"); B.evaluate("maybeAskPlus()"); B.wait_for_timeout(300)
    check("rien pendant 3 jours après « Plus tard »", not is_open(B, "plusDlg"))
    B.evaluate("setPlusUI({later:Date.now()-4*864e5})"); B.evaluate("maybeAskPlus()")
    check("de nouveau possible ensuite", wait_js(B, "document.getElementById('plusDlg').open", 5000))
    close_all(B)
    B.evaluate("setPlusUI({later:Date.now()-4*864e5,last:0,es:null});localStorage.setItem('dehors_secure',JSON.stringify({n:1,at:Date.now(),g:0,r:0}))")
    B.evaluate("maybeAskPlus()"); B.wait_for_timeout(300)
    check("jamais le jour de la demande de sécurisation", not is_open(B, "plusDlg"))
    calm(B); B.evaluate("setPlusUI({last:Date.now()})")
    B.click("#tabbar [data-tab=recap]"); B.wait_for_selector(".scard")
    check("carte de saison : récompense en attente", "1 récompense Dehors+ t'attend" in B.inner_text(".scard"), B.inner_text(".scard"))
    B.click("#tabbar [data-tab=cats]"); B.click(".tiles .scard"); B.wait_for_selector(".chead")
    check("bandeau « déjà gagné »", "Tu as déjà gagné 1 récompense premium" in B.inner_text(".sec .plusban"))
    check("ligne « Gagné · à récupérer »", "Gagné · à récupérer avec Dehors+" in B.inner_text("#view"))
    shot(B, "6_parcours_premium_gratuit", ".sec .plusban")
    B.evaluate(f"openSheet(catalog().find(a=>a.id==='{pid}'))"); B.wait_for_selector("#sheet[open]")
    check("fiche : « Gagné le … »", "Gagné le" in B.inner_text("#sheet .how.plus"))
    close_all(B)

    print("4. Dehors+ offert : les récompenses gagnées sont récupérées")
    earned_at = B.evaluate(f"S.earned['{pid}'].at")
    admin("update public.accounts set plan='plus', plan_until=now()+interval '30 days', plan_source='gift' where id=(select id from public.players where pseudo='Zoé')")
    B.evaluate("acctAt=0;refreshAccount()")
    check("bienvenue dans Dehors+", wait_js(B, "document.getElementById('tL1').textContent==='Bienvenue dans Dehors+'", 20000))
    check("récompense récupérée, à sa date", wait_js(B, f"!!S.unlocked['{pid}']&&S.unlocked['{pid}'].at==={earned_at}&&!S.earned['{pid}']", 20000))
    check("badge + dans l'en-tête", B.evaluate("!document.getElementById('hPlus').hidden"))
    check("cadre de rang dans l'en-tête", B.evaluate("document.getElementById('hAv').classList.contains('fr')"))
    check("badge public en base", wait_db("select plus from public.players where pseudo='Zoé'", None, lambda r: r and r[0][0])[0][0])
    wait_js(B, "!toastBusy&&!toastQ.length", 60000)
    B.evaluate("openSheet(catalog().find(a=>a.plus&&a.honor&&!a.legacy))"); B.wait_for_selector("#sheet[open]")
    check("membre : défi premium faisable (maintenir)", B.query_selector("#sheet .honor") is not None)
    close_all(B)
    B.click("#tabbar [data-tab=cats]"); B.click(".tile:has-text('Secrets')"); B.wait_for_selector(".chead")
    check("membre : indices des secrets", "Indice :" in B.inner_text("#view"), B.inner_text("#view")[:300])
    check("membre : pas de bandeau Dehors+", B.query_selector(".plusban") is None)
    B.evaluate("openSheet(catalog().find(a=>a.id==='minuit'))"); B.wait_for_selector("#sheet[open]")
    check("fiche secrète : l'indice", "Indice : Quand les deux aiguilles" in B.inner_text("#sheetBody"))
    shot(B, "7_indice_secret")
    close_all(B)
    B.click("#tabbar [data-tab=profil]"); B.wait_for_selector(".plusmem")
    check("profil : carte membre", "Offert jusqu'au" in B.inner_text(".plusmem"))
    check("profil : badge à côté du nom", B.query_selector(".pcard .pname .plusb") is not None)
    B.click(".ghost.wide:has-text('Personnaliser mon profil')")
    check("vitrine de 6", B.evaluate("document.querySelectorAll('.edit select[aria-label^=Vitrine]').length") == 6)
    check("avatars exclusifs ouverts", B.query_selector(".avgrid button.lk") is None and B.evaluate("[...document.querySelectorAll('.avgrid button')].some(b=>b.textContent==='🦚')"))
    check("titre « Membre Dehors+ »", "Membre Dehors+" in B.inner_text(".edit select[aria-label=Titre]"))
    B.click(".avgrid button:has-text('🦚')"); B.click(".swatches button[title='Émeraude']")
    B.select_option(".edit select[aria-label=Titre]", "plus:membre")
    r = wait_db("select avatar, color, title from public.players where pseudo='Zoé'", None, lambda r: r and r[0][1] == "#34D399")
    check("profil exclusif en ligne", r == [("🦚", "#34D399", "Membre Dehors+")], r)
    shot(B, "8_profil_membre")
    B.click("#tabbar [data-tab=communaute]"); B.evaluate("boardAt=0;loadBoard(true)"); B.wait_for_selector(".board .row")
    zrow = "[...document.querySelectorAll('.board .row')].find(r=>r.textContent.includes('Zoé'))"
    check("classement : badge + de Zoé", wait_js(B, zrow + "&&!!" + zrow + ".querySelector('.plusb')"))
    check("classement : cadre de rang", B.evaluate(zrow + ".querySelector('.av').classList.contains('fr')"))
    check("classement : pas de badge pour Léa", B.evaluate("![...document.querySelectorAll('.board .row')].find(r=>r.textContent.includes('Léa')).querySelector('.plusb')"))
    shot(B, "9_classement_badge")
    A.click("#tabbar [data-tab=communaute]"); A.wait_for_selector(".board .row")
    A.evaluate("boardAt=0;loadBoard(true)"); A.wait_for_timeout(800)
    A.evaluate(zrow + ".click()"); A.wait_for_selector("#pdlg[open]")
    check("profil public : badge et couleur exclusive", A.query_selector("#pdlg .pname .plusb") is not None and "52, 211, 153" in A.evaluate("getComputedStyle(document.querySelector('#pdlg .pban')).backgroundColor"))
    close_all(A)
    admin("update public.accounts set plan='free', plan_until=null, plan_source=null where id=(select id from public.players where pseudo='Zoé')")
    B.evaluate("acctAt=0;refreshAccount()"); wait_js(B, "!isPlus()", 10000)
    check("fin de Dehors+ : couleur et avatar d'origine", wait_db("select avatar, color, title from public.players where pseudo='Zoé'", None, lambda r: r and r[0][1] != "#34D399")[0] == ("🧭", "#C8B8F6", ""))
    check("fin de Dehors+ : la récompense récupérée reste", B.evaluate(f"!!S.unlocked['{pid}']"))

    print("5. Administration : offrir Dehors+, suivre la liste d'attente")
    admin("insert into public.admins(id) select id from public.players where pseudo='Léa'")
    A.evaluate("acctAt=0;refreshAccount()"); wait_js(A, "canEdit", 10000)
    A.click("#tabbar [data-tab=recap]"); A.click("#tabbar [data-tab=communaute]")
    check("tableau de bord Dehors+", wait_js(A, "[...document.querySelectorAll('.pro h2')].some(h=>h.textContent==='Dehors+')&&!!document.querySelector('.pstat')", 15000))
    check("liste d'attente comptée", "Liste d'attente : 1 (annuel 1" in A.inner_text(".pstat"), A.inner_text(".pstat") if A.query_selector(".pstat") else "")
    shot(A, "10_admin_dehors_plus", ".pstat")
    gift = ".pro:has(.pstat) form"
    A.fill(gift + " input", "léa"); A.select_option(gift + " select", "365"); A.click(gift + " button[type=submit]")
    check("cadeau d'un an à soi-même", wait_js(A, "isPlus()", 15000) and wait_js(A, "document.getElementById('status').textContent.includes('a Dehors+ jusqu')"), A.inner_text("#status"))
    A.fill(gift + " input", "Personne"); A.click(gift + " button[type=submit]")
    check("pseudo inconnu signalé", wait_js(A, "document.getElementById('tL2').textContent.includes('Aucun joueur')"))

    print("6. Fondateurs, suppression bloquée par un abonnement")
    cC = ctx(MARSEILLE); C = page_of(cC); onboard(C, "Gus")
    admin("select public.pay_apply((select id from public.players where pseudo='Zoé'), 'founder')")
    C.evaluate("plusStatus=null;openPlus('menu')"); C.wait_for_selector("#plusDlg[open]")
    check("places Fondateur à jour", wait_js(C, "document.querySelector('#plusOffers [data-k=founder] small').textContent.includes('plus que 299 places sur 300')"), C.inner_text("#plusOffers [data-k=founder]"))
    close_all(C)
    admin("update public.accounts set stripe_subscription_id='sub_test' where id=(select id from public.players where pseudo='Gus')")
    C.click("#tabbar [data-tab=profil]"); C.click(".foot button:has-text('Supprimer mon compte')")
    check("suppression refusée pendant un abonnement", wait_js(C, "document.getElementById('tL2').textContent.includes('Résilie d')"), C.inner_text("#tL2"))
    check("compte toujours là", admin("select count(*) from public.players where pseudo='Gus'")[0][0] == 1)

    print("7. Nouveau rang : le cadre de rang (thème clair)")
    cD = ctx(ROUEN, "light"); D = page_of(cD); onboard(D, "Ana")
    D.evaluate("maybeAskPlus()")
    check("rang de départ retenu", D.evaluate("plusUI().rk") == 0, D.evaluate("plusUI()"))
    D.evaluate("""()=>{const L=catalog();let p=totals(L).pts;for(const a of L.filter(a=>!S.unlocked[a.id]&&!a.plus&&!a.hidden&&!a.test&&!a.legacy&&a.pts>=50&&a.pts<=100)){if(p>=260)break;unlock(a.id,L);p+=a.pts}commit()}""")
    check("nouveau rang fêté", wait_js(D, "document.getElementById('tL1').textContent==='Nouveau rang !'", 60000))
    check("proposition du cadre de rang", wait_js(D, "document.getElementById('plusDlg').open", 90000))
    check("phrase du rang", D.inner_text("#plusH") == "Randonneur ! Ton cadre de rang t'attend dans Dehors+.", D.inner_text("#plusH"))
    check("aperçu du cadre Randonneur verrouillé", D.query_selector("#plusArt .av.fr.r1") is not None and D.query_selector("#plusArt .lockchip") is not None)
    shot(D, "11_cadre_de_rang_clair")
    D.set_viewport_size({"width": 320, "height": 640}); shot(D, "12_page_plus_320")
    close_all(D)

    print("8. Compteurs anonymes du parcours")
    f = dict(admin("select step, sum(n)::int from public.funnel group by step"))
    for st in ["open", "onboarded", "unlock5", "secure_view", "secured", "plus_view:locked", "plus_view:profile", "plus_view:earned", "plus_view:rank", "plus_interest:annual"]:
        check("compté : " + st, f.get(st, 0) >= 1, f)
    check("ouvertures comptées une fois par jour et par appareil", f.get("open", 0) <= 4, f)
    br.close()

print(f"\n{ok} vérifications OK, {len(bad)} échec(s), {len(errors)} erreur(s) JS")
for b in bad: print(" ✗", b)
for e in errors[:10]: print(" JS:", e)
