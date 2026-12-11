// Captures mobile du mode facile (service de lecture simulé avec la fiche synthétique f3/f6/f1). BASE_URL possible.
import { createRequire } from "node:module";
import fs from "node:fs";
import { startServer } from "./server.mjs";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const srv = process.env.BASE_URL ? null : await startServer(0);
const BASE = process.env.BASE_URL || `http://127.0.0.1:${srv.address().port}`;
const API = "https://paie-juste-lecture.lasto.workers.dev/lire";
const OUT = new URL("../shots/", import.meta.url).pathname;
const V = JSON.parse(fs.readFileSync(new URL("./fiches/verite.json", import.meta.url)));
const b = await chromium.launch();
async function go(id, lang = "fr", reel = false) {
  const ctx = await b.newContext({ viewport: { width: 360, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "fr-FR" });
  const p = await ctx.newPage();
  if (!reel) await p.route(API, (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": BASE }, body: JSON.stringify({ ok: true, fiche: { est_fiche_de_paie: true, lisible: true, ...V.find((o) => o.id === id).verite }, doutes: [] }) }));
  await p.goto(`${BASE}/facile?lang=${lang}`, { waitUntil: "networkidle" });
  return { ctx, p };
}
async function jusquauResultat(p, enPlus = false) {
  for (let k = 0; k < 30; k++) {
    await p.waitForTimeout(80);
    if (await p.locator(".resultat").count()) return;
    if (await p.locator("[data-type]").count()) { await p.click('[data-type="cdi"]:not(#b-jsp)'); continue; }
    const h = (await p.textContent("h1")) || "";
    if (/PAS écrites|ساعات غير مكتوبة/.test(h)) { await p.click("#b-non"); continue; }
    if (await p.locator("#b-oui").count()) await p.click("#b-oui");
  }
}
const photo = (p, id) => p.setInputFiles("#f-galerie", new URL(`./fiches/${id}-photo.jpg`, import.meta.url).pathname);
{ const { ctx, p } = await go("f3"); await p.screenshot({ path: OUT + "facile-1-accueil.png" });
  await photo(p, "f3"); await p.waitForSelector("#b-oui"); await p.click("#b-oui"); await p.click('[data-type="cdi"]:not(#b-jsp)'); await p.waitForTimeout(100);
  await p.screenshot({ path: OUT + "facile-2-question.png" });
  await jusquauResultat(p); await p.waitForTimeout(200); await p.screenshot({ path: OUT + "facile-3-resultat-orange.png" });
  await p.screenshot({ path: OUT + "facile-3b-resultat-orange-page.png", fullPage: true });
  await p.click("#b-lettre"); await p.waitForTimeout(100); await p.screenshot({ path: OUT + "facile-5-lettre.png" }); await ctx.close(); }
{ const { ctx, p } = await go("f6"); await photo(p, "f6"); await p.waitForSelector("#b-oui"); await jusquauResultat(p); await p.waitForTimeout(200); await p.screenshot({ path: OUT + "facile-4-resultat-rouge.png" }); await ctx.close(); }
{ const { ctx, p } = await go("f1"); await photo(p, "f1"); await p.waitForSelector("#b-oui"); await jusquauResultat(p); await p.waitForTimeout(200); await p.screenshot({ path: OUT + "facile-4-resultat-vert.png" }); await ctx.close(); }
{ const { ctx, p } = await go("f3", "ar"); await p.screenshot({ path: OUT + "facile-6-arabe.png" }); await ctx.close(); }
await b.close(); if (srv) srv.close();
console.log("captures facile dans", OUT);
