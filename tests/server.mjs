// Serveur statique de test : reproduit les URL propres de Cloudflare Pages, 404.html et le fichier _headers.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const ROOT = new URL("../public/", import.meta.url).pathname;
const MIME = { ".mjs": "text/javascript; charset=utf-8", ".json": "application/json", ".jpg": "image/jpeg", ".pdf": "application/pdf", ".zip": "application/zip", ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8", ".webmanifest": "application/manifest+json" };
function parseHeaders() {
  const rules = []; let cur = null;
  for (const line of fs.readFileSync(ROOT + "_headers", "utf8").split("\n")) {
    if (!line.trim()) continue;
    if (!line.startsWith(" ")) { cur = { pat: line.trim(), h: [] }; rules.push(cur); }
    else if (line.trim().startsWith("!")) cur.h.push([line.trim().slice(1).trim(), null]);
    else { const i = line.indexOf(":"); cur.h.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]); }
  }
  return rules;
}
export function startServer(port = 0) {
  const rules = parseHeaders();
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let file = path.join(ROOT, p);
    if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    let status = 200;
    if (p.endsWith("/")) file = path.join(file, "index.html");
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      if (fs.existsSync(file + ".html")) file += ".html";
      else { file = path.join(ROOT, "404.html"); status = 404; }
    }
    if (p.endsWith(".html") && status === 200 && p !== "/index.html") { res.writeHead(308, { Location: p.replace(/\.html$/, "") }); return res.end(); }
    const headers = { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" };
    for (const r of rules) {
      const pat = r.pat.replace(/\*/g, ".*");
      // sémantique Cloudflare Pages : valeurs en double jointes par une virgule, « ! Nom » détache l'en-tête
      if (new RegExp("^" + pat + "$").test(p)) for (const [k, v] of r.h) { if (v === null) delete headers[k]; else headers[k] = headers[k] ? headers[k] + ", " + v : v; }
    }
    res.writeHead(status, headers);
    res.end(fs.readFileSync(file));
  });
  return new Promise((ok) => srv.listen(port, "127.0.0.1", () => ok(srv)));
}
if (process.argv[1] === new URL(import.meta.url).pathname) { await startServer(Number(process.argv[2] || 8791)); console.log("serveur sur", process.argv[2] || 8791); }
