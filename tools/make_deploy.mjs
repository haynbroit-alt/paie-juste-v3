// Génère deploy/deploy-preview.js : code à exécuter via le connecteur Cloudflare (Pages, Direct Upload, branche « v2 » = déploiement d'APERÇU).
import { createFileHasher } from "/home/box/.npm/_npx/32026684e21afda6/node_modules/@cloudflare/workers-utils/dist/asset-hash.mjs";
import { createRequire } from "module";
import fs from "fs";
import path from "path";
const require = createRequire(import.meta.url);
const mime = require("/home/box/.npm/_npx/32026684e21afda6/node_modules/mime-types");
const SITE = new URL("../public/", import.meta.url).pathname;
const BRANCH = process.env.BRANCH || "v2";
const ACCOUNT = process.env.CF_ACCOUNT_ID || "", PROJECT = "paie-juste";
const walk = (d, a = []) => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); fs.statSync(p).isDirectory() ? walk(p, a) : a.push(p); } return a; };
const hashFile = await createFileHasher();
const files = [], manifest = {};
for (const f of walk(SITE).sort()) {
  const rel = "/" + path.relative(SITE, f).split(path.sep).join("/");
  if (rel === "/_headers" || rel === "/_redirects") continue;
  let ct = mime.lookup(f) || "application/octet-stream";
  if (ct.startsWith("text/") && !ct.includes("charset")) ct += "; charset=utf-8";
  const h = hashFile(f);
  manifest[rel] = h;
  files.push({ key: h, value: fs.readFileSync(f).toString("base64"), metadata: { contentType: ct }, base64: true });
}
const headers = fs.readFileSync(SITE + "_headers", "utf8");
// CHECK=1 : ne fait que demander à Cloudflare les fichiers manquants (deploy/check-missing.js).
// Ensuite, deploy/manquants.json (liste de hachages) limite les fichiers embarqués à ceux qui manquent.
if (process.env.CHECK) {
  const c = `async () => { const tok = await cloudflare.request({ method: "GET", path: "/accounts/${ACCOUNT}/pages/projects/${PROJECT}/upload-token" });
  const miss = await cloudflare.request({ method: "POST", path: "/pages/assets/check-missing", headers: { Authorization: "Bearer " + tok.result.jwt }, body: { hashes: ${JSON.stringify(Object.values(manifest))} } });
  return miss.result; }`;
  fs.writeFileSync(new URL("../deploy/check-missing.js", import.meta.url).pathname, c); console.log("check-missing.js", c.length); process.exit(0);
}
const M = new URL("../deploy/manquants.json", import.meta.url).pathname;
if (fs.existsSync(M)) { const keep = new Set(JSON.parse(fs.readFileSync(M, "utf8"))); for (let i = files.length - 1; i >= 0; i--) if (!keep.has(files[i].key)) files.splice(i, 1); }
const code = `async () => {
  const account = ${JSON.stringify(ACCOUNT)}, project = ${JSON.stringify(PROJECT)}, branch = ${JSON.stringify(BRANCH)};
  const manifest = ${JSON.stringify(manifest)};
  const files = ${JSON.stringify(files)};
  const headersTxt = ${JSON.stringify(headers)};
  const tok = await cloudflare.request({ method: "GET", path: "/accounts/" + account + "/pages/projects/" + project + "/upload-token" });
  const jwt = tok.result.jwt;
  const auth = { Authorization: "Bearer " + jwt };
  const hashes = Object.values(manifest);
  const miss = await cloudflare.request({ method: "POST", path: "/pages/assets/check-missing", headers: auth, body: { hashes } });
  const missing = new Set(miss.result);
  const toSend = files.filter((f) => missing.has(f.key));
  let uploaded = null;
  if (toSend.length) uploaded = await cloudflare.request({ method: "POST", path: "/pages/assets/upload", headers: auth, body: toSend });
  await cloudflare.request({ method: "POST", path: "/pages/assets/upsert-hashes", headers: auth, body: { hashes } });
  const form = new FormData();
  form.append("manifest", JSON.stringify(manifest));
  form.append("branch", branch);
  form.append("commit_message", ${JSON.stringify(process.env.MESSAGE || "Paie Juste " + BRANCH + " (aperçu)")});
  form.append("_headers", new Blob([headersTxt], { type: "text/plain" }), "_headers");
  const dep = await cloudflare.request({ method: "POST", path: "/accounts/" + account + "/pages/projects/" + project + "/deployments", body: form });
  const r = dep.result;
  return { id: r.id, url: r.url, environment: r.environment, branch: r.deployment_trigger?.metadata?.branch, aliases: r.aliases, uploadedCount: toSend.length, embarques: files.length, totalFiles: Object.keys(manifest).length, stage: r.latest_stage };
}`;
fs.writeFileSync(new URL("../deploy/deploy-preview.js", import.meta.url).pathname, code);
console.log("fichiers", files.length, "taille code", code.length, "branche", BRANCH);
