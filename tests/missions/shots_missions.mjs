// Captures mobiles (390 px) du calcul mission par mission, avec les PDF FICTIFS. Usage : node shots_missions.mjs [dossier de sortie]  (BASE_URL=… pour l'aperçu en ligne)
import { createRequire } from "module";
import { startServer } from "../server.mjs";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const dir = new URL("./", import.meta.url).pathname;
const OUT = process.argv[2] || dir + "../../shots-missions/";
const srv = process.env.BASE_URL ? null : await startServer(0);
const BASE = process.env.BASE_URL || `http://127.0.0.1:${srv.address().port}`;
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR", deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const p = await ctx.newPage();
let envois = 0; p.on("request", (r) => { if (/workers\.dev/.test(r.url())) envois++; });
await p.goto(BASE + "/app#fiches", { waitUntil: "networkidle" });
await p.setInputFiles("#f-lot", ["S1", "S2", "S3", "S4", "S6"].map((x) => dir + "fichiers/" + x + ".pdf"));
await p.waitForSelector("#missions", { timeout: 30000 });
await p.waitForTimeout(500);
await p.evaluate(() => document.querySelector(".verdict").scrollIntoView({ block: "start" }));
await p.screenshot({ path: OUT + "m1-verdict-et-missions.png" });
// 2) une mission avec « voir le calcul » ouvert
const li = p.locator("li.mission", { hasText: "20001" });
await li.locator("details > summary", { hasText: "Voir le calcul" }).click();
await li.scrollIntoViewIfNeeded(); await p.evaluate(() => document.querySelector("li.mission").scrollIntoView({ block: "start" }));
await p.evaluate((n) => { const e = [...document.querySelectorAll("li.mission")].find((x) => x.textContent.includes(n)); e.scrollIntoView({ block: "start" }); window.scrollBy(0, -80); }, "20001");
await p.screenshot({ path: OUT + "m2-mission-voir-le-calcul.png" });
// 3) mission avec question (IFM absente) et mission avec changement de taux
await p.evaluate((n) => { const e = [...document.querySelectorAll("li.mission")].find((x) => x.textContent.includes(n)); e.scrollIntoView({ block: "start" }); window.scrollBy(0, -80); }, "20030");
await p.screenshot({ path: OUT + "m3-ifm-absente-question.png" });
// 4) explication du mois : avril 2025 (S1 : 2 missions), résumé puis « voir le détail »
await p.evaluate(() => document.querySelector("#detail-mois").scrollIntoView({ block: "start" }));
await p.locator("button.mois").first().scrollIntoViewIfNeeded();
const btnAvril = p.locator("button.mois[aria-label*='avril']").first(); await btnAvril.click();
await p.evaluate(() => { document.querySelector("#detail-mois").scrollIntoView({ block: "start" }); window.scrollBy(0, -70); });
await p.screenshot({ path: OUT + "m4-explication-du-mois.png" });
await p.locator("#detail-mois .explic details summary").first().click();
await p.evaluate(() => { document.querySelector(".explic details").scrollIntoView({ block: "start" }); window.scrollBy(0, -70); });
await p.screenshot({ path: OUT + "m5-explication-voir-le-detail.png" });
console.log("requêtes vers le service de lecture :", envois);
await b.close(); srv?.close();
