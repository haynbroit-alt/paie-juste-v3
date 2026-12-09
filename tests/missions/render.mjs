// Rend les fiches fictives en PDF (couche texte, Chromium) : out/*.html -> fichiers/*.pdf
import { createRequire } from "module";
import fs from "fs";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const dir = new URL("./", import.meta.url).pathname;
fs.mkdirSync(dir + "fichiers", { recursive: true });
const b = await chromium.launch(); const p = await b.newPage();
for (const f of fs.readdirSync(dir + "out").filter((x) => x.endsWith(".html"))) {
  await p.goto("file://" + dir + "out/" + f);
  await p.pdf({ path: dir + "fichiers/" + f.replace(/\.html$/, ".pdf"), format: "A4", printBackground: true, margin: { top: "8mm", bottom: "8mm", left: "6mm", right: "6mm" } });
}
await b.close(); console.log(fs.readdirSync(dir + "fichiers").length, "PDF");
