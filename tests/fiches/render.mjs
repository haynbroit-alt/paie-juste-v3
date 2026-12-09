// Rend les fiches HTML synthétiques en PNG et relève la position réelle de chaque zone (0-1000).
import { createRequire } from "module";
import fs from "fs";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const v = JSON.parse(fs.readFileSync("verite.json"));
const b = await chromium.launch();
const p = await b.newPage({ deviceScaleFactor: 1.5, viewport: { width: 816, height: 900 } });
for (const o of v) {
  await p.goto("file://" + process.cwd() + "/" + o.id + ".html");
  const r = await p.evaluate(() => {
    const W = document.body.scrollWidth, H = document.body.scrollHeight, z = {};
    for (const tr of document.querySelectorAll("tr[data-zone]")) {
      const k = tr.dataset.zone, q = tr.getBoundingClientRect();
      const bx = [q.left / W * 1000, q.top / H * 1000, q.right / W * 1000, q.bottom / H * 1000];
      z[k] = z[k] ? [Math.min(z[k][0], bx[0]), Math.min(z[k][1], bx[1]), Math.max(z[k][2], bx[2]), Math.max(z[k][3], bx[3])] : bx;
    }
    return { W, H, z };
  });
  await p.setViewportSize({ width: r.W, height: r.H });
  await p.screenshot({ path: o.id + "-net.png", fullPage: true });
  o.zones = Object.fromEntries(Object.entries(r.z).map(([k, a]) => [k, a.map(Math.round)]));
}
await b.close();
fs.writeFileSync("verite.json", JSON.stringify(v, null, 1));
console.log("rendu", v.length);
