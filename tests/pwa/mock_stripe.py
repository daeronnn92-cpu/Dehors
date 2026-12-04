"""Imitation minimale de l'API Stripe pour tester les fonctions Dehors+ (état en mémoire)."""
import json, re, time
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qsl
STATE = {"calls": [], "subs": {}, "sessions": [], "portals": [], "refunds": [], "invoice_payments": {}, "deleted": []}
def nest(pairs):
    """« a[b][0][c]=x » → dictionnaire imbriqué (les listes deviennent des dictionnaires indexés)."""
    out = {}
    for k, v in pairs:
        parts = re.findall(r"[^\[\]]+", k); cur = out
        for p in parts[:-1]: cur = cur.setdefault(p, {})
        cur[parts[-1]] = v
    return out
class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self, *a): pass
    def reply(self, code, obj):
        b = json.dumps(obj).encode(); self.send_response(code)
        self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def auth(self):
        if self.headers.get("Authorization") != "Bearer sk_test_mock": self.reply(401, {"error": {"message": "bad key"}}); return False
        if self.headers.get("Stripe-Version") != "2025-03-31.basil": self.reply(400, {"error": {"message": "bad version"}}); return False
        return True
    def params(self):
        u = urlparse(self.path); q = parse_qsl(u.query)
        if self.command == "POST":
            n = int(self.headers.get("Content-Length") or 0); q += parse_qsl(self.rfile.read(n).decode())
        return u.path, nest(q)
    def do_GET(self):
        if not self.auth(): return
        path, p = self.params(); STATE["calls"].append(("GET", path, p))
        if path == "/v1/prices":
            lk = p.get("lookup_keys", {}).get("0"); return self.reply(200, {"data": [{"id": "price_" + lk}] if lk else []})
        if path == "/v1/subscriptions":
            subs = [s for s in STATE["subs"].values() if s["customer"] == p.get("customer")]; return self.reply(200, {"data": subs[:1]})
        m = re.match(r"^/v1/subscriptions/(\w+)$", path)
        if m:
            s = STATE["subs"].get(m.group(1))
            if not s: return self.reply(404, {"error": {"message": "no such subscription"}})
            s = dict(s)
            if p.get("expand", {}).get("0") == "latest_invoice": s["latest_invoice"] = s.get("_invoice")
            return self.reply(200, s)
        if path == "/v1/invoice_payments":
            return self.reply(200, {"data": STATE["invoice_payments"].get(p.get("invoice"), [])})
        self.reply(404, {"error": {"message": "unknown " + path}})
    def do_POST(self):
        if not self.auth(): return
        path, p = self.params(); STATE["calls"].append(("POST", path, p))
        if path == "/v1/checkout/sessions":
            sid = "cs_test_%d" % len(STATE["sessions"]); STATE["sessions"].append(p); return self.reply(200, {"id": sid, "url": "https://checkout.stripe.test/" + sid})
        if path == "/v1/billing_portal/sessions":
            STATE["portals"].append(p); return self.reply(200, {"id": "bps_1", "url": "https://billing.stripe.test/session"})
        if path == "/v1/refunds":
            STATE["refunds"].append(p); return self.reply(200, {"id": "re_1", "amount": 399})
        self.reply(404, {"error": {"message": "unknown " + path}})
    def do_DELETE(self):
        if not self.auth(): return
        path, p = self.params(); STATE["calls"].append(("DELETE", path, p))
        m = re.match(r"^/v1/subscriptions/(\w+)$", path)
        if m and m.group(1) in STATE["subs"]:
            s = STATE["subs"][m.group(1)]; s["status"] = "canceled"; s["ended_at"] = int(time.time()); STATE["deleted"].append(s["id"]); return self.reply(200, s)
        self.reply(404, {"error": {"message": "no such subscription"}})
