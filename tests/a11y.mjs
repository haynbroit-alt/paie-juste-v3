// Contrôle d'accessibilité automatique (axe-core, WCAG 2.1 A/AA) sur chaque écran de Mon espace, en mobile.
import { createRequire } from "node:module";
import fs from "node:fs";
import { startServer } from "./server.mjs";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const srv = process.env.BASE_URL ? null : await startServer(0);
const BASE = process.env.BASE_URL || `http://127.0.0.1:${srv.address().port}`;
const AXE = fs.readFileSync(new URL("./vendor/axe.min.js", import.meta.url), "utf8");
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, bypassCSP: true });
const p = await ctx.newPage();
await p.goto(BASE + "/app", { waitUntil: "networkidle" });
// données d'exemple pour que chaque écran soit rempli
await p.evaluate(async () => { const st = await import("/js/v3/store.js"); const d = st.charger(); d.contrat = { type: "cdi", taux: 13.8, hebdo: 35, debut: "2026-01-05", employeur: "ATELIER FICTIF" };
  await st.sceller(d, { type: "journee", jour: "2026-12-01", debut: "07:30", fin: "17:20", pauseMin: 30, mode: "chrono" }); st.enregistrer(d); });
await p.reload({ waitUntil: "networkidle" });
const res = {}; let total = 0;
for (const o of ["jour", "fiches", "contrat", "reclamer"]) {
  await p.click(`.onglets [data-onglet="${o}"]`); await p.waitForTimeout(200);
  await p.addScriptTag({ content: AXE });
  const r = await p.evaluate(async () => { const x = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }); return x.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, cible: v.nodes.slice(0, 3).map((n) => n.target.join(" ")) })); });
  res[o] = r; total += r.length;
}
for (const page of ["/", "/methode", "/confidentialite"]) {
  await p.goto(BASE + page, { waitUntil: "networkidle" }); await p.addScriptTag({ content: AXE });
  res[page] = await p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } })).violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, cible: v.nodes.slice(0, 3).map((n) => n.target.join(" ")) })));
  total += res[page].length;
}
console.log(JSON.stringify(res, null, 1)); console.log(`violations WCAG A/AA : ${total}`);
fs.writeFileSync(new URL("./a11y-resultat.json", import.meta.url), JSON.stringify(res, null, 1));
await browser.close(); srv?.close(); process.exit(total ? 1 : 0);
