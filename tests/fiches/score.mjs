// Re-score hors ligne les résultats enregistrés contre verite.json (champ par champ).
import fs from "fs";
const v = JSON.parse(fs.readFileSync("verite.json"));
const CH = Object.keys(v[0].verite);
for (const f of fs.readdirSync(".").filter((x) => x.startsWith("resultats-"))) {
  const res = JSON.parse(fs.readFileSync(f)); let ok = 0, tot = 0;
  for (const r of res) { const o = v.find((x) => x.id === r.id); for (const k of CH) { const a = o.verite[k] ?? null, b = r.lu[k] ?? null; tot++;
    const same = (a === null || a === 0 || a === false) && (b === null || b === 0 || b === false) ? true : a !== null && b !== null && Math.abs(a - b) < 0.006; if (same) ok++; } }
  console.log(f, ok + "/" + tot, (ok / tot * 100).toFixed(1) + " %");
}
