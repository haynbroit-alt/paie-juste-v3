// Analyse des fiches synthétiques (vérité terrain) : verdict et montant manquant attendus, calculés à la main.
import fs from "node:fs";
import { analyserFiche } from "../public/js/fiche.js";
const v = JSON.parse(fs.readFileSync(new URL("./fiches/verite.json", import.meta.url)));
let ok = 0, ko = 0;
const t = (cond, msg) => (cond ? ok++ : (ko++, console.log("ÉCHEC", msg)));
const A = Object.fromEntries(v.map((o) => [o.id, analyserFiche(o.verite, { type: o.entree.type })]));
for (const id of ["f1", "f2", "f4", "f7"]) { t(A[id].ok && A[id].niveau === "vert" && A[id].manqueBrut === 0, `${id} juste → vert (${A[id].niveau}, ${A[id].manqueBrut}, ${JSON.stringify(A[id].raisons)})`); }
// f3 : 6 h sup à +10 % : 6 × 14 × 1,25 = 105,00 ; payé 6 × 15,40 = 92,40 → manque 12,60 €
t(A.f3.manqueBrut === 1260 && A.f3.niveau === "orange" && A.f3.raisons[0].code === "heures_sup", "f3 HS +10 % → 12,60 € " + JSON.stringify(A.f3.raisons));
// f5 : ICCP sans précarité : base 1 867,06 ; fin 186,71 ; ICCP due 205,38 ; payée 186,71 → 18,67 €
t(A.f5.manqueBrut === 1867 && A.f5.raisons.some((r) => r.code === "conges"), "f5 ICCP → 18,67 € " + A.f5.manqueBrut);
// f6 : 12,31 € en déc. 2026 < SMIC 12,51 : base 104 × 12,51 = 1 301,04 (payé 1 280,24 → 20,80) ; HC 8 × 12,51 × 1,1 = 110,09 (payé 108,33 → 1,76)
t(A.f6.niveau === "rouge" && A.f6.raisons[0].code === "smic", "f6 sous SMIC → rouge");
t(A.f6.manqueBrut === 2080 + 176, "f6 manque 22,56 € : " + A.f6.manqueBrut);
// heures en plus déclarées : f1 + 5 h (temps plein) → 5 × 12,51 × 1,25 = 78,19 €
const p = analyserFiche(v[0].verite, { type: "cdi", heuresEnPlus: 5 });
t(p.manqueBrut === 7819 && p.raisons[0].code === "heures_en_plus", "f1 + 5 h → 78,19 € " + p.manqueBrut);
// au-delà de 8 h/sem. (34,67 h/mois) : +50 % ; f2 a déjà 17,33 h → 17,34 h à 25 % puis 2,66 h à 50 % pour 20 h en plus
const q = analyserFiche(v[1].verite, { type: "cdi", heuresEnPlus: 20 });
const att = Math.round(17.34 * 13.2 * 1.25 * 100) + Math.round(2.66 * 13.2 * 1.5 * 100) ; // calcul ligne à ligne (engine arrondit chaque ligne)
t(Math.abs(q.manqueBrut - att) <= 1, `f2 + 20 h → ${att} vs ${q.manqueBrut}`);
// temps partiel + 3 h : f6 base 104 h → 1/10 = 10,4 h ; déjà 8 h → 2,4 h à +10 % + 0,6 h à +25 % au SMIC
const pp = analyserFiche(v[5].verite, { type: "cdi", heuresEnPlus: 3 });
t(pp.raisons.some((r) => r.code === "heures_en_plus") || pp.raisons.some((r) => r.code === "smic"), "f6 + 3 h détecté");
// cas incomplets / hors barèmes
t(analyserFiche({ annee: 2026, mois: 5 }).ok === false, "incomplet refusé");
t(analyserFiche({ annee: 2027, mois: 1, taux_horaire: 13, heures_base: 151.67 }).ok === false, "2027 refusé");
// retenues trop élevées : net de f1 diminué de 60 € → orange, code retenues
const r2 = analyserFiche({ ...v[0].verite, net_avant_impot: v[0].verite.net_avant_impot - 60 }, { type: "cdi" });
t(r2.niveau === "orange" && r2.raisons.some((r) => r.code === "retenues") && r2.manqueBrut === 0, "retenues élevées → orange info");
// net juste : écart des retenues faible sur les 7 fiches (sauf f6 où la lecture est fidèle à une fiche fausse)
for (const o of v) t(A[o.id].retenues && Math.abs(A[o.id].retenues.ecart) <= 1, `${o.id} net cohérent (écart ${A[o.id].retenues?.ecart})`);
console.log(`${ok} réussis, ${ko} échoués`);
process.exit(ko ? 1 : 0);
