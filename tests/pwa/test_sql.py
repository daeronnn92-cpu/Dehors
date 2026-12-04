import json, psycopg
DSN="host=127.0.0.1 port=5432 dbname=dehors_test user=postgres password=test"
ok=0; bad=[]
def check(name, cond, info=""):
    global ok
    if cond: ok+=1
    else: bad.append(f"{name} :: {info}")
def anon(sql, params=None):
    """Exécute comme l'app (rôle anon), renvoie (résultat, erreur)."""
    with psycopg.connect(DSN, autocommit=False) as c:
        cur=c.cursor()
        cur.execute("set local role anon")
        try:
            cur.execute(sql, params); r=cur.fetchall() if cur.description else None; c.commit(); return r, None
        except Exception as e:
            c.rollback(); return None, type(e).__name__+": "+str(e).splitlines()[0]
def rpc(fn, **kw):
    args=", ".join(f"{k} => %({k})s" for k in kw)
    params={k:(json.dumps(v) if isinstance(v,(dict,list)) else v) for k,v in kw.items()}
    r,e=anon(f"select public.{fn}({args})", params)
    if e: return {"_error":e}
    return r[0][0]
def admin(sql, params=None):
    with psycopg.connect(DSN, autocommit=True) as c:
        cur=c.cursor(); cur.execute(sql, params); return cur.fetchall() if cur.description else None

admin("truncate public.accounts cascade; truncate public.venues; delete from auth.users")
K1="ABCDEFGHJKMNPQRS"; K2="0123456789ABCDEF"; K3="ZZZZZZZZZZZZZZZZ"
# 1. Droits directs
for t in ["accounts","progress","admins"]:
    r,e=anon(f"select * from public.{t}"); check(f"lecture {t} refusée", e and "InsufficientPrivilege" in e, e)
r,e=anon("select * from public.players"); check("lecture players ok", e is None, e)
r,e=anon("select code,name,city,cat,lat,lng,created_at from public.venues"); check("lecture venues publique ok", e is None, e)
r,e=anon("select secret from public.venues"); check("secret des lieux illisible", e and "InsufficientPrivilege" in e, e)
r,e=anon("insert into public.players(id,pseudo) values (gen_random_uuid(),'Pirate')"); check("insertion directe refusée", e is not None, e)
r,e=anon("update public.players set points=999999"); check("modif directe refusée", e is not None, e)
r,e=anon("select private.account_of('x')"); check("schéma privé fermé", e and "InsufficientPrivilege" in e, e)
# 2. Inscription
check("clé invalide", rpc("register",p_key="abc",p_pseudo="Léa").get("error")=="key")
r=rpc("register",p_key=K1,p_pseudo="  Léa   la  Rouge "); check("inscription ok", r.get("ok") and r.get("pseudo")=="Léa la Rouge" and r.get("rev")==0, r)
uid1=r.get("id")
r=rpc("register",p_key=K1,p_pseudo="Autre"); check("même clé = même compte", r.get("ok") and r.get("pseudo")=="Léa la Rouge" and r.get("id")==uid1, r)
check("pseudo pris (casse)", rpc("register",p_key=K2,p_pseudo="léa LA rouge").get("error")=="taken")
check("pseudo trop court", rpc("register",p_key=K2,p_pseudo="a").get("error")=="length")
check("pseudo trop long", rpc("register",p_key=K2,p_pseudo="x"*21).get("error")=="length")
check("caractères interdits", rpc("register",p_key=K2,p_pseudo="x×y").get("error")=="chars")
check("emoji interdit", rpc("register",p_key=K2,p_pseudo="Léo🔥").get("error")=="chars")
check("pseudo réservé", rpc("register",p_key=K2,p_pseudo="Dehors").get("error")=="taken")
r=rpc("register",p_key=K2,p_pseudo="Zoé_92"); check("2e inscription", r.get("ok"), r); uid2=r.get("id")
# 3. Ouverture du compte
r=rpc("me",p_key=K1); check("me renvoie l'état", r and r["state"]=={} and r["rev"]==0 and r["admin"] is False and r["pseudo"]=="Léa la Rouge", r)
r=rpc("me",p_key=K1,p_rev=0); check("me sans état si à jour", r and "state" not in r, r)
check("me clé inconnue", rpc("me",p_key=K3) is None)
# 4. Sauvegarde et conflits
st={"pseudo":"Léa la Rouge","unlocked":{"ville:Paris":{"at":1}},"checkins":[],"days":["2026-11-19"]}
r=rpc("save",p_key=K1,p_state=st,p_rev=0); check("save progression", r=={"ok":True,"rev":1}, r)
r=rpc("save",p_key=K1,p_state={"unlocked":{}},p_rev=0); check("conflit détecté", r.get("error")=="conflict" and r.get("rev")==1 and r.get("state",{}).get("unlocked",{}).get("ville:Paris"), r)
r=rpc("save",p_key=K1,p_state={"x":1},p_rev=None); check("rev inconnue = conflit", r.get("error")=="conflict", r)
r=rpc("save",p_key=K1,p_state=[1,2],p_rev=1); check("état non objet refusé", r.get("error")=="state", r)
r=rpc("save",p_key=K1,p_state={"big":"x"*400001},p_rev=1); check("état trop gros refusé", r.get("error")=="state", r)
r=rpc("save",p_key=K3,p_state={},p_rev=0); check("save clé inconnue", r.get("error")=="key", r)
pl={"avatar":"🦊","color":"#F27A3D","title":"Éclaireur","bio":"b"*200,"showcase":[{"t":1},{"t":2},{"t":3},{"t":4},{"t":5}],"points":"1234","count":42,"last":{"t":"Dame de fer","at":1763560000000},"since":"2026-11-19"}
r=rpc("save",p_key=K1,p_player=pl); check("save profil", r.get("ok"), r)
row=admin("select avatar,color,title,char_length(bio),jsonb_array_length(showcase),points,got,last_unlock,since::text from public.players where id=%s",(uid1,))[0]
check("profil nettoyé", row==("🦊","#F27A3D","Éclaireur",90,3,1234,42,{"t":"Dame de fer","at":1763560000000},"2026-11-19"), row)
rpc("save",p_key=K1,p_player={"color":"red","points":"abc","count":-5,"since":"2026-02-30","last":{"t":"x"*400}})
row=admin("select color,points,got,since::text,last_unlock->>'t' from public.players where id=%s",(uid1,))[0]
check("valeurs invalides ignorées", row==("#F27A3D",0,0,"2026-11-19","Dame de fer"), row)
rpc("save",p_key=K1,p_player={"points":5000000})
check("points plafonnés", admin("select points from public.players where id=%s",(uid1,))[0][0]==1000000)
rpc("save",p_key=K1,p_player={"points":1500}); rpc("save",p_key=K2,p_player={"points":300})
r=rpc("board_position",p_points=300); check("position au classement", r=={"pos":2,"total":2}, r)
r,e=anon("select pseudo,points from public.players order by points desc, points_at asc limit 50"); check("classement lisible", r==[("Léa la Rouge",1500),("Zoé_92",300)], (r,e))
# 5. Lieux partenaires
r=rpc("venue_add",p_key=K1,p_venue={"code":"food-chez-paul-x7k","name":"Chez Paul","city":"Rouen","cat":"food"}); check("ajout lieu refusé sans droits", r.get("error")=="admin", r)
admin("insert into public.admins(id) values (%s)",(uid1,))
check("me admin", rpc("me",p_key=K1,p_rev=1).get("admin") is True)
r=rpc("venue_add",p_key=K1,p_venue={"code":"food-chez-paul-x7k","name":" Chez Paul ","city":"Rouen","cat":"food","lat":49.44,"lng":1.09})
check("ajout lieu", r.get("ok") and r["venue"]["name"]=="Chez Paul" and len(r["venue"]["secret"])==8, r)
sec=r.get("venue",{}).get("secret","")
check("lieu en double", rpc("venue_add",p_key=K1,p_venue={"code":"food-chez-paul-x7k","name":"X","cat":"food"}).get("error")=="exists")
check("catégorie invalide", rpc("venue_add",p_key=K1,p_venue={"code":"zzz-abc","name":"X","cat":"casino"}).get("error")=="invalid")
check("lat sans lng", rpc("venue_add",p_key=K1,p_venue={"code":"zzz-abd","name":"X","cat":"food","lat":1}).get("error")=="invalid")
typed=(sec[:4]+"-"+sec[4:]).lower().replace("0","o").replace("1","l")
r=rpc("venue_find",p_secret=typed); check("code tapé à la main retrouvé", r and r["code"]=="food-chez-paul-x7k" and "secret" not in r, (typed,r))
check("mauvais code", rpc("venue_find",p_secret="AAAAAAAA") is None)
r=rpc("venue_admin_list",p_key=K1); check("liste admin avec secrets", isinstance(r,list) and r[0]["secret"]==sec, r)
check("liste admin refusée aux autres", rpc("venue_admin_list",p_key=K2) is None)
check("suppression lieu refusée aux autres", rpc("venue_delete",p_key=K2,p_code="food-chez-paul-x7k").get("error")=="admin")
r,e=anon("select code,name from public.venues"); check("lieu visible publiquement", r==[("food-chez-paul-x7k","Chez Paul")], (r,e))
check("suppression lieu", rpc("venue_delete",p_key=K1,p_code="food-chez-paul-x7k").get("ok"))
# 6. Suppression de compte
check("suppression compte", rpc("delete_account",p_key=K2).get("ok"))
check("compte supprimé", rpc("me",p_key=K2) is None and admin("select count(*) from public.players where id=%s",(uid2,))[0][0]==0 and admin("select count(*) from public.progress where id=%s",(uid2,))[0][0]==0)
r=rpc("register",p_key="Q"*16,p_pseudo="Zoé_92"); check("pseudo libéré après suppression", r.get("ok"), r)
# 7. Codes aléatoires
codes=admin("select private.rand_code(8) from generate_series(1,2000)")
check("codes aléatoires valides et uniques", all(len(c[0])==8 for c in codes) and len(set(c[0] for c in codes))==2000)
print(f"{ok} tests OK, {len(bad)} échec(s)")
for b in bad: print(" ✗", b)
