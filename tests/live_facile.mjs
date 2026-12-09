// Vérification en conditions réelles (sans simulation) : la page d'aperçu joint le vrai Worker (CORS + CSP).
import { createRequire } from "node:module";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const BASE = process.env.BASE_URL || "https://facile.paie-juste.pages.dev";
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 360, height: 740 }, locale: "fr-FR" });
const errs = []; p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
let statut = null; p.on("response", (r) => { if (r.url().includes("workers.dev/lire")) statut = r.status(); });
await p.goto(BASE + "/facile", { waitUntil: "networkidle" });
await p.setInputFiles("#f-galerie", new URL("./fiches/" + (process.env.FICHE || "f3") + "-photo.jpg", import.meta.url).pathname);
await p.waitForSelector("#te, #b-oui", { timeout: 90000 });
console.log(JSON.stringify({ statut, ecran: (await p.textContent("h1")).trim().slice(0, 120), erreurs_console: errs.filter((e) => !/503/.test(e)) }));
await b.close();
