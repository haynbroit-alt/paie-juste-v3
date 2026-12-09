// Comptes chiffrés, sur l'aperçu en ligne, avec des fiches FICTIVES uniquement.
// Phase « creer » : 2 comptes, isolement, nouveau navigateur qui retrouve l'historique, limite de débit, captures.
// Phase « supprimer » : suppression du compte A depuis l'appli (nouveau navigateur), puis vérification.
// Usage : BASE_URL=https://….paie-juste.pages.dev node e2e_comptes.mjs creer|supprimer
import { createRequire } from "module";
import fs from "fs";
import { decoderCle, deriver, dechiffrer, API_COMPTES } from "../../public/js/v3/comptes.js";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const BASE = process.env.BASE_URL; if (!BASE) throw new Error("BASE_URL");
const PHASE = process.argv[2] || "creer";
const DIR = new URL("./", import.meta.url).pathname, PDF = new URL("../missions/fichiers/", import.meta.url).pathname;
const ETAT = DIR + "etat/comptes-test.json", SHOTS = new URL("../../shots-comptes/", import.meta.url).pathname; fs.mkdirSync(SHOTS, { recursive: true });
const ok = [], ko = []; const t = (c, m) => (c ? ok : ko).push(m);
const b = await chromium.launch();
async function nav() {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR", deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); const req = []; p.on("request", (r) => req.push(r.url())); p.on("pageerror", (e) => ko.push("pageerror " + e.message));
  p.on("dialog", (dlg) => dlg.accept());
  await p.goto(BASE + "/app#fiches", { waitUntil: "networkidle" }); return { ctx, p, req };
}
const appel = async (chemin, o = {}) => { const r = await fetch(API_COMPTES + chemin, { method: o.method || "GET", headers: { Origin: BASE, ...(o.corps ? { "Content-Type": "application/json" } : {}), ...(o.jeton ? { Authorization: "Bearer " + o.jeton } : {}) }, body: o.corps ? JSON.stringify(o.corps) : undefined }); let data = {}; try { data = await r.json(); } catch {} return { status: r.status, data }; };
async function creer(fichiers) {
  const { ctx, p, req } = await nav();
  await p.setInputFiles("#f-lot", fichiers.map((x) => PDF + x + ".pdf")); await p.waitForSelector(".verdict", { timeout: 30000 });
  await p.click("#b-creer-compte");
  await p.waitForSelector("#kit-cle", { timeout: 20000 });
  await p.waitForFunction(() => /chiffré/.test(document.querySelector("#compte-info")?.textContent || ""), null, { timeout: 30000 });
  const cle = (await p.textContent("#kit-cle")).trim();
  const etat = await p.evaluate(() => { const s = window.PJ3.synthese(); const v = {}; for (const f of window.PJ3.etat().fiches) { const as = s.anomalies.filter((a) => a.ficheId === f.id && a.niveau !== "info"); v[f.id] = as.some((a) => a.etat === "rouge" || (a.certain && a.montantC)) ? "rouge" : as.length ? "orange" : "vert"; } return { n: window.PJ3.etat().fiches.length, ids: window.PJ3.etat().fiches.map((f) => f.id).sort(), verdicts: v }; });
  return { ctx, p, req, cle, ...etat };
}
if (PHASE === "creer") {
  // compte A : 3 fiches (S1 : 2 missions, juste ; S4 : IFM absente 🟠 ; S5 : IFM à 5 % 🔴) ; compte B : 2 fiches (S2 : 1 mission sur 2 mois)
  const A = await creer(["S1", "S4", "S5"]);
  await A.p.evaluate(() => document.querySelector("#compte").scrollIntoView({ block: "start" })); await A.p.evaluate(() => window.scrollBy(0, -70));
  await A.p.screenshot({ path: SHOTS + "c1-compte-cree-kit-de-recuperation.png" });
  const B = await creer(["S2"]);
  t(A.n === 3 && B.n === 2, `fiches : A ${A.n} (attendu 3), B ${B.n} (attendu 2)`);
  t(new Set(Object.values(A.verdicts)).size === 3, "A a des fiches des 3 couleurs : " + Object.values(A.verdicts).join(", "));
  t(/^PJ1-/.test(A.cle) && /^PJ1-/.test(B.cle) && A.cle !== B.cle, "2 clés de récupération différentes");
  const externes = [...A.req, ...B.req].filter((u) => !u.startsWith(BASE) && !u.startsWith("data:") && !u.startsWith("blob:"));
  t(externes.every((u) => u.startsWith(API_COMPTES)), "seules requêtes externes : le service de comptes (" + [...new Set(externes.map((u) => new URL(u).host))].join(",") + ")");
  t(!externes.some((u) => /workers\.dev\/lire/.test(u)), "aucune lecture IA (PDF texte)");
  await A.ctx.close(); await B.ctx.close();
  // isolement : chaque jeton ne voit que ses propres éléments, chaque clé ne déchiffre que les siens
  const kA = await deriver(decoderCle(A.cle)), kB = await deriver(decoderCle(B.cle));
  const sA = await appel("/session", { method: "POST", corps: { id: kA.id, auth: kA.auth } }), sB = await appel("/session", { method: "POST", corps: { id: kB.id, auth: kB.auth } });
  t(sA.status === 200 && sB.status === 200, `connexions directes : ${sA.status} ${sB.status}`);
  const eA = (await appel("/elements", { jeton: sA.data.jeton })).data.elements || [], eB = (await appel("/elements", { jeton: sB.data.jeton })).data.elements || [];
  t(eA.length === A.n + 1 && eB.length === B.n + 1, `éléments en ligne : A ${eA.length} (attendu ${A.n + 1} = fiches + réglages), B ${eB.length} (attendu ${B.n + 1})`);
  const clesA = new Set(eA.map((e) => e.cle)); t(!eB.some((e) => clesA.has(e.cle)), "aucun élément commun entre A et B");
  let dA = 0, croise = 0; for (const e of eA) { try { await dechiffrer(kA, e); dA++; } catch {} try { await dechiffrer(kB, e); croise++; } catch {} }
  t(dA === eA.length && croise === 0, `A déchiffre ses ${dA}/${eA.length} éléments ; la clé de B en déchiffre ${croise}`);
  const mauvais = await appel("/session", { method: "POST", corps: { id: kA.id, auth: kB.auth } }); t(mauvais.status === 401, "clé de B sur le compte A : refusé (" + mauvais.status + ")");
  t((await appel("/elements", { jeton: "0".repeat(64) })).status === 401, "jeton inventé : refusé");
  const sansOrigine = await fetch(API_COMPTES + "/elements"); t(sansOrigine.status === 403, "appel hors de l'appli (sans origine) : refusé (" + sansOrigine.status + ")");
  const vues = []; for (const e of eA) { const o = await dechiffrer(kA, e); if (o.type === "fiche") vues.push([o.item.id, o.verdict]); }
  t(vues.length === A.n && vues.every(([id, v]) => A.verdicts[id] === v), "chaque fiche est gardée avec sa couleur : " + vues.map((x) => x[1]).join(", "));
  // nouveau navigateur, vide : ouvrir le compte A avec la clé, retrouver l'historique et les couleurs
  const C = await nav();
  t((await C.p.evaluate(() => window.PJ3.etat().fiches.length)) === 0, "nouveau navigateur : aucune fiche au départ");
  await C.p.click("#compte-ouvrir summary"); await C.p.fill("#compte-cle", A.cle.toLowerCase().replace(/-/g, " ")); await C.p.click("#b-ouvrir-compte");
  await C.p.waitForFunction(() => /Compte ouvert/.test(document.querySelector("#compte-info")?.textContent || ""), null, { timeout: 30000 }).catch(async (e) => { console.log("info:", await C.p.textContent("#compte-info").catch(() => "?")); throw e; });
  const etC = await C.p.evaluate(() => ({ n: window.PJ3.etat().fiches.length, ids: window.PJ3.etat().fiches.map((f) => f.id).sort(), mission: window.PJ3.synthese().missions.length, tickets: document.querySelectorAll(".ticket").length }));
  const verdictsUI = await C.p.$$eval("ul.fiches .f-verdict", (l) => l.map((x) => x.textContent.trim()));
  t(etC.n === A.n && JSON.stringify(etC.ids) === JSON.stringify(A.ids), `historique retrouvé : ${etC.n}/${A.n} fiches, mêmes identifiants`);
  t(etC.mission === 4 && etC.tickets >= 1, `calcul par mission (${etC.mission} missions) et ticket de caisse (${etC.tickets}) refaits sur le nouveau navigateur`);
  t(verdictsUI.length === A.n, "couleur affichée pour chaque fiche : " + verdictsUI.join(" "));
  await C.p.evaluate(() => { document.querySelector("details.carte summary")?.click(); });
  await C.p.evaluate(() => { const dts = [...document.querySelectorAll("details.carte")].find((x) => /Toutes mes fiches/.test(x.textContent)); if (dts) { dts.open = true; } document.querySelector("#compte").scrollIntoView({ block: "start" }); window.scrollBy(0, -70); });
  t(!/null|undefined/.test(await C.p.locator("#compte").innerText()), "carte compte : aucun texte parasite (null/undefined)");
  await C.p.screenshot({ path: SHOTS + "c2-autre-navigateur-compte-retrouve.png" });
  await C.ctx.close();
  // limite de débit : essais de connexion répétés avec une mauvaise clé
  const idEssai = [...crypto.getRandomValues(new Uint8Array(32))].map((x) => x.toString(16).padStart(2, "0")).join(""); const statuts = []; for (let i = 0; i < 12; i++) statuts.push((await appel("/session", { method: "POST", corps: { id: idEssai, auth: "f".repeat(64) } })).status);
  t(statuts.includes(429), `limite de débit : ${statuts.filter((s) => s === 429).length}/12 essais bloqués (429) — ${statuts.join(",")}`);
  fs.writeFileSync(ETAT, JSON.stringify({ A: { cle: A.cle, id: kA.id, n: A.n }, B: { cle: B.cle, id: kB.id, n: B.n } }));
}
if (PHASE === "supprimer") {
  const E = JSON.parse(fs.readFileSync(ETAT, "utf8"));
  const D = await nav();
  await D.p.click("#compte-ouvrir summary"); await D.p.fill("#compte-cle", E.A.cle); await D.p.click("#b-ouvrir-compte");
  await D.p.waitForFunction(() => /Compte ouvert/.test(document.querySelector("#compte-info")?.textContent || ""), null, { timeout: 30000 });
  await D.p.click("#b-suppr-compte");
  await D.p.waitForFunction(() => /Compte supprimé/.test(document.querySelector("#compte-info")?.textContent || ""), null, { timeout: 30000 });
  t(true, "suppression depuis l'appli : « Compte supprimé »");
  t((await D.p.evaluate(() => window.PJ3.etat().fiches.length)) === E.A.n, "ce navigateur garde sa copie locale après suppression du compte");
  await D.ctx.close();
  const kA = await deriver(decoderCle(E.A.cle)), kB = await deriver(decoderCle(E.B.cle));
  const sA = await appel("/session", { method: "POST", corps: { id: kA.id, auth: kA.auth } }); t(sA.status === 401, "compte A supprimé : la clé ne rouvre plus rien (" + sA.status + ")");
  const sB = await appel("/session", { method: "POST", corps: { id: kB.id, auth: kB.auth } }); const eB = sB.status === 200 ? (await appel("/elements", { jeton: sB.data.jeton })).data.elements || [] : [];
  t(sB.status === 200 && eB.length === E.B.n + 1, `compte B intact : ${eB.length} éléments`);
}
await b.close();
console.log(JSON.stringify({ phase: PHASE, ok: ok.length, ko }, null, 1)); for (const m of ok) console.log("✓", m);
console.log(ko.length ? `ÉCHEC : ${ko.length} échec(s)` : `PROUVÉ : ${ok.length} contrôles, 0 échec`); if (ko.length) process.exit(1);
