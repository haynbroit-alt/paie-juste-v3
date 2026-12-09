// Rend le lot synthétique : PDF avec couche texte (Chromium) + photos PNG (dégradées ensuite par degrader_lot.py).
import { createRequire } from "module";
import fs from "fs";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const b = await chromium.launch(); const p = await b.newPage({ deviceScaleFactor: 1.5, viewport: { width: 800, height: 900 } });
fs.mkdirSync("fichiers", { recursive: true });
for (const f of fs.readdirSync("out").filter((x) => x.endsWith(".html"))) {
  await p.goto("file://" + process.cwd() + "/out/" + f);
  const base = f.replace(/\.html$/, "");
  if (f.startsWith("photo-")) { const el = await p.$("section.fiche"); await el.screenshot({ path: "out/" + base + ".png" }); }
  else await p.pdf({ path: "fichiers/" + base + ".pdf", format: "A4", printBackground: true, margin: { top: "10mm", bottom: "10mm", left: "8mm", right: "8mm" } });
}
await b.close(); console.log(fs.readdirSync("fichiers"));
