// Lecture RÉELLE des 8 photos (ZIP) par Workers AI, sur l'aperçu déployé. Mesure : champs justes, anomalies plantées, neurones.
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const BASE = process.env.BASE_URL || "https://v3.paie-juste.pages.dev";
const SANTE = "https://paie-juste-lecture.lasto.workers.dev/sante";
const V = JSON.parse(fs.readFileSync(new URL("./lot/verite_lot.json", import.meta.url)));
const avant = await (await fetch(SANTE)).json();
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const p = await ctx.newPage(); const posts = [];
p.on("response", async (r) => { if (r.url().endsWith("/lire")) { let b = null; try { b = await r.json(); } catch {} posts.push({ status: r.status(), neurones: b?.neurones ?? b?.usage?.neurones ?? null, modele: b?.modele ?? null, quota: b?.quota ?? null }); } });
await p.goto(BASE + "/app#fiches", { waitUntil: "networkidle" });
const t0 = Date.now();
await p.setInputFiles("#f-lot", new URL("./lot/fichiers/photos-decembre-2025.zip", import.meta.url).pathname);
await p.waitForFunction(() => /C'est lu|attendent|quota/.test(document.querySelector("#prog-titre")?.textContent || "") && !document.querySelector("#prog-titre").textContent.includes("Je lis"), null, { timeout: 600000 });
await p.waitForTimeout(1500);
const ms = Date.now() - t0;
const etat = await p.evaluate(() => ({ fiches: window.PJ3.etat().fiches, attente: window.PJ3.etat().attente?.length || 0, s: window.PJ3.synthese() }));
if (process.env.SHOTS) { await p.locator(".verdict").scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: new URL("../shots/v3-10-photos-ia.png", import.meta.url).pathname }); }
fs.writeFileSync("/tmp/pj3-photos-etat.json", JSON.stringify({ fiches: etat.fiches.map((f) => ({ id: f.id, lu: f.lu, fiche: f.fiche, doutes: f.doutes })), anos: etat.s.anomalies }));
await browser.close();
const apres = await (await fetch(SANTE)).json();
// comparaison champ par champ
const photos = V.fiches.filter((f) => f.photo);
// vérité : montants en centimes, heures et taux tels quels
const champs = [["brut", "brut", 100], ["net_avant_impot", "net_avant_impot", 100], ["heures_base", "heures_base", 1], ["taux", "taux_horaire", 1], ["hs25", "hs25_heures", 1], ["salaire_base", "salaire_base", 100], ["fin", "indemnite_fin", 100], ["iccp", "indemnite_conges", 100]];
let justes = 0, total = 0; const ecarts = [], appariees = [];
for (const v of photos) {
  const [a, m] = v.periode.split("-").map(Number);
  const f = etat.fiches.find((x) => x.lu === "ia" && x.fiche.annee === a && x.fiche.mois === m && Math.abs((x.fiche.brut || 0) - v.brut / 100) < 1);
  if (!f) { ecarts.push(`${v.ref} non retrouvée`); continue; }
  appariees.push({ ref: v.ref, id: f.id, erreur: v.erreur });
  for (const [k, kk, div] of champs) { const e = (v[k] || 0) / div; total++; const g = f.fiche[kk] || 0; if (Math.abs(g - e) < 0.006) justes++; else ecarts.push(`${v.ref} ${kk}: lu ${g} attendu ${e}`); }
}
const ATT = { hs10: "hs_majoration", sous_smic: "smic" };
const anos = etat.s.anomalies;
const plantes = appariees.filter((x) => x.erreur).map((x) => ({ ref: x.ref, erreur: x.erreur, trouve: anos.some((a) => a.ficheId === x.id && a.code === ATT[x.erreur]) }));
const fausses = appariees.filter((x) => !x.erreur).flatMap((x) => anos.filter((a) => a.ficheId === x.id && a.montantC && a.niveau !== "info").map((a) => `${x.ref} ${a.code}`));
const res = { photos: photos.length, lues_ia: etat.fiches.filter((f) => f.lu === "ia").length, en_attente: etat.attente, appels: posts.length, statuts: posts.map((x) => x.status), modeles: [...new Set(posts.map((x) => x.modele).filter(Boolean))],
  neurones_par_reponses: posts.reduce((s, x) => s + (x.neurones || 0), 0), neurones_compteur_worker: (apres.quota?.neurones_jour ?? 0) - (avant.quota?.neurones_jour ?? 0), quota_avant: avant.quota, quota_apres: apres.quota,
  champs_justes: `${justes}/${total}`, ecarts, anomalies_plantees: plantes, fausses_alertes: fausses, duree_s: Math.round(ms / 1000) };
fs.writeFileSync(new URL("./lot/mesure-photos-ia.json", import.meta.url), JSON.stringify(res, null, 1));
console.log(JSON.stringify(res, null, 1));
