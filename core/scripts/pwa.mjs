// Lit le script principal de la PWA (dehors-site/index.html) et le découpe en déclarations de premier niveau.
// Sert à deux choses : générer les données du jeu (extract.mjs) et faire tourner le code d'origine
// dans les tests, pour vérifier que le portage TypeScript donne exactement les mêmes résultats.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "acorn";

export const HTML_PATH = fileURLToPath(new URL("../../dehors-site/index.html", import.meta.url));

/** Le dernier <script> de la page, celui qui porte toute l'app. */
export function pwaScript(path = HTML_PATH) {
  const html = readFileSync(path, "utf8");
  const i = html.lastIndexOf("<script>");
  const j = html.indexOf("</script>", i);
  if (i < 0 || j < 0) throw new Error("Script principal introuvable dans " + path);
  return html.slice(i + "<script>".length, j);
}

/**
 * Les instructions de premier niveau du script, dans l'ordre : pour chacune, les noms qu'elle déclare
 * (const, let, function) et son texte source.
 */
export function topLevel(src = pwaScript()) {
  const ast = parse(src, { ecmaVersion: "latest", sourceType: "script" });
  return ast.body.map((node) => {
    const names = [];
    if (node.type === "VariableDeclaration") {
      for (const d of node.declarations) if (d.id.type === "Identifier") names.push(d.id.name);
    } else if (node.type === "FunctionDeclaration" && node.id) {
      names.push(node.id.name);
    }
    return { type: node.type, names, code: src.slice(node.start, node.end) };
  });
}

/** Le texte source des déclarations demandées, dans l'ordre du script. Erreur si un nom manque. */
export function pick(names, stmts = topLevel()) {
  const want = new Set(names);
  const out = [];
  for (const s of stmts) {
    if (s.names.some((n) => want.has(n))) {
      out.push(s.code);
      s.names.forEach((n) => want.delete(n));
    }
  }
  if (want.size) throw new Error("Introuvable dans la PWA : " + [...want].join(", "));
  return out;
}

/** Les instructions « X.push(...) » ou « X.forEach(...) » de premier niveau qui modifient la donnée X. */
export function mutations(name, stmts = topLevel()) {
  return stmts
    .filter((s) => s.type === "ExpressionStatement" && s.code.startsWith(name + "."))
    .map((s) => s.code);
}
