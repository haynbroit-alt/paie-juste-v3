// Parcours complet EN RÉEL (vrai Worker + vrai Workers AI) sur l'aperçu : photo → confirmations Oui → résultat. Capture d'écran du résultat.
// Usage : FICHE=f3 TYPE=cdi node tests/live_facile_flux.mjs   (consomme ≈150 neurones gratuits par lecture)
import { createRequire } from "node:module";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const BASE = process.env.BASE_URL || "https://facile.paie-juste.pages.dev";
const id = process.env.FICHE || "f3", type = process.env.TYPE || "cdi";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 360, height: 740 }, locale: "fr-FR", hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const p = await ctx.newPage(); const errs = []; let statut = null, doutes = null, modele = null, ms = 0;
p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
p.on("response", async (r) => { if (r.url().includes("workers.dev/lire")) { statut = r.status(); try { const j = await r.json(); doutes = j.doutes; modele = j.modele; } catch {} } });
await p.goto(BASE + "/facile", { waitUntil: "networkidle" });
const t0 = Date.now();
await p.setInputFiles("#f-galerie", new URL("./fiches/" + id + "-photo.jpg", import.meta.url).pathname);
await p.waitForSelector("#te, #b-oui", { timeout: 90000 }); ms = Date.now() - t0;
const questions = [];
for (let k = 0; k < 40; k++) {
  await p.waitForTimeout(80);
  if (await p.locator(".resultat").count()) break;
  questions.push(((await p.textContent("h1")) || "").trim().slice(0, 70));
  if (await p.locator("[data-type]").count()) { await p.click(`[data-type="${type}"]:not(#b-jsp)`); continue; }
  if (/PAS écrites/.test(questions.at(-1)) && await p.locator("#b-non").count()) { await p.click("#b-non"); continue; }
  if (await p.locator("#b-oui").count()) { await p.click("#b-oui"); continue; }
  if (await p.locator("#b-ok").count()) { await p.click("#b-ok"); continue; }
}
const res = await p.locator(".resultat").count();
const texte = res ? ((await p.textContent(".resultat")) || "").replace(/\s+/g, " ").trim().slice(0, 260) : null;
const classe = res ? await p.getAttribute(".resultat", "class") : null;
if (res) await p.screenshot({ path: new URL(`../shots/facile-reel-${id}.png`, import.meta.url).pathname });
console.log(JSON.stringify({ fiche: id, statut, modele, doutes, lecture_ms: ms, resultat: !!res, classe, texte, nb_ecrans: questions.length, erreurs_console: errs }));
await b.close();
