// Teste la lecture LLM des fiches synthétiques (appel direct à l'API Anthropic, même consigne et même schéma que le Worker).
// Journalise le coût de chaque appel dans couts.jsonl (jetons + estimation), jamais la clé.
import fs from "fs";
import { OUTIL, CONSIGNE, nettoyer } from "../../worker/lecture.js";
const PRIX = { "claude-haiku-4-5-20251001": [1, 5], "claude-haiku-5-5": [Number(process.env.PRIX_IN || 1), Number(process.env.PRIX_OUT || 5)] }; // $/M jetons [hypothèse si non publié]
const modele = process.env.MODELE || "claude-haiku-4-5-20251001";
const variante = process.env.VARIANTE || "photo";
const v = JSON.parse(fs.readFileSync("verite.json"));
const ids = (process.env.IDS || v.map((o) => o.id).join(",")).split(",");
const res = [];
for (const o of v.filter((x) => ids.includes(x.id))) {
  const f = `${o.id}-${variante}.${variante === "photo" ? "jpg" : "png"}`;
  const data = fs.readFileSync(f).toString("base64");
  const t0 = Date.now();
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: modele, max_tokens: 1200, ...(modele.includes("4-5") ? { temperature: 0 } : {}), system: CONSIGNE, tools: [OUTIL], tool_choice: { type: "tool", name: "fiche_de_paie" },
      messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: variante === "photo" ? "image/jpeg" : "image/png", data } }, { type: "text", text: "Lis cette fiche de paie." }] }] }),
  });
  const d = await r.json();
  if (!r.ok) { console.log(o.id, "ERREUR", r.status, JSON.stringify(d).slice(0, 300)); continue; }
  const u = d.usage, p = PRIX[modele] || [1, 5];
  const cout = (u.input_tokens * p[0] + u.output_tokens * p[1]) / 1e6;
  fs.appendFileSync("couts.jsonl", JSON.stringify({ quand: new Date().toISOString(), modele, fichier: f, entree: u.input_tokens, sortie: u.output_tokens, cout_usd: +cout.toFixed(5), ms: Date.now() - t0 }) + "\n");
  const lu = nettoyer(d.content.find((c) => c.type === "tool_use")?.input);
  res.push({ id: o.id, lu, cout });
}
fs.writeFileSync(`resultats-${modele}-${variante}.json`, JSON.stringify(res, null, 1));
// score
const CH = Object.keys(v[0].verite);
let ok = 0, tot = 0, cout = 0; const fautes = []; let zOk = 0, zTot = 0;
for (const r of res) {
  const o = v.find((x) => x.id === r.id); cout += r.cout;
  for (const k of CH) {
    const a = o.verite[k] ?? null, b = r.lu[k] ?? null;
    const same = (a === null || a === 0) && (b === null || b === 0) ? true : a !== null && b !== null && Math.abs(a - b) < 0.006;
    tot++; if (same) ok++; else fautes.push(`${r.id}.${k}: attendu ${a} lu ${b}`);
  }
}
console.log(JSON.stringify({ modele, variante, fiches: res.length, champs_justes: ok, champs: tot, precision: +(ok / tot * 100).toFixed(1), zones_justes: zOk, zones: zTot, cout_usd: +cout.toFixed(4) }));
fautes.forEach((x) => console.log("  ", x));
