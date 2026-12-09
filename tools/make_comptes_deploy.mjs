// Génère deploy/deploy-comptes.js : crée la base D1 (si besoin) et son schéma, envoie le Worker « paie-juste-comptes » (aperçu), active workers.dev.
import fs from "fs";
const src = fs.readFileSync(new URL("../worker/comptes.js", import.meta.url), "utf8");
const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS comptes (id TEXT PRIMARY KEY, auth_hash TEXT NOT NULL, cree INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS sessions (jeton_hash TEXT PRIMARY KEY, compte_id TEXT NOT NULL, expire INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS sessions_compte ON sessions(compte_id)",
  "CREATE TABLE IF NOT EXISTS tentatives (cle TEXT PRIMARY KEY, n INTEGER NOT NULL, debut INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS elements (compte_id TEXT NOT NULL, cle TEXT NOT NULL, iv TEXT NOT NULL, donnees TEXT NOT NULL, maj INTEGER NOT NULL, PRIMARY KEY (compte_id, cle))",
];
const code = `async () => {
  const a = process.env.CF_ACCOUNT_ID || "", nom = "paie-juste-comptes", base = "paie-juste-comptes";
  const dbs = await cloudflare.request({ method: "GET", path: "/accounts/" + a + "/d1/database", query: { name: base } });
  let db = (dbs.result || []).find((d) => d.name === base);
  if (!db) db = (await cloudflare.request({ method: "POST", path: "/accounts/" + a + "/d1/database", body: { name: base } })).result;
  for (const sql of ${JSON.stringify(SCHEMA)}) await cloudflare.request({ method: "POST", path: "/accounts/" + a + "/d1/database/" + db.uuid + "/query", body: { sql } });
  const metadata = { main_module: "comptes.js", compatibility_date: "2026-11-01", observability: { enabled: false }, logpush: false,
    bindings: [{ type: "d1", name: "DB", id: db.uuid }] };
  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
  form.append("comptes.js", new Blob([${JSON.stringify(src)}], { type: "application/javascript+module" }), "comptes.js");
  let up; try { up = await cloudflare.request({ method: "PUT", path: "/accounts/" + a + "/workers/scripts/" + nom, body: form }); } catch (e) { return { etape: "upload", erreur: String(e && e.message || e).slice(0, 800) }; }
  let sub; try { sub = await cloudflare.request({ method: "POST", path: "/accounts/" + a + "/workers/scripts/" + nom + "/subdomain", body: { enabled: true, previews_enabled: false } }); } catch (e) { sub = String(e.message || e).slice(0, 300); }
  return { d1: db.uuid, script: up.result && { id: up.result.id, modifie: up.result.modified_on }, sousdomaine: sub && (sub.result || sub) };
}`;
fs.writeFileSync(new URL("../deploy/deploy-comptes.js", import.meta.url), code);
console.log("deploy-comptes.js", code.length);
