import fs from "node:fs";
import assert from "node:assert/strict";
import { calculer, smicHoraire, valider, comparer, BAREMES } from "../public/js/engine.js";

let pass = 0, fail = 0; const failures = [];
const t = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; failures.push(name + " : " + e.message.split("\n")[0]); } };

// 1) Référence Python indépendante : 1512 cas, tous les montants au centime
const cases = JSON.parse(fs.readFileSync(new URL("./cases.json", import.meta.url), "utf8"));
const LIGNES = ["vp","vd","a1","c1","a2","c2","cet","apec","am","csgd","csgn","crds"];
for (const c of cases) {
  t(`référence Python : ${c.nom}`, () => {
    const { nom, attendu: a, ...input } = c;
    const out = calculer(input);
    assert.equal(out.ok, true, JSON.stringify(out.erreurs));
    const r = out.r;
    const got = { base: r.base, hc: r.hc, hs: r.hs, primes: r.primes, fin: r.fin, iccp: r.iccp, brut: r.brut, cotisations: r.cotisations,
      reduc: r.reduc, net_avant_impot: r.netAvantImpot, net_imposable: r.netImposable, pas: r.pas, net_verse: r.netVerse };
    for (const k of Object.keys(got)) assert.equal(got[k], a[k], `${k}: moteur ${got[k]} ≠ référence ${a[k]}`);
    for (const k of LIGNES) { const l = r.lignes.find((x) => x.cle === k); assert.equal(l ? l.montant : 0, a.lignes[k], `ligne ${k}`); }
    assert.equal(r.sousSmic, a.sous_smic, "sous SMIC");
    assert.equal(r.smic, a.smic, "SMIC");
  });
}

// 2) Valeurs officielles publiées (indépendantes de notre code et de notre référence)
const smicCas = (m, p) => calculer({ type: "cdi", mode: "mensuel", mensuel: m, hebdo: 35, semaines: [35,35,35,35], periode: p }).r;
t("SMIC 12,02 € (janv. 2026) — Urssaf", () => assert.equal(smicHoraire("2026-03"), 12.02));
t("SMIC 12,31 € (1er juin 2026) — arrêté du 22/05/2026", () => assert.equal(smicHoraire("2026-06"), 12.31));
t("SMIC 12,51 € (1er décembre 2026) — décret 2026-1082 / Urssaf", () => assert.equal(smicHoraire("2026-12"), 12.51));
t("SMIC 11,88 € (2025) — Urssaf", () => assert.equal(smicHoraire("2025-09"), 11.88));
t("SMIC horaire 12,31 € × 151,67 h ≈ 1 867,02 € brut mensuel [communiqué ministère]", () => assert.equal(calculer({ type: "cdi", mode: "mensuel", mensuel: 1867.02, hebdo: 35, semaines: [35,35,35,35], periode: "2026-07" }).r.tauxHoraire, 12.31));
t("brut 4 semaines à 12,31 € × 35 h = 1 722,... (4 sem.)", () => assert.equal(calculer({ type: "cdi", mode: "horaire", taux: 12.31, hebdo: 35, semaines: [35,35,35,35], periode: "2026-07" }).r.brut, 172340));
t("SMIC mensuel 1 867,02 € → net 1 477,93 € [travail-emploi.gouv.fr, juin 2026]", () => assert.equal(smicCas(1867.02, "2026-08").netAvantImpot, 147793));
t("SMIC mensuel 1 897,35 € (déc. 2026) → net 1 501,93 € [calcul, même méthode]", () => assert.equal(smicCas(1897.35, "2026-12").netAvantImpot, 150193));
t("SMIC mensuel 1 823,03 € → net ≈ 1 443,11 € [ministère, tolérance 5 c.]", () => assert.ok(Math.abs(smicCas(1823.03, "2026-03").netAvantImpot - 144311) <= 5));
t("SMIC mensuel 1 801,80 € (2025) → net ≈ 1 426,30 € [le-smic.fr, tolérance 5 c.]", () => assert.ok(Math.abs(smicCas(1801.8, "2025-03").netAvantImpot - 142630) <= 5));
t("F24661 : CDD 18 300 € → fin 1 830 €, ICCP 2 013 €", () => {
  const r = calculer({ type: "cdd", mode: "mensuel", mensuel: 18300, hebdo: 35, semaines: [35,35,35,35], periode: "2026-10", avec_fin: true, avec_iccp: true }).r;
  assert.equal(r.fin, 183000); assert.equal(r.iccp, 201300);
});
t("PMSS 2026 = 4 005 € ; 2025 = 3 925 €", () => { assert.equal(BAREMES[2026].pmss, 4005); assert.equal(BAREMES[2025].pmss, 3925); });
t("cotisations salariales 2026 d'un brut de 2 000 € (taux service-public F2302)", () => {
  const r = calculer({ type: "cdi", mode: "mensuel", mensuel: 2000, hebdo: 35, semaines: [35,35,35,35], periode: "2026-05" }).r;
  const L = Object.fromEntries(r.lignes.map((l) => [l.cle, l.montant]));
  assert.deepEqual([L.vp, L.vd, L.a1, L.c1, L.csgd, L.csgn, L.crds], [13800, 800, 6300, 1720, 13362, 4716, 983]);
});
t("heures sup 36e→43e +25 %, dès la 44e +50 % [F2391]", () => {
  const r = calculer({ type: "cdi", mode: "horaire", taux: 10, hebdo: 35, semaines: [45], periode: "2026-04" }).r;
  assert.equal(r.base, 35000); assert.equal(r.hs, 8 * 1250 + 2 * 1500);
});
t("temps partiel 20 h : HC +10 % puis +25 % [L3123-29]", () => {
  const r = calculer({ type: "cdi", mode: "horaire", taux: 10, hebdo: 20, semaines: [25], periode: "2026-04" }).r;
  assert.equal(r.hc, 2 * 1100 + 3 * 1250);
});

// 3) Cas limites et validation
const base = { type: "cdi", mode: "horaire", taux: 12, hebdo: 35, semaines: [35], periode: "2026-11" };
t("entrée vide refusée", () => assert.equal(calculer({}).ok, false));
t("taux négatif refusé", () => assert.ok(valider({ ...base, taux: -1 }).taux));
t("taux NaN refusé", () => assert.ok(valider({ ...base, taux: NaN }).taux));
t("taux Infinity refusé", () => assert.ok(valider({ ...base, taux: Infinity }).taux));
t("taux gigantesque refusé", () => assert.ok(valider({ ...base, taux: 1e12 }).taux));
t("heures négatives refusées", () => assert.ok(valider({ ...base, semaines: [-5] }).semaine0));
t("169 h / semaine refusées", () => assert.ok(valider({ ...base, semaines: [169] }).semaine0));
t("0 heure → brut 0", () => assert.equal(calculer({ ...base, semaines: [0] }).r.brut, 0));
t("mois hors barèmes (2027) refusé", () => assert.ok(valider({ ...base, periode: "2027-01" }).periode));
t("mois invalide refusé", () => assert.ok(valider({ ...base, periode: "2026-13" }).periode));
t("taux de fin invalide refusé", () => assert.ok(valider({ ...base, type: "cdd", taux_fin: 7 }).taux_fin));
t("7 semaines refusées", () => assert.ok(valider({ ...base, semaines: [1,1,1,1,1,1,1] }).semaines));
t("alerte > 48 h", () => assert.ok(calculer({ ...base, semaines: [50] }).r.alertes.some((a) => a.code === "max48")));
t("sous-SMIC détecté en déc. 2026 (12,31 < 12,51)", () => assert.equal(calculer({ ...base, taux: 12.31, periode: "2026-12" }).r.sousSmic, true));
t("pas sous-SMIC en nov. 2026 à 12,31 €", () => assert.equal(calculer({ ...base, taux: 12.31 }).r.sousSmic, false));
t("comparaison : bulletin inférieur", () => assert.equal(comparer(200000, 1990).verdict, "inferieur"));
t("comparaison : conforme à 0,50 €", () => assert.equal(comparer(200000, 1999.5).verdict, "conforme"));
t("comparaison : bulletin supérieur", () => assert.equal(comparer(200000, 2100).verdict, "superieur"));
t("comparaison : champ vide ignoré", () => assert.equal(comparer(200000, NaN), null));
t("alerte HC > 1/10 du contrat (accord de branche requis)", () => assert.ok(calculer({ ...base, hebdo: 20, semaines: [23] }).r.alertes.some((a) => a.code === "dixieme")));
t("alerte HC > 1/3 du contrat", () => assert.ok(calculer({ ...base, hebdo: 20, semaines: [27] }).r.alertes.some((a) => a.code === "tiers")));
t("déterminisme : deux calculs identiques", () => assert.deepEqual(calculer(base), calculer(base)));
t("pas d'effet de bord sur l'entrée", () => { const b = JSON.stringify(base); calculer(base); assert.equal(JSON.stringify(base), b); });

console.log(`${pass} réussis, ${fail} échoués`);
if (fail) { console.log(failures.slice(0, 25).join("\n")); process.exit(1); }
