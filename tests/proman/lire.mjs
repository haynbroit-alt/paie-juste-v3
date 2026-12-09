// Lit de VRAIES fiches PROMAN (hors dépôt : données personnelles) avec le code de l'appli, dans Chromium, et écrit le résultat en JSON.
// Usage : node tests/proman/lire.mjs sortie.json fiche1.pdf fiche2.pdf ...   Aucun envoi IA (envoyer simulé en 503).
import { createRequire } from "module";
import fs from "fs";
import path from "path";
import { startServer } from "../server.mjs";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const [sortie, ...fichiers] = process.argv.slice(2);
const srv = await startServer(0);
const BASE = "http://127.0.0.1:" + srv.address().port;
const b = await chromium.launch(); const p = await b.newPage();
p.on("pageerror", (e) => console.error("pageerror", e.message));
await p.goto(BASE + "/404", { waitUntil: "domcontentloaded" });
const data = fichiers.map((f) => ({ name: path.basename(f), b64: fs.readFileSync(f).toString("base64") }));
const res = await p.evaluate(async ({ data }) => {
  const lot = await import("/js/v3/lot.js"), ctl = await import("/js/v3/controles.js"), tk = await import("/js/v3/ticket.js");
  const files = data.map((f) => ({ name: f.name, type: "application/pdf", arrayBuffer: async () => Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0)).buffer }));
  const pages = await lot.decouper(files);
  const r = await lot.lireLot(pages, { envoyer: async () => ({ status: 503, data: {} }) });
  const s = ctl.synthese(r.fiches, { aujourdhui: "2026-12" });
  const resume = tk.resumeFiche ? null : null;
  return { textes: pages.map((x) => ({ nom: x.nom, texte: x.texte, cellules: x.cellules })), fiches: r.fiches.map((f) => ({ nom: f.nom, fiche: f.fiche, ticket: tk.faireTicket(f, s.missions), resume: tk.resumeFiche ? tk.resumeFiche(f, s) : null })),
    anomalies: s.anomalies, total: s.total, attente: r.attente.length };
}, { data });
await b.close(); srv.close();
fs.writeFileSync(sortie, JSON.stringify(res, null, 1));
console.log("ok", res.fiches.length, "fiches,", res.anomalies.length, "anomalies");
