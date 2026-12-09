// Tests navigateur du mode facile (/facile) sur un petit écran Android. Le service de lecture est simulé (aucun appel IA).
import { createRequire } from "node:module";
import fs from "node:fs";
import { startServer } from "./server.mjs";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const srv = process.env.BASE_URL ? null : await startServer(0);
const BASE = process.env.BASE_URL || `http://127.0.0.1:${srv.address().port}`;
const API = "https://paie-juste-lecture.lasto.workers.dev/lire";
const V = JSON.parse(fs.readFileSync(new URL("./fiches/verite.json", import.meta.url)));
const fiche = (id, extra = {}) => ({ est_fiche_de_paie: true, lisible: true, type_contrat: null, cadre: false, alsace_moselle: false, ...V.find((o) => o.id === id).verite, ...extra });
let pass = 0, fail = 0; const failures = [];
const ok = (name, cond, info = "") => { if (cond) pass++; else { fail++; failures.push(name + (info ? " : " + info : "")); } };
const browser = await chromium.launch();
const UA = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";

async function ouvrir({ reponse = null, statut = 200, lang = "", vp = { width: 360, height: 740 } } = {}) {
  const ctx = await browser.newContext({ viewport: vp, userAgent: UA, locale: "fr-FR", hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => {
    window.__voix = []; window.__vib = [];
    const fake = { speaking: false, cancel() {}, getVoices: () => [], speak(u) { window.__voix.push({ t: u.text, lang: u.lang, rate: u.rate }); }, onvoiceschanged: null };
    Object.defineProperty(window, "speechSynthesis", { value: fake, configurable: true });
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    navigator.vibrate = (p) => { window.__vib.push(p); return true; };
  });
  const p = await ctx.newPage();
  const logs = { errors: [], externes: [], corps: [] };
  p.on("console", (m) => { if (m.type() === "error") logs.errors.push(m.text()); });
  p.on("pageerror", (e) => logs.errors.push("pageerror " + e.message));
  p.on("request", (r) => { const u = r.url(); if (!u.startsWith(BASE) && !u.startsWith("data:") && !u.startsWith("blob:")) logs.externes.push(u); });
  await p.route(API, async (route) => {
    if (route.request().method() === "POST") logs.corps.push(route.request().postData());
    await route.fulfill({ status: statut, contentType: "application/json", headers: { "Access-Control-Allow-Origin": BASE }, body: JSON.stringify(reponse ?? { erreur: "x" }) });
  });
  await p.goto(BASE + "/facile" + (lang ? "?lang=" + lang : ""), { waitUntil: "networkidle" });
  return { ctx, p, logs };
}
const photo = async (p, id = "f3") => { await p.setInputFiles("#f-galerie", new URL(`./fiches/${id}-photo.jpg`, import.meta.url).pathname); };
async function repondreTout(p, { type = "cdi", enPlus = null, max = 30 } = {}) {
  for (let k = 0; k < max; k++) {
    await p.waitForTimeout(60);
    if (await p.locator(".resultat").count()) return true;
    if (await p.locator("[data-type]").count()) { await p.click(`[data-type="${type}"]:not(#b-jsp)`); continue; }
    const h = (await p.textContent("h1")) || "";
    if (/PAS écrites|NOT written|ساعات غير مكتوبة|NO están/.test(h)) { if (enPlus) { await p.click("#b-oui"); for (let i = 1; i < enPlus; i++) await p.click("#plus"); await p.click("#b-ok"); } else await p.click("#b-non"); continue; }
    if (await p.locator("#b-oui").count()) { await p.click("#b-oui"); continue; }
    if (await p.locator("#b-ok").count()) { await p.click("#b-ok"); continue; }
  }
  return false;
}

// 1) accueil : gros bouton, voix, accessibilité de base
{
  const { ctx, p, logs } = await ouvrir();
  ok("titre de page facile", /photo et la voix/.test(await p.title()));
  ok("un seul h1", (await p.locator("h1").count()) === 1);
  const geant = await p.locator("label[for=f-photo]").boundingBox();
  ok("bouton photo géant (≥ 120 px de haut, pleine largeur)", geant && geant.height >= 120 && geant.width >= 300, JSON.stringify(geant));
  ok("input photo : appareil photo arrière", (await p.getAttribute("#f-photo", "capture")) === "environment" && (await p.getAttribute("#f-photo", "accept")) === "image/*");
  const petits = await p.$$eval("button, label.btn, a", (els) => els.filter((e) => e.offsetParent !== null).map((e) => { const r = e.getBoundingClientRect(); return [e.textContent.trim().slice(0, 30), Math.round(r.height), Math.round(r.width)]; }).filter(([, h, w]) => h < 44 || w < 44));
  ok("toutes les cibles tactiles ≥ 44 px", petits.length === 0, JSON.stringify(petits));
  const pt = await p.$$eval("main p, main span, main label, main button", (els) => els.filter((e) => e.offsetParent !== null && e.textContent.trim() && !e.closest(".sr-only")).map((e) => parseFloat(getComputedStyle(e).fontSize)).reduce((a, b) => Math.min(a, b), 99));
  ok("texte ≥ 17 px partout", pt >= 17, String(pt));
  ok("pas de défilement horizontal à 360 px", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  // contraste WCAG AA des boutons (texte / fond)
  const contrastes = await p.$$eval(".btn, .langues button, .bascule", (els) => {
    const rgb = (s) => s.match(/[\d.]+/g).slice(0, 3).map(Number);
    const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    return els.filter((e) => e.offsetParent !== null).map((e) => { const cs = getComputedStyle(e); const a = lum(rgb(cs.color)), b = lum(rgb(cs.backgroundColor)); return [e.textContent.trim().slice(0, 20), +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2)]; });
  });
  ok("contraste des boutons ≥ 4,5:1", contrastes.every(([, c]) => c >= 4.5), JSON.stringify(contrastes));
  await p.click("#ecouter");
  const v0 = await p.evaluate(() => window.__voix.at(-1));
  ok("Réécouter lit le guide vocal (couleur + forme + icône + position)", v0 && /bouton bleu/.test(v0.t) && /rond/.test(v0.t) && /appareil photo/.test(v0.t) && /en haut/.test(v0.t), JSON.stringify(v0));
  ok("voix française lente (fr-FR, débit 0,85)", v0 && v0.lang === "fr-FR" && v0.rate === 0.85);
  ok("barre Réécouter toujours visible (fixe en bas)", await p.evaluate(() => { const b = document.querySelector(".barre"); const r = b.getBoundingClientRect(); return getComputedStyle(b).position === "fixed" && r.bottom <= innerHeight + 1; }));
  ok("aucune erreur console à l'accueil", logs.errors.length === 0, logs.errors.join(" | "));
  ok("aucune requête externe à l'accueil", logs.externes.length === 0, logs.externes.join(" "));
  const r = await p.request.get(BASE + "/facile");
  const csp = r.headers()["content-security-policy"] || "";
  ok("CSP /facile : connexion au seul service de lecture", /connect-src https:\/\/paie-juste-lecture\.lasto\.workers\.dev;/.test(csp) && !/connect-src[^;]*\*/.test(csp), csp);
  ok("CSP /facile : pas de unsafe-inline", !/unsafe-inline/.test(csp));
  ok("micro autorisé seulement sur /facile", /microphone=\(self\)/.test(r.headers()["permissions-policy"] || ""));
  await ctx.close();
}

// 2) fiche f3 (heures sup payées +10 %) : orange, 12,60 € brut, lettre
{
  const { ctx, p, logs } = await ouvrir({ reponse: { ok: true, fiche: fiche("f3"), doutes: [] } });
  await photo(p, "f3");
  await p.waitForSelector("#b-oui", { timeout: 10000 });
  const corps = JSON.parse(logs.corps[0] || "{}");
  ok("photo envoyée en JPEG base64, réduite (≤ 1 Mo)", corps.type === "image/jpeg" && corps.image && corps.image.length < 1_400_000 && !/^data:/.test(corps.image), String(corps.image?.length));
  ok("1re question : mois de la fiche, gros chiffres", /octobre 2026/.test(await p.textContent("h1")));
  const voixQ = await p.evaluate(() => window.__voix.at(-1)?.t || "");
  ok("la voix nomme la couleur, la forme et l'icône des boutons Oui/Non", /bouton vert, rond, OUI/.test(voixQ) && /rouge, carré, NON/.test(voixQ) && /coche/.test(voixQ) && /croix/.test(voixQ), voixQ);
  const fin = await repondreTout(p);
  ok("arrive au résultat", fin);
  ok("résultat orange plein écran", await p.locator(".resultat.orange").count() === 1);
  const h = await p.textContent("h1");
  ok("titre « Il manque peut-être … »", /Il manque peut-être/.test(h), h);
  ok("feu tricolore : lampe orange allumée (triangle)", await p.locator(".l-orange.on").count() === 1 && await p.locator(".l-vert.on, .l-rouge.on").count() === 0);
  ok("raison : heures sup pas assez payées, 12,60 €", /12,60/.test(await p.textContent(".raisons")));
  ok("fiche redessinée : ligne heures en plus en « manque »", /manque 12,60/.test(await p.textContent(".fiche-dessin .l.manque")));
  ok("vibration et son au résultat", (await p.evaluate(() => JSON.stringify(window.__vib))) === "[[160,100,160]]");
  const vr = await p.evaluate(() => window.__voix.at(-1)?.t || "");
  ok("résultat lu à voix haute + consigne bouton jaune carré", /Il manque peut-être/.test(vr) && /jaune, carré/.test(vr), vr);
  await p.click("#b-lettre");
  const lettre = await p.inputValue("#lettre");
  ok("lettre en français avec montant et article", /12,60/.test(lettre) && /L3121-36/.test(lettre) && /Madame, Monsieur/.test(lettre));
  await p.click("#b-lire");
  ok("lettre lisible à voix haute (fr-FR)", await p.evaluate(() => { const v = window.__voix.at(-1); return v && /Objet/.test(v.t) && v.lang === "fr-FR"; }));
  ok("aucune erreur console (parcours f3)", logs.errors.length === 0, logs.errors.join(" | "));
  ok("seul appel externe : le service de lecture", logs.externes.every((u) => u === API), logs.externes.join(" "));
  await ctx.close();
}

// 3) f6 : sous le SMIC → rouge ; f5 : congés payés ; f1 : vert ; f1 + 5 h non payées
for (const [id, opts, niveau, motif] of [["f6", {}, "rouge", /SMIC/], ["f5", { type: "cdd" }, "orange", /congés payés/], ["f1", {}, "vert", /semble juste/], ["f1", { enPlus: 5 }, "rouge", /5 heures en plus/], ["f4", { type: "interim" }, "vert", /semble juste/], ["f7", {}, "vert", /semble juste/]]) {
  const { ctx, p } = await ouvrir({ reponse: { ok: true, fiche: fiche(id), doutes: [] } });
  await photo(p, id); await p.waitForSelector("#b-oui");
  await repondreTout(p, opts);
  const txt = await p.textContent("main");
  ok(`${id}${opts.enPlus ? " + heures" : ""} → ${niveau}`, (await p.locator(`.resultat.${niveau}`).count()) === 1 && motif.test(txt), (await p.getAttribute(".resultat", "class")) + " " + txt.slice(0, 200));
  if (id === "f1" && opts.enPlus) ok("f1 + 5 h : 78,19 € brut", /78,19/.test(txt));
  await ctx.close();
}

// 4) correction d'une valeur (NON → saisie) et doute signalé
{
  const { ctx, p } = await ouvrir({ reponse: { ok: true, fiche: fiche("f3", { taux_horaire: 41 }), doutes: ["salaire_base"] } });
  await photo(p, "f3"); await p.waitForSelector("#b-oui");
  await p.click("#b-oui"); await p.click('[data-type="cdi"]:not(#b-jsp)');
  ok("doute affiché sur le taux", (await p.locator(".doute").count()) === 1 && /41/.test(await p.textContent("h1")));
  await p.click("#b-non");
  ok("écran de saisie : clavier décimal", (await p.getAttribute("#v", "inputmode")) === "decimal");
  await p.fill("#v", "14,00"); await p.click("#b-ok");
  await repondreTout(p);
  ok("valeur corrigée utilisée (12,60 € manquent)", /12,60/.test(await p.textContent(".raisons")));
  // Retour depuis le résultat
  await ctx.close();
}

// 5) sans photo : questions et saisies
{
  const { ctx, p, logs } = await ouvrir();
  await p.click("#b-sans");
  const vals = { mois: "12", annee: "2026" };
  const nums = ["151,67", "12,51", "1897,39", "1897,39", "1500"];
  await p.selectOption("#v", vals.mois); await p.click("#b-ok");
  await p.selectOption("#v", vals.annee); await p.click("#b-ok");
  await p.click('[data-type="cdi"]:not(#b-jsp)');
  for (const n of nums) { await p.fill("#v", n); await p.click("#b-ok"); }
  await p.click("#b-non");
  ok("sans photo : résultat obtenu", (await p.locator(".resultat").count()) === 1);
  ok("sans photo : aucune requête externe", logs.externes.length === 0, logs.externes.join(" "));
  await ctx.close();
}

// 6) erreurs : quota, illisible, pas une fiche
for (const [rep, st, motif] of [[{ erreur: "quota_ip" }, 429, /très demandé/], [{ ok: true, fiche: { est_fiche_de_paie: true, lisible: false, brut: null, salaire_base: null }, doutes: ["image"] }, 200, /lire la photo/], [{ ok: true, fiche: { est_fiche_de_paie: false, lisible: true }, doutes: ["image"] }, 200, /pas une fiche de paie/], [{ erreur: "service_non_configure" }, 503, /pas encore ouverte/]]) {
  const { ctx, p } = await ouvrir({ reponse: rep, statut: st });
  await photo(p, "f1"); await p.waitForSelector("#te", { timeout: 10000 });
  ok("message d'erreur simple : " + motif, motif.test(await p.textContent("h1")));
  await ctx.close();
}

// 7) langues et aidant
{
  const { ctx, p } = await ouvrir({ lang: "ar", reponse: { ok: true, fiche: fiche("f3"), doutes: [] } });
  ok("arabe : sens droite-à-gauche", (await p.getAttribute("html", "dir")) === "rtl" && /ورقة أجرك/.test(await p.textContent("h1")));
  await p.click("#ecouter");
  ok("arabe : voix ar-SA", await p.evaluate(() => window.__voix.at(-1)?.lang === "ar-SA"));
  await photo(p, "f3"); await p.waitForSelector("#b-oui");
  const vq = await p.evaluate(() => window.__voix.at(-1)?.t || "");
  ok("arabe : le bouton OUI est annoncé à droite", /على اليمين/.test(vq.split("وإلا")[0]));
  const bo = await p.locator("#b-oui").boundingBox(), bn = await p.locator("#b-non").boundingBox();
  ok("arabe : OUI est bien affiché à droite", bo.x > bn.x);
  await repondreTout(p);
  ok("arabe : résultat traduit", /ربما ينقصك/.test(await p.textContent("h1")));
  await p.click("#b-lettre");
  ok("arabe : la lettre reste en français", /Madame, Monsieur/.test(await p.inputValue("#lettre")) && (await p.getAttribute("#lettre", "dir")) === "ltr");
  await ctx.close();
  for (const [lg, re] of [["es", /nómina/], ["en", /payslip/]]) { const o = await ouvrir({ lang: lg }); ok(`langue ${lg}`, re.test(await o.p.textContent("h1"))); await o.ctx.close(); }
  const a = await ouvrir({ reponse: { ok: true, fiche: fiche("f1"), doutes: [] } });
  await a.p.click("#b-aidant");
  ok("mode aidant : bandeau et voix adaptés", (await a.p.locator(".aidant").count()) === 1 && /une autre personne/.test(await a.p.evaluate(() => window.__voix.at(-1)?.t || "")));
  await photo(a.p, "f1"); await a.p.waitForSelector("#b-oui"); await repondreTout(a.p);
  ok("mode aidant : résultat « Sa paie semble juste » + détail ouvert", /Sa paie semble juste/.test(await a.p.textContent("h1")) && (await a.p.locator("details[open]").count()) === 1);
  await a.ctx.close();
}

// 8) fonctions de dictée
{
  const { ctx, p } = await ouvrir();
  const r = await p.evaluate(() => [window.__pj.lireNombre("1 823,03 €"), window.__pj.lireNombre("12 virgule 51"), window.__pj.lireNombre("douze"), window.__pj.lireOuiNon(["oui c'est ça"]), window.__pj.lireOuiNon(["non"]), window.__pj.lireOuiNon(["نعم"]), window.__pj.lireOuiNon(["sí"])]);
  ok("dictée : nombres et oui/non reconnus", JSON.stringify(r) === JSON.stringify([1823.03, 12.51, null, true, false, true, true]), JSON.stringify(r));
  await ctx.close();
}

await browser.close(); if (srv) srv.close();
console.log(`${pass} réussis, ${fail} échoués`);
failures.forEach((f) => console.log("  ÉCHEC", f));
process.exit(fail ? 1 : 0);
