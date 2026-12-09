// Captures mobiles (390 px) du ticket de caisse, avec les PDF FICTIFS. Usage : node shots_ticket.mjs [dossier]
import { createRequire } from "module";
import { startServer } from "../server.mjs";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const dir = new URL("./", import.meta.url).pathname;
const OUT = process.argv[2] || dir + "../../shots-ticket/";
const srv = process.env.BASE_URL ? null : await startServer(0);
const BASE = process.env.BASE_URL || `http://127.0.0.1:${srv.address().port}`;
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR", deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const p = await ctx.newPage();
let envois = 0; p.on("request", (r) => { if (/workers\.dev/.test(r.url())) envois++; });
await p.goto(BASE + "/app#fiches", { waitUntil: "networkidle" });
await p.setInputFiles("#f-lot", [dir + "fichiers/S1.pdf"]);
await p.waitForSelector(".ticket", { timeout: 30000 });
await p.waitForTimeout(400);
// 1) ticket d'avril (2 missions) : articles + totaux
await p.evaluate(() => { const e = document.querySelector(".ticket"); e?.scrollIntoView({ block: "start" }); window.scrollBy(0, -70); });
await p.screenshot({ path: OUT + "t1-ticket-deux-missions.png" });
// 2) bas du ticket : retenues + net, une ligne ouverte
await p.evaluate(() => { const n = document.querySelector(".ticket-net"); n?.scrollIntoView({ block: "center" }); });
const btn = p.locator(".ticket-sec", { hasText: "Ce qu'on vous retire" }).first();
await btn.scrollIntoViewIfNeeded().catch(() => {});
const ligne = p.locator(".ticket li button.ticket-l").filter({ hasText: "Retraite" }).first();
if (await ligne.count()) await ligne.click();
await p.evaluate(() => { const s = [...document.querySelectorAll(".ticket-sec")].find((x) => /retire/.test(x.textContent)); s?.scrollIntoView({ block: "start" }); window.scrollBy(0, -60); });
await p.screenshot({ path: OUT + "t2-ticket-retenues-et-net.png" });
console.log("requêtes vers le service de lecture :", envois);
await b.close(); srv?.close();
