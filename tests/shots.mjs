// Captures d'écran propres (état initial puis scénario de démonstration) : desktop 1280 et mobile 390.
import { createRequire } from "node:module";
import { startServer } from "./server.mjs";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const srv = process.env.BASE_URL ? null : await startServer(0);
const BASE = process.env.BASE_URL || `http://127.0.0.1:${srv.address().port}`;
const OUT = new URL("../shots/", import.meta.url).pathname;
const tag = process.env.SHOT_TAG || "";
const b = await chromium.launch();
for (const [name, vp, mobile] of [["desktop", { width: 1280, height: 900 }, false], ["mobile", { width: 390, height: 844 }, true]]) {
  const ctx = await b.newContext({ viewport: vp, locale: "fr-FR", deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
  const p = await ctx.newPage();
  await p.goto(BASE + "/", { waitUntil: "networkidle" });
  await p.screenshot({ path: `${OUT}${name}-1-accueil${tag}.png` });
  // scénario : employeur resté sur l'ancien SMIC en décembre 2026
  await p.selectOption("#annee", "2026"); await p.selectOption("#mois", "12");
  await p.fill("#mensuel", "1897,35");
  await p.fill("#b_brut", "1823,03"); await p.fill("#b_netav", "1443,11");
  await p.waitForTimeout(250);
  await p.locator("#verificateur").scrollIntoViewIfNeeded();
  await p.evaluate(() => window.scrollTo(0, document.querySelector("#verificateur").getBoundingClientRect().top + scrollY - 70));
  await p.waitForTimeout(150);
  await p.screenshot({ path: `${OUT}${name}-2-formulaire${tag}.png` });
  await p.evaluate(() => window.scrollTo(0, document.querySelector("#resultats").getBoundingClientRect().top + scrollY - 70));
  await p.waitForTimeout(150);
  await p.screenshot({ path: `${OUT}${name}-3-resultat${tag}.png` });
  await p.click("#make-letter"); await p.waitForTimeout(200);
  await p.screenshot({ path: `${OUT}${name}-4-lettre${tag}.png` });
  await ctx.close();
}
await b.close(); if (srv) srv.close();
console.log("captures dans", OUT);
