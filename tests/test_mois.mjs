// Compare calculerMois() (moteur JS) à calcul_mois() (référence Python indépendante), au centime.
import fs from "node:fs";
import { calculerMois } from "../public/js/engine.js";
const cases = JSON.parse(fs.readFileSync(new URL("./cases_mois.json", import.meta.url)));
let ok = 0, ko = 0;
const keys = ["base", "hs", "hc", "primes", "fin", "iccp", "brut", "cotisations", "net_avant_impot", "pas", "net_verse"];
const map = { net_avant_impot: "netAvantImpot", net_verse: "netVerse" };
for (const c of cases) {
  const res = calculerMois(c);
  if (!res.ok) { ko++; console.log("ERREUR", c.nom || "", JSON.stringify(res.erreurs)); continue; }
  for (const k of keys) {
    const got = res.r[map[k] || k], exp = c.attendu[k];
    if (got === exp) ok++; else { ko++; if (ko < 15) console.log("ÉCART", c.nom || c.periode, k, got, exp); }
  }
  if (res.r.sousSmic === c.attendu.sous_smic) ok++; else { ko++; console.log("SMIC", c.periode, c.taux); }
}
// valeurs publiées
const cdd = calculerMois({ periode: "2026-03", type: "cdd", taux: 100, heures_base: 183, avec_fin: true, avec_iccp: true }).r;
const pub = [[cdd.base, 1830000], [cdd.fin, 183000], [cdd.iccp, 201300]];
for (const [g, e] of pub) g === e ? ok++ : (ko++, console.log("PUBLIÉ", g, e));
const refus = [{ periode: "2027-01", type: "cdi", taux: 12, heures_base: 151.67 }, { periode: "2026-01", type: "cdi", taux: -3, heures_base: 151.67 }, { periode: "2026-01", type: "cdi", taux: 12.02, heures_base: 2000 }];
for (const r of refus) calculerMois(r).ok === false ? ok++ : (ko++, console.log("REFUS attendu", JSON.stringify(r)));
console.log(`${ok} réussis, ${ko} échoués`);
process.exit(ko ? 1 : 0);
