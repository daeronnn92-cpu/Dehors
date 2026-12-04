"""Imitation de Supabase pour les tests : API REST (PostgREST) + connexion (Auth).
Les requêtes REST s'exécutent avec le rôle anon, ou authenticated si un jeton est fourni."""
import base64, hashlib, json, re, secrets, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs, urlencode
import psycopg

DSN = "host=127.0.0.1 port=5432 dbname=dehors_test user=postgres password=test"
IDENT = re.compile(r"^[a-z_][a-z0-9_]*$")
OTP = {}            # e-mail -> code en attente
CODES = {}          # code OAuth -> {challenge, email}
STATE = {"google_email": "zoe@gmail.com", "google_mode": "ok", "logouts": 0, "otp_sent": []}

def b64url(b): return base64.urlsafe_b64encode(b).decode().rstrip("=")
def fn_types():
    with psycopg.connect(DSN) as c:
        rows = c.execute("""select p.proname, p.proargnames, array(select format_type(t, null) from unnest(p.proargtypes) t)
                            from pg_proc p where p.pronamespace = 'public'::regnamespace""").fetchall()
    return {n: dict(zip(names or [], types)) for n, names, types in rows}
TYPES = fn_types()
def user_for(email, provider):
    with psycopg.connect(DSN, autocommit=True) as c:
        r = c.execute("select id, provider from auth.users where email = %s", (email,)).fetchone()
        if not r:
            r = c.execute("insert into auth.users (email, provider) values (%s, %s) returning id, provider", (email, provider)).fetchone()
    return str(r[0]), r[1]
def session(email, provider):
    uid, first = user_for(email, provider)
    claims = {"sub": uid, "role": "authenticated", "aud": "authenticated", "email": email, "app_metadata": {"provider": first}}
    tok = "fake." + b64url(json.dumps(claims).encode())
    return {"access_token": tok, "token_type": "bearer", "expires_in": 3600, "refresh_token": secrets.token_hex(8), "user": {"id": uid, "email": email}}

class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self, *a): pass
    def cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "apikey, content-type, authorization")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    def reply(self, code, obj):
        body = b"" if obj is None else json.dumps(obj).encode()
        self.send_response(code); self.cors()
        self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(body)))
        self.end_headers(); self.wfile.write(body)
    def redirect(self, url):
        self.send_response(302); self.send_header("Location", url); self.send_header("Content-Length", "0"); self.end_headers()
    def do_OPTIONS(self):
        self.send_response(204); self.cors(); self.send_header("Access-Control-Max-Age", "600"); self.send_header("Content-Length", "0"); self.end_headers()
    def claims(self):
        a = self.headers.get("Authorization") or ""
        if a.startswith("Bearer fake."):
            t = a[len("Bearer fake."):]; return json.loads(base64.urlsafe_b64decode(t + "=" * (-len(t) % 4)))
        return None
    def run(self, sql, params):
        with psycopg.connect(DSN) as c:
            cur = c.cursor(); cl = self.claims()
            if self.headers.get("apikey") == "sb_secret_test":          # clé secrète de test : rôle serveur
                cur.execute("set local role service_role")
            elif cl:
                cur.execute("set local role authenticated"); cur.execute("select set_config('request.jwt.claims', %s, true)", (json.dumps(cl),))
            else:
                cur.execute("set local role anon")
            cur.execute(sql, params); return cur.fetchone()[0]
    def body(self):
        n = int(self.headers.get("Content-Length") or 0); return json.loads(self.rfile.read(n) or b"{}") if n else {}
    def fail(self, e):
        msg = str(e).splitlines()[0]
        self.reply(401 if "permission denied" in msg else 400, {"code": getattr(getattr(e, "diag", None), "sqlstate", None), "message": msg})
    def do_GET(self):
        u = urlparse(self.path); q = parse_qs(u.query)
        if u.path == "/auth/v1/authorize":
            back = q["redirect_to"][0]; sep = "&" if "?" in back else "?"
            if STATE["google_mode"] == "cancel":
                return self.redirect(back + sep + urlencode({"error": "access_denied", "error_description": "user cancelled"}))
            code = secrets.token_hex(6); CODES[code] = {"challenge": q["code_challenge"][0], "email": STATE["google_email"]}
            return self.redirect(back + sep + urlencode({"code": code}))
        if not self.headers.get("apikey"): return self.reply(401, {"message": "No API key found in request"})
        m = re.match(r"^/rest/v1/([a-z_]+)$", u.path)
        if not m: return self.reply(404, {"message": "not found"})
        cols = q.get("select", ["*"])[0].split(",")
        if any(c != "*" and not IDENT.match(c) for c in cols): return self.reply(400, {"message": "bad select"})
        order = []
        for o in q.get("order", [""])[0].split(","):
            if not o: continue
            col, _, d = o.partition(".")
            if not IDENT.match(col) or d not in ("asc", "desc", ""): return self.reply(400, {"message": "bad order"})
            order.append(f"{col} {d or 'asc'}")
        lim = int(q.get("limit", ["1000"])[0])
        sql = (f"select coalesce(json_agg(t), '[]'::json) from (select {', '.join(cols)} from public.{m.group(1)}"
               + (f" order by {', '.join(order)}" if order else "") + f" limit {lim}) t")
        try: self.reply(200, self.run(sql, None))
        except Exception as e: self.fail(e)
    def do_POST(self):
        u = urlparse(self.path); q = parse_qs(u.query)
        if not self.headers.get("apikey"): return self.reply(401, {"message": "No API key found in request"})
        if u.path.startswith("/auth/v1/"):
            b = self.body(); ep = u.path[len("/auth/v1/"):]
            if ep == "otp":
                em = (b.get("email") or "").lower()
                if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$", em): return self.reply(400, {"error_code": "email_address_invalid", "msg": "invalid"})
                OTP[em] = "123456"; STATE["otp_sent"].append(em); return self.reply(200, {})
            if ep == "verify":
                em = (b.get("email") or "").lower()
                if b.get("type") == "email" and OTP.get(em) == b.get("token"):
                    OTP.pop(em, None); return self.reply(200, session(em, "email"))
                return self.reply(403, {"code": 403, "error_code": "otp_expired", "msg": "Token has expired or is invalid"})
            if ep == "token" and q.get("grant_type") == ["pkce"]:
                c = CODES.pop(b.get("auth_code"), None)
                if not c or b64url(hashlib.sha256((b.get("code_verifier") or "").encode()).digest()) != c["challenge"]:
                    return self.reply(400, {"error_code": "bad_code_verifier", "msg": "invalid flow state"})
                return self.reply(200, session(c["email"], "google"))
            if ep == "logout":
                STATE["logouts"] += 1; return self.reply(204, None)
            return self.reply(404, {"message": "not found"})
        m = re.match(r"^/rest/v1/rpc/([a-z_]+)$", u.path)
        if not m or m.group(1) not in TYPES: return self.reply(404, {"message": "not found"})
        fn = m.group(1); types = TYPES[fn]; args = self.body()
        parts, params = [], {}
        for k, v in args.items():
            if k not in types: return self.reply(400, {"message": f"unknown arg {k}"})
            parts.append(f"{k} => %({k})s::{types[k]}")
            params[k] = json.dumps(v) if types[k] == "jsonb" and v is not None else v
        try: self.reply(200, self.run(f"select to_jsonb(public.{fn}({', '.join(parts)}))", params))
        except Exception as e: self.fail(e)
