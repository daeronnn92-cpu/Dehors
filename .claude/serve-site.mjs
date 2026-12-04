// Petit serveur local pour voir le site (dehors-site) dans l'aperçu de Claude, sans rien installer.
// Lancé par .claude/launch.json : node .claude/serve-site.mjs 8000. Il n'écoute que sur cet ordinateur.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../dehors-site/", import.meta.url));
const port = Number(process.argv[2]) || 8000;
const types = {
  ".html": "text/html; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml",
  ".png": "image/png", ".js": "text/javascript", ".css": "text/css",
};

createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (path.endsWith("/")) path += "index.html";
    const file = normalize(join(root, path));
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": types[extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Introuvable");
  }
}).listen(port, "localhost", () => console.log(`Site Dehors : http://localhost:${port}`));
