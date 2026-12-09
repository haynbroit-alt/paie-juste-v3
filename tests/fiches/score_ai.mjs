// Note une sortie Workers AI (fichier JSON du connecteur) : champs justes /161, verdicts /7, neurones.  Usage : node score_ai.mjs fichier nom
import fs from "fs";
import { nettoyer, douteux } from "../../worker/lecture.js";
import { analyserFiche } from "../../public/js/fiche.js";
const [, , fichier, nom] = process.argv;
let txt = fs.readFileSync(fichier, "utf8").replace(/^<cursor_untrusted_data_redacted[^>]*>\s*/, "").replace(/<\/cursor_untrusted_data_redacted>\s*$/, "");
const deb = txt.indexOf("["), fin = txt.lastIndexOf("]") - 1;
const data = JSON.parse(txt.slice(deb, fin + 2));
const v = JSON.parse(fs.readFileSync("verite.json"));
const CH = Object.keys(v[0].verite);
function extraire(r) {
  const res = r.result; if (!res) return null;
  let x = res.response ?? res.choices?.[0]?.message?.content;
  if (x === undefined || x === "" || x === null) x = res.choices?.[0]?.message?.reasoning_content;
  if (typeof x === "string") { const m = x.match(/\{[\s\S]*\}/); try { x = JSON.parse(m ? m[0] : x); } catch { return null; } }
  return x && typeof x === "object" ? x : null;
}
let faux = 0, ok = 0, tot = 0, verd = 0, neur = 0, n = 0, ms = 0, signal = 0, invalide = 0; const fautes = [], det = [];
for (const o of v) {
  const r = data.find((d) => d.id === o.id); const brut = r && extraire(r);
  if (!brut) { invalide++; tot += CH.length; det.push(`${o.id}: ${r?.erreur || r?.errors?.[0]?.message || "sortie illisible"}`); continue; }
  const f = nettoyer(brut); const d = douteux(f); if (d.length) signal++;
  neur += r.result.usage?.neurons || 0; n++; ms += r.ms;
  for (const k of CH) { const a = o.verite[k] ?? null, b = f[k] ?? null; tot++;
    const same = (a === null || a === 0 || a === false) && (b === null || b === 0 || b === false) ? true : a !== null && b !== null && Math.abs(a - b) < 0.006;
    if (same) ok++; else fautes.push(`${o.id}.${k}: attendu ${a} lu ${b}`); }
  const lu = analyserFiche(f, { type: o.entree.type }), vrai = analyserFiche(o.verite, { type: o.entree.type });
  const egal = lu.ok && lu.niveau === vrai.niveau && lu.manqueBrut === vrai.manqueBrut; if (egal) verd++; else if (lu.ok && d.length === 0) faux++;
  det.push(`${o.id}: verdict ${lu.ok ? lu.niveau + " " + lu.manqueBrut : lu.raison} (vrai ${vrai.niveau} ${vrai.manqueBrut}) doutes=[${d}]`);
}
const sortie = { modele: nom, champs_justes: ok, champs: tot, precision: +(ok / tot * 100).toFixed(1), verdicts_justes: `${verd}/7`, fiches_signalees: signal, verdicts_faux_non_signales: faux, illisibles: invalide, neurones_par_photo: n ? Math.round(neur / n) : null, secondes_par_photo: n ? +(ms / n / 1000).toFixed(1) : null };
console.log(JSON.stringify(sortie)); det.forEach((x) => console.log("  ", x)); fautes.forEach((x) => console.log("   faute", x));
fs.writeFileSync(`ia/${nom.replace(/[^\w.-]/g, "_")}.json`, JSON.stringify({ ...sortie, fautes, det }, null, 1));
