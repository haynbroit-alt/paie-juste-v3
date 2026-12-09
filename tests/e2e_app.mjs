// Tests navigateur de l'appli v3 (/app) sur un petit écran Android, avec les vrais fichiers du lot synthétique.
// Le service de lecture photo est SIMULÉ ici (aucun appel IA) ; le parcours réel est dans tests/live_app.mjs.
import { createRequire } from "node:module";
import fs from "node:fs";
import { startServer } from "./server.mjs";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const srv = process.env.BASE_URL ? null : await startServer(0);
const BASE = process.env.BASE_URL || `http://127.0.0.1:${srv.address().port}`;
const API = "https://paie-juste-lecture.lasto.workers.dev/lire";
const LOT = new URL("./lot/fichiers/", import.meta.url).pathname;
const V = JSON.parse(fs.readFileSync(new URL("./lot/verite_lot.json", import.meta.url)));
const SHOTS = process.env.SHOTS ? new URL("../shots/", import.meta.url).pathname : null;
let pass = 0, fail = 0; const failures = [];
const ok = (name, cond, info = "") => { if (cond) pass++; else { fail++; failures.push(name + (info ? " : " + info : "")); } };
const browser = await chromium.launch();
const UA = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";
async function ouvrir({ api = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, userAgent: UA, locale: "fr-FR", timezoneId: "Europe/Paris", hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const logs = { errors: [], externes: [], posts: 0 };
  p.on("console", (m) => { if (m.type() === "error") logs.errors.push(m.text()); });
  p.on("pageerror", (e) => logs.errors.push("pageerror " + e.message));
  p.on("request", (r) => { const u = r.url(); if (!u.startsWith(BASE) && !u.startsWith("data:") && !u.startsWith("blob:")) logs.externes.push(u); });
  if (api) await p.route(API, async (route) => { logs.posts++; const r = await api(JSON.parse(route.request().postData() || "{}"), logs.posts); await route.fulfill({ status: r.status, contentType: "application/json", headers: { "Access-Control-Allow-Origin": BASE }, body: JSON.stringify(r.body) }); });
  await p.goto(BASE + "/app", { waitUntil: "networkidle" });
  return { ctx, p, logs };
}
const shot = async (p, nom, full = false) => { if (SHOTS) await p.screenshot({ path: SHOTS + nom + ".png", fullPage: full }); };
const fiche = (o = {}) => ({ est_fiche_de_paie: true, lisible: true, mois: 12, annee: 2025, type_contrat: "interim", cadre: false, alsace_moselle: false, heures_base: 35, taux_horaire: 12.8, salaire_base: 448, hs25_heures: null, hs25_montant: null, hs50_heures: null, hs50_montant: null, hc10_heures: null, hc10_montant: null, hc25_heures: null, hc25_montant: null, primes: null, absences: null, indemnite_fin: 44.8, indemnite_conges: 49.28, brut: 542.08, mutuelle: null, net_avant_impot: 433.6, taux_pas: null, net_paye: 433.6, ...o });

// 1) Aujourd'hui : un geste, chrono, pause, compteur, correction scellée
{
  const { ctx, p, logs } = await ouvrir();
  ok("titre", /pointer ses heures/.test(await p.title()));
  ok("un seul h1 visible", (await p.locator("h1:visible").count()) === 1);
  ok("4 onglets en bas", (await p.locator(".onglets button").count()) === 4);
  await shot(p, "v3-1-aujourdhui");
  await p.click('[data-h="7.5"]');
  ok("un geste : 7 h 30 noté", /7 h 30/.test(await p.textContent("#jour-info")));
  ok("journal scellé (1 sceau)", /Protégé · 1/.test(await p.textContent("#sceau-txt")));
  await p.click("#b-go"); ok("chrono en cours", await p.locator("#b-stop").isVisible());
  await p.click("#b-stop"); ok("pause proposée", await p.locator("#pause").isVisible());
  await p.click('[data-pause="30"]');
  const n = await p.evaluate(() => window.PJ3.etat().journal.length);
  ok("3 saisies scellées (geste, chrono, pause)", n === 3, String(n));
  await p.click("#sceau"); ok("vérification du sceau", /3 sceaux intacts/.test(await p.textContent("#sceau-txt")));
  // altération → détectée
  const casse = await p.evaluate(async () => { const s = await import("/js/v3/store.js"); const d = s.charger(); d.journal[0].minutes = 600; const v = await s.verifier(d); return v.ok; });
  ok("journal altéré : détecté", casse === false);
  // pointages d'un mois (import d'une sauvegarde) + contrat → compteur en euros
  const sauvegarde = await p.evaluate(async (V) => { const st = await import("/js/v3/store.js"); const d = { contrat: V.contrat, fiches: [], journal: [], attente: [] }; for (const x of V.pointages) await st.sceller(d, { type: "journee", ...x, mode: "chrono" }); return st.exporter(d); }, V);
  fs.writeFileSync("/tmp/pj3-sauvegarde.json", sauvegarde);
  await p.click('.onglets [data-onglet="reclamer"]');
  await p.setInputFiles("#f-import", "/tmp/pj3-sauvegarde.json");
  await p.waitForFunction(() => /Restauré/.test(document.querySelector("#donnees-info").textContent));
  ok("restauration : scellement intact", /scellement intact/.test(await p.textContent("#donnees-info")));
  ok("aucune requête externe", logs.externes.length === 0, logs.externes.join(","));
  ok("aucune erreur console (1)", logs.errors.length === 0, logs.errors.join(" | "));
  await ctx.close();
}
// 2) Lot : 1 PDF de 86 pages + 7 PDF + ZIP de 8 photos ; photos simulées : 3 lues puis quota atteint → « attendent demain »
{
  const { ctx, p, logs } = await ouvrir({ api: (corps, n) => n <= 3 ? { status: 200, body: { ok: true, fiche: fiche({ taux_horaire: 12.8 }), doutes: [], modele: "@cf/qwen/qwen3.8-27b", appels: [{ modele: "q", neurones: 150 }], quota: { photos_restantes: 10 } } } : { status: 429, body: { erreur: "quota_ia" } } });
  await p.setInputFiles("#f-import", "/tmp/pj3-sauvegarde.json").catch(() => {});
  await p.evaluate((s) => { localStorage.setItem("paie-juste-v3", JSON.stringify({ ...JSON.parse(s), app: undefined })); }, fs.readFileSync("/tmp/pj3-sauvegarde.json", "utf8"));
  await p.reload({ waitUntil: "networkidle" });
  await shot(p, "v3-2-compteur-mois", true);
  await p.click('.onglets [data-onglet="fiches"]');
  await shot(p, "v3-3-fiches-vide");
  const fichiers = fs.readdirSync(LOT).filter((f) => f !== "contrat.pdf").map((f) => LOT + f);
  const t0 = Date.now();
  await p.setInputFiles("#f-lot", fichiers);
  await p.waitForSelector(".verdict", { timeout: 120000 });
  const ms = Date.now() - t0;
  const st = await p.evaluate(() => ({ lot: window.PJ3.etat().lot, n: window.PJ3.etat().fiches.length, attente: window.PJ3.etat().attente.length, s: window.PJ3.synthese() }));
  ok("93 fiches PDF + 3 photos lues", st.n === 96, String(st.n));
  ok("5 photos attendent demain", st.attente === 5, String(st.attente));
  ok("message « attendent le quota de demain »", /attendent le quota de demain/.test(await p.textContent("#attente")));
  ok("verdict avec montant", /Il vous manque peut-être/.test(await p.textContent(".verdict")));
  ok("frise mois par mois (24 mois)", (await p.locator(".frise .mois").count()) === 24, String(await p.locator(".frise .mois").count()));
  ok("le plus grave d'abord : pointage en tête", /pointé/.test(await p.locator(".anos .ano").first().textContent()) || /SMIC/.test(await p.locator(".anos .ano").first().textContent()));
  ok("source officielle sous chaque point", (await p.locator(".anos .ano details a").count()) >= 15);
  ok("PDF lus sans réseau : 3 appels photo seulement + 1 refus", logs.posts === 4, String(logs.posts));
  ok("durée du lot < 60 s", ms < 60000, String(ms));
  await shot(p, "v3-4-synthese");
  await p.evaluate(() => document.querySelectorAll("details.plus").forEach((x) => (x.open = true))); // frise rangée dans « Plus de détails »
  await p.locator(".frise").scrollIntoViewIfNeeded(); await shot(p, "v3-5-frise");
  await p.locator(".frise .mois.rouge, .frise .mois.orange").first().click();
  ok("détail d'un mois", (await p.locator("#detail-mois .ano").count()) >= 1);
  await shot(p, "v3-4b-synthese-page", true);
  // relire les mêmes fichiers : rien n'est relu, les photos en attente sont retentées
  const avant = logs.posts;
  await p.setInputFiles("#f-lot", fichiers.filter((f) => f.endsWith(".pdf")));
  await p.waitForFunction(() => /déjà lues/.test(document.querySelector("#prog-titre").textContent), null, { timeout: 60000 });
  ok("pages déjà lues : pas relues", (await p.evaluate(() => window.PJ3.etat().fiches.length)) === 96 && logs.posts === avant);
  // contrat par questions
  await p.click('.onglets [data-onglet="contrat"]');
  ok("contrat pré-rempli depuis la sauvegarde", (await p.inputValue("#c-taux")) === "13,80");
  await shot(p, "v3-6-contrat", false);
  await p.fill("#c-taux", "abc"); await p.click("#b-contrat"); ok("contrat : taux invalide refusé", /nombre/.test(await p.textContent("#contrat-info")));
  await p.fill("#c-taux", "13,80"); await p.click("#b-contrat"); ok("contrat enregistré", /Contrat enregistré/.test(await p.textContent("#contrat-info")));
  // contrat en PDF : lu sur l'appareil
  await p.evaluate(() => { const d = window.PJ3.etat(); d.contrat = null; localStorage.setItem("paie-juste-v3", JSON.stringify(d)); window.PJ3.recharger(); });
  await p.fill("#c-taux", ""); await p.setInputFiles("#f-contrat", LOT + "contrat.pdf");
  await p.waitForFunction(() => /J'ai rempli|pas pu/.test(document.querySelector("#contrat-info").textContent), null, { timeout: 30000 });
  ok("contrat PDF : taux lu 13,80", (await p.inputValue("#c-taux")) === "13,80", await p.inputValue("#c-taux"));
  ok("contrat PDF : 35 h lues", (await p.inputValue("#c-hebdo")) === "35");
  ok("contrat PDF : début 2026-01-05", (await p.inputValue("#c-debut")) === "2026-01-05");
  ok("contrat PDF : CDI", (await p.getAttribute('[data-type="cdi"]', "aria-pressed")) === "true");
  await p.click("#b-contrat");
  ok("contrat PDF : employeur nettoyé", (await p.evaluate(() => window.PJ3.etat().contrat.employeur)) === "ATELIER FICTIF DUPONT");
  ok("contrat PDF : même total qu'avec le contrat saisi", Math.abs((await p.evaluate(() => window.PJ3.synthese().total.certainC)) - st.s.total.certainC) < 1);
  // réclamer : lettres
  await p.click('.onglets [data-onglet="reclamer"]');
  const l1 = await p.inputValue("#lettre");
  ok("lettre polie avec lignes et total", /demande de régularisation/.test(l1) && /ATELIER FICTIF DUPONT/.test(l1) && /Total estimé/.test(l1));
  await shot(p, "v3-7-reclamer");
  await p.click('[data-l="releve"]'); const rel = await p.inputValue("#lettre");
  ok("relevé scellé : empreinte et jurisprudence", /Empreinte finale/.test(rel) && /18-10\.919/.test(rel) && /2026-11-12/.test(rel));
  await shot(p, "v3-8-releve");
  await p.click('[data-l="ferme"]'); ok("lettre ferme : L3245-1", /L3245-1/.test(await p.inputValue("#lettre")));
  await p.click('[data-l="rgpd"]'); ok("demande RGPD", /article 15 du RGPD/.test(await p.inputValue("#lettre")));
  // cibles tactiles et débordement
  const petits = await p.evaluate(() => [...document.querySelectorAll("button, label.b, label.b-geant, input, summary")].filter((e) => e.offsetParent !== null).map((e) => { const r = e.getBoundingClientRect(); return [e.textContent.trim().slice(0, 20) || e.id, Math.round(r.height)]; }).filter((x) => x[1] < 44));
  ok("cibles tactiles ≥ 44 px", petits.length === 0, JSON.stringify(petits));
  ok("pas de débordement horizontal", await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  ok("seules requêtes externes : service photo", logs.externes.every((u) => u.startsWith(API)), logs.externes.join(","));
  ok("aucune erreur console (2) hors 429 simulé", logs.errors.filter((e) => !/429/.test(e)).length === 0, logs.errors.join(" | "));
  fs.writeFileSync("/tmp/pj3-synthese.json", JSON.stringify(st.s.total));
  // « Ce que j'ai touché » ligne par ligne, puis retirer une fiche
  await p.click('.onglets [data-onglet="fiches"]');
  // une carte par fiche (mois, brut, net, ce qui manque) ; le détail est fermé au départ
  ok("une carte simple par fiche, détail fermé", (await p.locator(".carte-fiche").count()) >= 1 && (await p.locator(".carte-fiche .cf-detail[open]").count()) === 0);
  await p.locator(".carte-fiche .cf-detail > summary").first().click();
  const det = await p.locator(".carte-fiche .cf-detail[open]").first().textContent();
  ok("détail ligne par ligne d'une fiche (ticket de caisse)", /Ticket de paie/.test(det) && /TOTAL BRUT/.test(det) && /NET À PAYER/.test(det) && (await p.locator(".carte-fiche .cf-detail[open] .ticket").count()) >= 1, det.slice(0, 160));
  await p.locator(".carte-fiche .cf-detail[open]").first().scrollIntoViewIfNeeded(); await shot(p, "v3-9-detail-fiche");
  p.once("dialog", (dl) => dl.accept());
  const nAvant = await p.evaluate(() => window.PJ3.etat().fiches.length);
  await p.locator(".carte-fiche .cf-detail[open] button", { hasText: "Retirer cette fiche" }).first().click();
  ok("retirer une fiche", (await p.evaluate(() => window.PJ3.etat().fiches.length)) === nAvant - 1);
  await ctx.close();
}
// 3) compteur de la semaine en cours : 5 journées de 8 h 20 → heures en plus en euros
{
  const { ctx, p } = await ouvrir();
  await p.evaluate(async () => {
    const st = await import("/js/v3/store.js"); const d = st.charger(); d.contrat = { type: "cdi", taux: 13.8, hebdo: 35, debut: "2026-01-05" };
    const t = new Date(); const lun = new Date(t); lun.setDate(t.getDate() - ((t.getDay() + 6) % 7));
    for (let i = 0; i < 5; i++) { const j = new Date(lun); j.setDate(lun.getDate() + i); if (j > t) break; const k = `${j.getFullYear()}-${String(j.getMonth() + 1).padStart(2, "0")}-${String(j.getDate()).padStart(2, "0")}`; await st.sceller(d, { type: "journee", jour: k, debut: "07:30", fin: "16:20", pauseMin: 30, mode: "chrono" }); }
  });
  await p.reload({ waitUntil: "networkidle" });
  const c = await p.textContent("#compteur");
  ok("compteur : semaine en cours et euros à retrouver", /Cette semaine : 41 h 40/.test(c) && /brut à retrouver/.test(c), c);
  await p.locator("#compteur").scrollIntoViewIfNeeded(); await shot(p, "v3-2-compteur");
  const hab = await p.locator("#b-habitude");
  ok("« Comme d'habitude » proposé avec les heures de la veille", (await hab.isVisible()) && /7 h 30 → 16 h 20, pause 30 min/.test(await hab.textContent()), await hab.textContent());
  await p.locator("#chrono").scrollIntoViewIfNeeded(); await shot(p, "v3-1b-habitude");
  await hab.click();
  ok("comme d'habitude : journée notée et scellée", /comme d'habitude : 8 h 20/.test(await p.textContent("#jour-info")) && !(await hab.isVisible()), await p.textContent("#jour-info"));
  await ctx.close();
}
console.log(`${pass} réussis, ${fail} échoués`); for (const f of failures) console.log("ÉCHEC", f);
await browser.close(); srv?.close(); process.exit(fail ? 1 : 0);
