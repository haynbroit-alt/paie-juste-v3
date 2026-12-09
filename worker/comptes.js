// Paie Juste — service de comptes chiffrés de bout en bout (APERÇU).
// Le serveur ne voit JAMAIS la clé : il reçoit un identifiant opaque, une empreinte de la clé de connexion et des données chiffrées (AES-GCM) sur le téléphone.
// Aucun contenu n'est journalisé (pas de console.log, observabilité désactivée). Limites de débit sur la connexion et la création.
const ORIGINE_OK = /^https:\/\/([a-z0-9-]+\.)?paie-juste\.pages\.dev$|^http:\/\/127\.0\.0\.1:\d+$/;
const MAX_BLOB = 400_000, MAX_ELEMENTS = 2000, SESSION_S = 30 * 24 * 3600;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (s) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const okHex = (s, n) => typeof s === "string" && new RegExp(`^[0-9a-f]{${n}}$`).test(s);
const okB64 = (s, max) => typeof s === "string" && s.length <= max && /^[A-Za-z0-9+/=_-]*$/.test(s);
function cors(req) {
  const o = req.headers.get("Origin") || "";
  return ORIGINE_OK.test(o) ? { "Access-Control-Allow-Origin": o, "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS", "Access-Control-Allow-Headers": "Content-Type,Authorization", "Access-Control-Max-Age": "600", Vary: "Origin" } : {};
}
const rep = (req, status, corps) => new Response(JSON.stringify(corps), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...cors(req) } });
// limite de débit en fenêtre fixe, comptée dans D1 (la clé est une empreinte : aucune adresse IP n'est gardée en clair)
const LIMITES = { creer: [5, 3600], co: [30, 600], coid: [8, 600], ecr: [120, 60] };
async function limite(env, cle) {
  const [max, duree] = LIMITES[cle.split(":")[0]] || [30, 60]; const now = Math.floor(Date.now() / 1000); const k = await sha("rl:" + cle);
  const r = await env.DB.prepare("INSERT INTO tentatives (cle, n, debut) VALUES (?, 1, ?) ON CONFLICT(cle) DO UPDATE SET n = CASE WHEN tentatives.debut + ? < excluded.debut THEN 1 ELSE tentatives.n + 1 END, debut = CASE WHEN tentatives.debut + ? < excluded.debut THEN excluded.debut ELSE tentatives.debut END RETURNING n").bind(k, now, duree, duree).first();
  if (Math.random() < 0.02) await env.DB.prepare("DELETE FROM tentatives WHERE debut < ?").bind(now - 7200).run();
  return (r?.n || 0) <= max;
}
async function session(req, env) {
  const a = req.headers.get("Authorization") || ""; const j = /^Bearer ([0-9a-f]{64})$/.exec(a)?.[1]; if (!j) return null;
  const s = await env.DB.prepare("SELECT compte_id, expire FROM sessions WHERE jeton_hash = ?").bind(await sha(j)).first();
  if (!s || s.expire < Math.floor(Date.now() / 1000)) return null;
  return s.compte_id;
}
async function nouvelleSession(env, compte) {
  const j = hex(crypto.getRandomValues(new Uint8Array(32))); const now = Math.floor(Date.now() / 1000);
  await env.DB.batch([env.DB.prepare("DELETE FROM sessions WHERE expire < ?").bind(now), env.DB.prepare("INSERT INTO sessions (jeton_hash, compte_id, expire) VALUES (?, ?, ?)").bind(await sha(j), compte, now + SESSION_S)]);
  return j;
}
export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    const u = new URL(req.url), ip = req.headers.get("CF-Connecting-IP") || "?";
    if (!ORIGINE_OK.test(req.headers.get("Origin") || "") && u.pathname !== "/sante") return rep(req, 403, { erreur: "origine" });
    let corps = {};
    if (req.method === "POST" || req.method === "PUT") { const t = await req.text(); if (t.length > MAX_BLOB * 1.5) return rep(req, 413, { erreur: "trop_gros" }); try { corps = JSON.parse(t || "{}"); } catch { return rep(req, 400, { erreur: "json" }); } }
    const now = Math.floor(Date.now() / 1000);
    if (u.pathname === "/sante") return rep(req, 200, { ok: true });
    // création : identifiant opaque + empreinte de la clé de connexion (jamais la clé de chiffrement)
    if (u.pathname === "/compte" && req.method === "POST") {
      if (!(await limite(env, "creer:" + ip))) return rep(req, 429, { erreur: "trop_de_demandes" });
      const { id, auth } = corps; if (!okHex(id, 64) || !okHex(auth, 64)) return rep(req, 400, { erreur: "format" });
      const deja = await env.DB.prepare("SELECT 1 FROM comptes WHERE id = ?").bind(id).first(); if (deja) return rep(req, 409, { erreur: "existe" });
      await env.DB.prepare("INSERT INTO comptes (id, auth_hash, cree) VALUES (?, ?, ?)").bind(id, await sha(auth), now).run();
      return rep(req, 201, { jeton: await nouvelleSession(env, id) });
    }
    // connexion : la clé de connexion (dérivée de la clé de récupération sur le téléphone) est comparée à son empreinte
    if (u.pathname === "/session" && req.method === "POST") {
      const { id, auth } = corps; if (!okHex(id, 64) || !okHex(auth, 64)) return rep(req, 400, { erreur: "format" });
      if (!(await limite(env, "co:" + ip)) || !(await limite(env, "coid:" + id))) return rep(req, 429, { erreur: "trop_de_demandes" });
      const c = await env.DB.prepare("SELECT auth_hash FROM comptes WHERE id = ?").bind(id).first();
      if (!c || c.auth_hash !== (await sha(auth))) return rep(req, 401, { erreur: "inconnu" });
      return rep(req, 200, { jeton: await nouvelleSession(env, id) });
    }
    const compte = await session(req, env); if (!compte) return rep(req, 401, { erreur: "session" });
    if (u.pathname === "/session" && req.method === "DELETE") { const j = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get("Authorization"))[1]; await env.DB.prepare("DELETE FROM sessions WHERE jeton_hash = ?").bind(await sha(j)).run(); return rep(req, 200, { ok: true }); }
    if (u.pathname === "/elements" && req.method === "GET") {
      const r = await env.DB.prepare("SELECT cle, iv, donnees, maj FROM elements WHERE compte_id = ?").bind(compte).all();
      return rep(req, 200, { elements: r.results || [] });
    }
    if (u.pathname === "/elements" && req.method === "PUT") {
      if (!(await limite(env, "ecr:" + compte))) return rep(req, 429, { erreur: "trop_de_demandes" });
      const L = Array.isArray(corps.elements) ? corps.elements : null; if (!L || L.length > 200) return rep(req, 400, { erreur: "format" });
      for (const e of L) if (!okHex(e.cle, 64) || !okB64(e.iv, 24) || !okB64(e.donnees, MAX_BLOB)) return rep(req, 400, { erreur: "format" });
      const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM elements WHERE compte_id = ?").bind(compte).first();
      if ((n?.n || 0) + L.length > MAX_ELEMENTS) return rep(req, 413, { erreur: "trop_d_elements" });
      await env.DB.batch(L.map((e) => env.DB.prepare("INSERT INTO elements (compte_id, cle, iv, donnees, maj) VALUES (?, ?, ?, ?, ?) ON CONFLICT(compte_id, cle) DO UPDATE SET iv = excluded.iv, donnees = excluded.donnees, maj = excluded.maj").bind(compte, e.cle, e.iv, e.donnees, now)));
      return rep(req, 200, { ok: true, n: L.length });
    }
    if (u.pathname === "/elements" && req.method === "DELETE") {
      const L = Array.isArray(corps.cles) ? corps.cles : (u.searchParams.get("cle") ? [u.searchParams.get("cle")] : []);
      for (const c of L) if (!okHex(c, 64)) return rep(req, 400, { erreur: "format" });
      if (L.length) await env.DB.batch(L.map((c) => env.DB.prepare("DELETE FROM elements WHERE compte_id = ? AND cle = ?").bind(compte, c)));
      return rep(req, 200, { ok: true });
    }
    // suppression du compte : toutes ses données, toutes ses sessions
    if (u.pathname === "/compte" && req.method === "DELETE") {
      await env.DB.batch([env.DB.prepare("DELETE FROM elements WHERE compte_id = ?").bind(compte), env.DB.prepare("DELETE FROM sessions WHERE compte_id = ?").bind(compte), env.DB.prepare("DELETE FROM comptes WHERE id = ?").bind(compte)]);
      return rep(req, 200, { ok: true, supprime: true });
    }
    return rep(req, 404, { erreur: "inconnu" });
  },
};
