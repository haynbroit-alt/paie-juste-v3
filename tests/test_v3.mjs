// Tests des modules purs de la v3 : pointage, scellement, lecture de texte, contrôles, ZIP.
import fs from "node:fs";
import { journee, journeesEffectives, semaines, bilanMois, minutesNuit, eurosEnPlus, lundi, fmtH } from "../public/js/v3/pointage.js";
import { sealRecord, verifyChain } from "../public/js/v3/chain.js";
import { lireTexteFiche } from "../public/js/v3/bulletin.js";
import { controlerFiche, synthese, memeEmployeur, contratApplique } from "../public/js/v3/controles.js";
import { lireZip } from "../public/js/v3/zip.js";
let ok = 0, ko = 0; const t = (c, m) => (c ? ok++ : (ko++, console.log("ÉCHEC", m)));
// pointage
t(journee({ jour: "2026-11-12", debut: "14:00", fin: "22:40", pauseMin: 20 }).minutes === 500, "journée 14h-22h40 - 20 min");
t(journee({ jour: "2026-11-12", debut: "14:00", fin: "22:40" }).nuitMin === 100, "1 h 40 de nuit après 21 h");
t(journee({ jour: "2026-11-13", debut: "22:00", fin: "06:00" }).minutes === 480 && minutesNuit(1320, 1800) === 480, "nuit à cheval sur minuit");
t(journee({ jour: "2026-11-15", minutes: 240 }).dimanche === true, "15/11/2026 est un dimanche");
t(lundi("2026-11-15") === "2026-11-09" && lundi("2026-11-09") === "2026-11-09", "lundi de la semaine");
const sem = (h) => Array.from({ length: 5 }, (_, i) => journee({ jour: `2026-11-${String(9 + i).padStart(2, "0")}`, minutes: h * 60 }));
{ const s = semaines(sem(9))[0]; t(s.minutes === 2700 && s.hs25 === 480 && s.hs50 === 120, "45 h : 8 h à 25 %, 2 h à 50 %"); }
{ const s = semaines(sem(7))[0]; t(s.hs25 === 0 && s.hs50 === 0, "35 h : pas d'heure sup"); }
{ const s = semaines(sem(5.6), 24)[0]; t(s.hc10 === 144 && s.hc25 === 240 - 144, "temps partiel 24 h, 28 h faites : 2 h 24 à 10 %, le reste à 25 %"); }
{ const b = bilanMois(sem(9), "2026-11"); t(eurosEnPlus(b, 13.8) === Math.round(8 * 13.8 * 1.25 * 100) + Math.round(2 * 13.8 * 1.5 * 100), "euros des heures en plus"); }
t(semaines([journee({ jour: "2026-11-30", minutes: 60 })])[0].mois === "2026-12", "semaine 30/11–6/12 rattachée à décembre");
t(fmtH(450) === "7 h 30" && fmtH(480) === "8 h", "format des heures");
{ const j = journeesEffectives([{ type: "journee", jour: "2026-11-09", minutes: 420 }, { type: "journee", jour: "2026-11-09", minutes: 480 }, { type: "journee", jour: "2026-11-10", minutes: 420 }, { type: "suppression", jour: "2026-11-10" }]);
  t(j.length === 1 && j[0].minutes === 480, "correction et suppression : la dernière saisie compte"); }
// scellement
{ let prev; const recs = []; for (let i = 0; i < 3; i++) { const r = await sealRecord({ seq: i + 1, type: "journee", jour: "2026-11-0" + (i + 1), minutes: 420 }, prev); recs.push(r); prev = r.hash; }
  t((await verifyChain(recs)).ok, "chaîne intacte"); const c = structuredClone(recs); c[1].minutes = 600; t(!(await verifyChain(c)).ok, "altération détectée");
  const c2 = structuredClone(recs); c2.splice(1, 1); t(!(await verifyChain(c2)).ok, "suppression détectée"); }
// lecture d'un texte de fiche
const txt = `ATELIER FICTIF DUPONT SARL   BULLETIN DE PAIE\nBulletin n° B0042\nPériode du 01/09/2026 au 30/09/2026\nContrat : CDI\nSalaire de base   151,67   13,8000   2 093,05\nHeures supplémentaires 25 %   40,00   17,2500   690,00\nSALAIRE BRUT   2 783,05\nMutuelle frais de santé   -24,00\nNET À PAYER AVANT IMPÔT SUR LE REVENU   2 150,10\nImpôt sur le revenu prélevé à la source   2,10 %   -45,15\nNET PAYÉ EN EUROS   2 104,95`;
const L = lireTexteFiche(txt);
t(L.fiche.est_fiche_de_paie && L.ref === "B0042" && L.fiche.mois === 9 && L.fiche.annee === 2026 && L.fiche.type_contrat === "cdi", "fiche reconnue, période, type, n°");
t(L.fiche.heures_base === 151.67 && L.fiche.taux_horaire === 13.8 && L.fiche.salaire_base === 2093.05 && L.fiche.hs25_heures === 40 && L.fiche.brut === 2783.05, "lignes lues");
t(L.fiche.mutuelle === 24 && L.fiche.net_avant_impot === 2150.1 && L.fiche.taux_pas === 2.1 && L.fiche.net_paye === 2104.95, "totaux lus");
t(L.employeur === "ATELIER FICTIF DUPONT SARL", "employeur : " + L.employeur);
t(!lireTexteFiche("Facture n° 12\nTotal TTC 120,00").fiche.est_fiche_de_paie, "une facture n'est pas une fiche");
// contrôles
const contrat = { type: "cdi", taux: 13.8, hebdo: 35, debut: "2026-01-05", employeur: "ATELIER FICTIF DUPONT" };
{ const r = controlerFiche({ id: "a", fiche: L.fiche, employeur: L.employeur }, { contrat }); t(r.anomalies.some((a) => a.code === "hs50" && a.montantC === Math.round((40 - 8 * 52 / 12) * 13.8 * 0.25 * 100)), "plus de 8 h sup/semaine à 25 % : signalé " + JSON.stringify(r.anomalies.map((a) => a.code))); }
{ const base = { ...L.fiche, mois: 5, annee: 2026, hs25_heures: 38, hs25_montant: 38 * 17.25, brut: 2093.05 + 38 * 17.25 };
  const a = controlerFiche({ id: "m", fiche: base, employeur: "E" }, {}).anomalies.find((x) => x.code === "hs50");
  t(a && a.certain === false, "mai 2026 (5 semaines), 38 h à 25 % : à vérifier, pas sûr");
  const b = controlerFiche({ id: "n", fiche: { ...base, hs25_heures: 42, hs25_montant: 42 * 17.25, brut: 2093.05 + 42 * 17.25 }, employeur: "E" }, {}).anomalies.find((x) => x.code === "hs50");
  t(b && b.certain === true && b.montantC === Math.round(2 * 13.8 * 0.25 * 100), "mai 2026, 42 h à 25 % : 2 h sûres au-delà de 40 h"); }
{ const J = [0, 1, 2, 3].map((i) => journee({ jour: `2026-11-${String(16 + i).padStart(2, "0")}`, minutes: 7 * 60 }));
  const f = { ...L.fiche, mois: 11, annee: 2026, heures_base: 104, salaire_base: 104 * 13.8, hs25_heures: null, hs25_montant: null, brut: 104 * 13.8, net_avant_impot: 1100 };
  const r = controlerFiche({ id: "p", fiche: f, employeur: "E" }, { contrat: { type: "cdi", taux: 13.8, hebdo: 24 }, jours: J });
  const a = r.anomalies.find((x) => x.code === "pointage_hs");
  t(a && a.montantC === Math.round(144 / 60 * 13.8 * 1.1 * 100) + Math.round(96 / 60 * 13.8 * 1.25 * 100), "temps partiel 24 h, 28 h pointées : 2 h 24 à +10 % et 1 h 36 à +25 % " + JSON.stringify(a)); }
t(memeEmployeur("Employeur : ATELIER FICTIF DUPONT", "ATELIER FICTIF DUPONT SARL") && !memeEmployeur("ATELIER FICTIF DUPONT", "TEMPO FICTIF SUD"), "même employeur (mots significatifs)");
t(!contratApplique(contrat, { fiche: { ...L.fiche, annee: 2025 }, employeur: L.employeur }), "contrat non appliqué avant son début");
{ const f = { ...L.fiche, taux_horaire: 13.5, salaire_base: 2047.55, hs25_heures: null, hs25_montant: null, brut: 2047.55, net_avant_impot: 1600 };
  const r = controlerFiche({ id: "b", fiche: f, employeur: "ATELIER FICTIF DUPONT SARL" }, { contrat }); const a = r.anomalies.find((x) => x.code === "taux_contrat");
  t(a && a.montantC === Math.round(151.67 * 0.3 * 100), "taux sous le contrat : 151,67 h × 0,30 € " + JSON.stringify(r.anomalies)); }
{ const s = synthese([{ id: "1", ref: "X", fiche: L.fiche, employeur: "E" }, { id: "2", ref: "X", fiche: L.fiche, employeur: "E" }], {}); t(s.nbDoublons === 1 && s.anomalies.some((a) => a.code === "doublon"), "doublon compté une fois"); }
{ const s = synthese([{ id: "1", fiche: { ...L.fiche, annee: 2022, mois: 1 }, employeur: "E" }], { aujourdhui: "2026-12" }); t(s.anomalies.every((a) => !a.montantC || a.prescrit) && s.total.certainC === 0, "plus de 3 ans : marqué prescrit, hors total"); }
// ZIP (deflate)
{ const z = await lireZip(fs.readFileSync(new URL("./lot/fichiers/photos-decembre-2025.zip", import.meta.url)).buffer); t(z.length === 8 && z[0].donnees[0] === 0xff && z[0].donnees[1] === 0xd8, "ZIP : 8 JPEG décompressés"); }
console.log(`${ok} réussis, ${ko} échoués`); process.exit(ko ? 1 : 0);
