// Évalue hors ligne la cascade (Haiku 5.5, puis Haiku 4.5 si la lecture est incohérente) à partir des résultats enregistrés.
import fs from "fs";
import { douteux } from "../../worker/lecture.js";
const V = process.env.VARIANTE || "photo";
const v = JSON.parse(fs.readFileSync("verite.json"));
const a = JSON.parse(fs.readFileSync(`resultats-claude-haiku-5-5-${V}.json`)), b = JSON.parse(fs.readFileSync(`resultats-claude-haiku-4-5-20251001-${V}.json`));
const CH = Object.keys(v[0].verite);
let ok = 0, tot = 0, relances = 0, signales = 0, fautesNonSignalees = [];
for (const o of v) {
  let r = a.find((x) => x.id === o.id).lu; let d = douteux(r);
  if (d.length) { relances++; const r2 = b.find((x) => x.id === o.id).lu; const d2 = douteux(r2); if (d2.length <= d.length) { r = r2; d = d2; } }
  if (d.length) signales++;
  for (const k of CH) {
    const x = o.verite[k] ?? null, y = r[k] ?? null; tot++;
    const same = (x === null || x === 0) && (y === null || y === 0) ? true : x !== null && y !== null && Math.abs(x - y) < 0.006;
    if (same) ok++; else fautesNonSignalees.push(`${o.id}.${k} (${x} → ${y}) douteux=[${d}]`);
  }
}
console.log(JSON.stringify({ variante: V, precision: +(ok / tot * 100).toFixed(1), ok, tot, relances, fiches_signalees: signales }));
fautesNonSignalees.forEach((f) => console.log("  ", f));
