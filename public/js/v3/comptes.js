// @ts-check
/**
 * Paie Juste — compte chiffré de bout en bout (APERÇU).
 * Une clé de récupération (32 octets au hasard) est créée SUR LE TÉLÉPHONE. Tout en découle (HKDF-SHA-256) :
 *   - un identifiant opaque (le serveur ne connaît ni nom, ni e-mail) ;
 *   - une clé de connexion (le serveur n'en garde que l'empreinte) ;
 *   - une clé de chiffrement AES-GCM 256 (ne quitte jamais le téléphone) ;
 *   - une clé qui masque le nom de chaque élément (le serveur ne voit même pas combien de mois, ni lesquels).
 * Le serveur ne reçoit que du texte chiffré. Sans la clé de récupération, personne (nous compris) ne peut relire les données.
 */
export const API_COMPTES = "https://paie-juste-comptes.lasto.workers.dev";
const CLE_LOCALE = "paie-juste-compte";
const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // 31 signes sans 0/O/1/I/L : moins d'erreurs de recopie
const te = new TextEncoder(), td = new TextDecoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));
const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** 32 octets → « PJ1-XXXX-XXXX-… » (base 31, avec un contrôle de 2 signes). */
export function encoderCle(bytes) {
  let n = 0n; for (const x of bytes) n = (n << 8n) | BigInt(x);
  let s = ""; for (let i = 0; i < 52; i++) { s = ALPHA[Number(n % 31n)] + s; n /= 31n; }
  const ctl = controle(s); s += ctl;
  return "PJ1-" + s.match(/.{1,6}/g).join("-");
}
function controle(s) { let a = 7, b = 3; for (const ch of s) { a = (a * 31 + ALPHA.indexOf(ch) + 1) % 961; b = (b + a) % 961; } return ALPHA[b % 31] + ALPHA[Math.floor(b / 31) % 31]; }
/** « PJ1-… » (espaces, tirets, minuscules tolérés) → 32 octets, ou null si la clé est mal recopiée. */
export function decoderCle(txt) {
  const s = String(txt || "").toUpperCase().replace(/^\s*PJ1/, "").replace(/[^A-Z0-9]/g, "").replace(/0/g, "O");
  if (s.length !== 54) return null;
  const corps = s.slice(0, 52), ctl = s.slice(52);
  if ([...corps].some((c) => !ALPHA.includes(c)) || controle(corps) !== ctl) return null;
  let n = 0n; for (const ch of corps) n = n * 31n + BigInt(ALPHA.indexOf(ch));
  const out = new Uint8Array(32); for (let i = 31; i >= 0; i--) { out[i] = Number(n & 255n); n >>= 8n; }
  if (n !== 0n) return null;
  return out;
}
/** Dérive tout depuis la clé de récupération. */
export async function deriver(octets) {
  const base = await crypto.subtle.importKey("raw", octets, "HKDF", false, ["deriveBits", "deriveKey"]);
  const sel = te.encode("paie-juste-compte-v1");
  const bits = async (info) => new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sel, info: te.encode(info) }, base, 256));
  const id = hex(await bits("identifiant")), auth = hex(await bits("connexion"));
  const chiffre = await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: sel, info: te.encode("chiffrement") }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const masque = await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: sel, info: te.encode("noms") }, base, { name: "HMAC", hash: "SHA-256", length: 256 }, false, ["sign"]);
  return { id, auth, chiffre, masque };
}
const nomElement = async (k, nom) => hex(await crypto.subtle.sign("HMAC", k.masque, te.encode(nom)));
/** Chiffre un objet : JSON → complété à un multiple de 2 Ko (cache la taille exacte) → AES-GCM, lié au nom de l'élément. */
export async function chiffrer(k, cle, obj) {
  const brut = te.encode(JSON.stringify(obj)); const taille = Math.ceil((brut.length + 4) / 2048) * 2048;
  const plein = new Uint8Array(taille); new DataView(plein.buffer).setUint32(0, brut.length); plein.set(brut, 4);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: te.encode(cle) }, k.chiffre, plein);
  return { cle, iv: b64(iv), donnees: b64(c) };
}
export async function dechiffrer(k, e) {
  const p = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64(e.iv), additionalData: te.encode(e.cle) }, k.chiffre, deB64(e.donnees)));
  const n = new DataView(p.buffer).getUint32(0); return JSON.parse(td.decode(p.slice(4, 4 + n)));
}
const empreinte = async (obj) => hex(await crypto.subtle.digest("SHA-256", te.encode(JSON.stringify(obj))));

// ------------------------------------------------------------------ état local (sur ce téléphone seulement)
export function etatLocal() { try { return JSON.parse(localStorage.getItem(CLE_LOCALE) || "null"); } catch { return null; } }
function ecrireLocal(e) { if (e) localStorage.setItem(CLE_LOCALE, JSON.stringify(e)); else localStorage.removeItem(CLE_LOCALE); }
export const connecte = () => !!etatLocal()?.jeton;

async function appel(chemin, { method = "GET", corps, jeton } = {}, fetchFn = fetch) {
  const r = await fetchFn(API_COMPTES + chemin, { method, headers: { ...(corps ? { "Content-Type": "application/json" } : {}), ...(jeton ? { Authorization: "Bearer " + jeton } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  let data = {}; try { data = await r.json(); } catch {}
  return { status: r.status, data };
}

/** Crée un compte : nouvelle clé de récupération, rien d'autre ne part que l'identifiant et l'empreinte de connexion. */
export async function creerCompte() {
  const oct = crypto.getRandomValues(new Uint8Array(32)); const k = await deriver(oct);
  const r = await appel("/compte", { method: "POST", corps: { id: k.id, auth: k.auth } });
  if (r.status !== 201) throw new Error(r.data?.erreur || "creation_" + r.status);
  const cle = encoderCle(oct); ecrireLocal({ cle, jeton: r.data.jeton, envoyes: {}, depuis: new Date().toISOString() });
  return cle;
}
/** Se connecte avec la clé de récupération (nouveau téléphone, autre navigateur). */
export async function seConnecter(txt) {
  const oct = decoderCle(txt); if (!oct) throw new Error("cle_mal_recopiee");
  const k = await deriver(oct);
  const r = await appel("/session", { method: "POST", corps: { id: k.id, auth: k.auth } });
  if (r.status === 429) throw new Error("trop_de_demandes");
  if (r.status !== 200) throw new Error("cle_inconnue");
  ecrireLocal({ cle: encoderCle(oct), jeton: r.data.jeton, envoyes: {}, depuis: new Date().toISOString() });
}
async function cles() { const e = etatLocal(); if (!e) throw new Error("hors_compte"); return { e, k: await deriver(decoderCle(e.cle)) }; }

/**
 * Récupère et déchiffre tout ce qui est gardé pour ce compte, puis le fusionne dans les données de l'appareil.
 * @param {any} d données locales (store.js) @returns {Promise<{ajoutees:number, total:number}>}
 */
export async function recuperer(d) {
  const { e, k } = await cles();
  const r = await appel("/elements", { jeton: e.jeton }); if (r.status === 401) throw new Error("session"); if (r.status !== 200) throw new Error("serveur_" + r.status);
  let ajoutees = 0; const vus = new Set(d.fiches.map((f) => f.id));
  for (const el of r.data.elements || []) {
    let o; try { o = await dechiffrer(k, el); } catch { continue; }
    if (o.type === "fiche" && o.item?.id && !vus.has(o.item.id)) { d.fiches.push(o.item); vus.add(o.item.id); ajoutees++; }
    if (o.type === "meta") { d.reponses = { ...(o.reponses || {}), ...(d.reponses || {}) }; if (!d.contrat && o.contrat) d.contrat = o.contrat; }
    e.envoyes[el.cle] = o.type === "fiche" ? await empreinte({ item: o.item, verdict: o.verdict }) : await empreinte({ reponses: o.reponses, contrat: o.contrat });
  }
  ecrireLocal(e);
  return { ajoutees, total: (r.data.elements || []).length };
}
/**
 * Envoie (chiffré) ce qui a changé : chaque fiche avec son résultat en couleur, et les réponses/contrat.
 * @param {any} d @param {Record<string,string>} verdicts couleur par fiche (vert | orange | rouge)
 */
export async function envoyer(d, verdicts = {}) {
  const { e, k } = await cles();
  const voulus = new Map();
  for (const f of d.fiches) voulus.set(await nomElement(k, "fiche:" + f.id), { type: "fiche", item: f, verdict: verdicts[f.id] || null });
  voulus.set(await nomElement(k, "meta"), { type: "meta", reponses: d.reponses || {}, contrat: d.contrat || null });
  const aEnvoyer = [];
  for (const [cle, o] of voulus) { const emp = await empreinte(o.type === "fiche" ? { item: o.item, verdict: o.verdict } : { reponses: o.reponses, contrat: o.contrat }); if (e.envoyes[cle] !== emp) aEnvoyer.push({ cle, o, emp }); }
  for (let i = 0; i < aEnvoyer.length; i += 50) {
    const lot = aEnvoyer.slice(i, i + 50);
    const r = await appel("/elements", { method: "PUT", jeton: e.jeton, corps: { elements: await Promise.all(lot.map((x) => chiffrer(k, x.cle, x.o))) } });
    if (r.status === 401) throw new Error("session"); if (r.status !== 200) throw new Error("serveur_" + r.status);
    for (const x of lot) e.envoyes[x.cle] = x.emp;
  }
  const retirees = Object.keys(e.envoyes).filter((c) => !voulus.has(c));
  if (retirees.length) { const r = await appel("/elements", { method: "DELETE", jeton: e.jeton, corps: { cles: retirees } }); if (r.status === 200) for (const c of retirees) delete e.envoyes[c]; }
  ecrireLocal(e);
  return { envoyes: aEnvoyer.length, retires: retirees.length };
}
/** Se déconnecter de CE téléphone : les données restent sur le compte (chiffrées) et sur ce téléphone. */
export async function seDeconnecter() { const e = etatLocal(); if (e?.jeton) await appel("/session", { method: "DELETE", jeton: e.jeton }).catch(() => {}); ecrireLocal(null); }
/** Supprimer le compte et toutes ses données sur le serveur (ce téléphone garde sa copie locale). */
export async function supprimerCompte() {
  const e = etatLocal(); if (!e) return;
  const r = await appel("/compte", { method: "DELETE", jeton: e.jeton }); if (r.status !== 200) throw new Error("serveur_" + r.status);
  ecrireLocal(null);
}
/** Texte du kit de récupération (à imprimer ou garder en fichier). */
export function kitTexte(cle) {
  return `PAIE JUSTE — KIT DE RÉCUPÉRATION DE MON COMPTE\n\nMa clé de récupération :\n\n    ${cle}\n\nCette clé est la SEULE façon de rouvrir mon compte sur un autre téléphone ou un autre navigateur.\nElle déchiffre mes fiches : personne d'autre ne l'a, pas même Paie Juste.\nSi je la perds et que je change de téléphone, mes données en ligne sont perdues pour toujours (personne ne peut les déchiffrer).\nÀ garder comme un double de clé : imprimée chez moi, ou dans un gestionnaire de mots de passe. Ne pas l'envoyer par message.\n\nCréé le ${new Date().toLocaleDateString("fr-FR")} — https://paie-juste.pages.dev/app\n`;
}
