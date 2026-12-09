// Exécute le VRAI code du Worker (worker/lecture.js) en local, avec la vraie API Anthropic, sur les 7 photos synthétiques.
// Mesure la précision de bout en bout (cascade Haiku 5.5 → Haiku 4.5) et journalise le coût de chaque appel.
import fs from "fs";
import W from "../../worker/lecture.js";
import { analyserFiche } from "../../public/js/fiche.js";
const PRIX = { "claude-haiku-5-5": [0.1, 0.5], "claude-haiku-4-5-20251001": [1, 5] };
const kv = () => { const m = new Map(); return { get: async (k) => m.get(k) ?? null, put: async (k, v) => m.set(k, v) }; };
const env = { ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY, SEL: "test", QUOTAS: kv(), RL: { limit: async () => ({ success: true }) } };
const v = JSON.parse(fs.readFileSync("verite.json"));
const CH = Object.keys(v[0].verite);
let ok = 0, tot = 0, cout = 0, signalees = 0; const fautes = [], res = [];
for (const o of v) {
  const req = new Request("https://local/lire", { method: "POST", headers: { Origin: "http://localhost:1", "CF-Connecting-IP": "10.0.0." + o.id.slice(1), "Content-Type": "application/json" },
    body: JSON.stringify({ type: "image/jpeg", image: fs.readFileSync(`${o.id}-photo.jpg`).toString("base64") }) });
  const t0 = Date.now(); const d = await (await W.fetch(req, env)).json(); const ms = Date.now() - t0;
  for (const a of d.appels || []) { const p = PRIX[a.modele]; const c = (a.entree * p[0] + a.sortie * p[1]) / 1e6; cout += c;
    fs.appendFileSync("couts.jsonl", JSON.stringify({ quand: new Date().toISOString(), modele: a.modele, fichier: o.id + "-photo.jpg (worker local)", entree: a.entree, sortie: a.sortie, cout_usd: +c.toFixed(5), ms }) + "\n"); }
  if (d.doutes?.length) signalees++;
  for (const k of CH) { const x = o.verite[k] ?? null, y = d.fiche?.[k] ?? null; tot++;
    const same = (x === null || x === 0 || x === false) && (y === null || y === 0 || y === false) ? true : x !== null && y !== null && Math.abs(x - y) < 0.006;
    if (same) ok++; else fautes.push(`${o.id}.${k}: attendu ${x} lu ${y} (doutes: ${d.doutes})`); }
  const lu = analyserFiche(d.fiche || {}, { type: o.entree.type }), vrai = analyserFiche(o.verite, { type: o.entree.type });
  res.push({ id: o.id, appels: d.appels?.map((a) => a.modele), doutes: d.doutes, ms, verdict_lu: lu.ok ? lu.niveau + " " + lu.manqueBrut : lu.raison, verdict_vrai: vrai.niveau + " " + vrai.manqueBrut });
}
fs.writeFileSync("resultats-worker-reel.json", JSON.stringify(res, null, 1));
const verdictsOk = res.filter((r) => r.verdict_lu === r.verdict_vrai).length;
console.log(JSON.stringify({ verdicts_identiques: verdictsOk + "/" + res.length, fiches: v.length, champs_justes: ok, champs: tot, precision: +(ok / tot * 100).toFixed(1), fiches_signalees: signalees, cout_usd: +cout.toFixed(4) }));
res.forEach((r) => console.log("  ", JSON.stringify(r))); fautes.forEach((f) => console.log("   faute", f));
