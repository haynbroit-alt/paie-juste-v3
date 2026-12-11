import { createRequire } from "module";
import fs from "node:fs";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const OUT = new URL("../public/icons/", import.meta.url).pathname;
const svg = (size, pad = 0, rx = 15) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1d4ed8"/><stop offset="1" stop-color="#12306b"/></linearGradient></defs><rect width="64" height="64" rx="${rx}" fill="url(#g)"/><g transform="translate(${pad} ${pad}) scale(${(64 - 2 * pad) / 64})"><path d="M17 33l10 10 20-23" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
const b = await chromium.launch();
const p = await b.newPage();
for (const [name, size, pad, rx] of [["icon-192.png", 192, 0, 15], ["icon-512.png", 512, 0, 15], ["icon-maskable-512.png", 512, 10, 0]]) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<body style="margin:0;background:transparent">${svg(size, pad, rx)}</body>`);
  await p.screenshot({ path: OUT + name, omitBackground: true });
}
await p.setViewportSize({ width: 1200, height: 630 });
await p.setContent(`<body style="margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;background:linear-gradient(160deg,#0b1b3a,#12306b);color:#fff;width:1200px;height:630px;position:relative;overflow:hidden">
<div style="position:absolute;right:-120px;top:-160px;width:620px;height:620px;border-radius:50%;background:rgba(59,130,246,.35);filter:blur(60px)"></div>
<div style="position:absolute;left:72px;top:64px;display:flex;align-items:center;gap:18px"><div style="width:64px;height:64px">${svg(64)}</div><div style="font-size:34px;font-weight:700">Paie Juste</div></div>
<div style="position:absolute;left:72px;top:190px;width:700px;font-size:76px;line-height:1.06;font-weight:800;letter-spacing:-2px">Votre fiche de paie est-elle juste ?</div>
<div style="position:absolute;left:72px;top:440px;width:640px;font-size:30px;line-height:1.35;color:#dbe5ff">Brut, cotisations et net calculés avec les barèmes officiels 2025-2026. Gratuit, sans compte.</div>
<div style="position:absolute;right:72px;bottom:64px;width:360px;background:#fff;color:#0f172a;border-radius:22px;padding:28px;box-shadow:0 30px 80px rgba(0,0,0,.4)"><div style="font-size:20px;color:#475569;font-weight:600">Brut attendu</div><div style="font-size:60px;font-weight:800;letter-spacing:-2px">1 897,35 €</div><div style="margin-top:12px;display:inline-block;background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;border-radius:99px;padding:6px 14px;font-size:20px;font-weight:700">Conforme au SMIC</div></div>
<div style="position:absolute;left:72px;bottom:64px;font-size:24px;color:#bcd0ff">paie-juste.pages.dev</div></body>`);
await p.screenshot({ path: OUT + "og-image.png" });
await b.close();
console.log(fs.readdirSync(OUT).map((f) => f + " " + fs.statSync(OUT + f).size).join("\n"));
