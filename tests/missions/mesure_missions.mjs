// Mesure du calcul mission par mission : lit les PDF fictifs (pdf.js dans Chromium, 0 envoi), contrôle, puis compare à l'attendu calculé à part en Python.
// Usage : node mesure_missions.mjs   (BASE_URL=… pour l'aperçu en ligne)
import { createRequire } from "module";
import fs from "fs";
import { startServer } from "../server.mjs";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const dir = new URL("./", import.meta.url).pathname;
const V = JSON.parse(fs.readFileSync(dir + "verite_missions.json"));
const srv = process.env.BASE_URL ? null : await startServer(0);
const BASE = process.env.BASE_URL || `http://127.0.0.1:${srv.address().port}`;
const SIRET = { NORD: "111222333", SUD: "444555666" };
const cleJs = (k) => { const [ag, mat, num] = k.split("|"); return `siret${SIRET[ag]}|${mat}|${num}`; };
const fichiers = V.scenarios.map((s) => ({ name: s.pdf, b64: fs.readFileSync(dir + "fichiers/" + s.pdf).toString("base64") }));
const rep = { [cleJs("NORD|1000004|20030")]: "finie", [cleJs("SUD|1000015|20130")]: "finie", [cleJs("SUD|1000009|20080")]: "finie" };
const b = await chromium.launch(); const p = await b.newPage();
let envois = 0; p.on("request", (r) => { if (/workers\.dev/.test(r.url())) envois++; });
p.on("pageerror", (e) => console.log("pageerror", e.message));
await p.goto(BASE + "/404", { waitUntil: "domcontentloaded" });
const res = await p.evaluate(async ({ fichiers, rep }) => {
  const lot = await import("/js/v3/lot.js"), ctl = await import("/js/v3/controles.js"), ex = await import("/js/v3/explication.js");
  const files = fichiers.map((f) => ({ name: f.name, type: "application/pdf", arrayBuffer: async () => Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0)).buffer }));
  const pages = await lot.decouper(files);
  const r = await lot.lireLot(pages, { envoyer: async () => ({ status: 503, data: {} }) });
  const run = (reponses) => ctl.synthese(r.fiches, { aujourdhui: "2026-12", reponses });
  const s = run({}), s2 = run(rep);
  const slim = (s) => ({ total: s.total, anomalies: s.anomalies.map((a) => ({ code: a.code, cat: a.cat, montantC: a.montantC, certain: a.certain, etat: a.etat, mission: a.mission || null, ficheId: a.ficheId, mois: a.mois, titre: a.titre })),
    missions: s.missions.map((m) => ({ cle: m.cle, numero: m.numero, client: m.client, etat: m.etat, resume: m.resume, remDueC: m.remDueC, ifm: m.ifm, iccp: m.iccp, tauxDistincts: m.tauxDistincts, nbFiches: m.nbFiches, periodes: m.periodes, du: m.du, au: m.au, verifs: m.verifs.map((v) => ({ cle: v.cle, etat: v.etat, certain: v.certain, montantC: v.montantC, code: v.code })), calcul: m.calcul })) });
  const mois = [...new Set(r.fiches.map((f) => `${f.fiche.annee}-${String(f.fiche.mois).padStart(2, "0")}`))];
  const expl = Object.fromEntries(mois.map((m) => [m, ex.expliquerMois(m, r.fiches.filter((f) => f.salarie === "1000001" || m !== "2025-04"), s.missions, s.anomalies)?.phrases || null]));
  return { pages: pages.length, lusTexte: r.lusTexte, attente: r.attente.length, nbFiches: r.fiches.length, s: slim(s), s2: slim(s2), expl,
    fiches: r.fiches.map((f) => ({ id: f.id, salarie: f.salarie, per: `${f.fiche.annee}-${String(f.fiche.mois).padStart(2, "0")}`, doutes: f.doutes })) };
}, { fichiers, rep });
await b.close(); srv?.close();

const ok = [], ko = [];
const t = (c, msg) => (c ? ok : ko).push(msg);
const M = Object.fromEntries(res.s.missions.map((m) => [m.cle, m]));
const M2 = Object.fromEntries(res.s2.missions.map((m) => [m.cle, m]));
const near = (a, e, tol) => Math.abs(a - e) <= tol;
t(res.attente === 0 && envois === 0 && res.lusTexte === res.nbFiches, `lecture 100 % sur le téléphone : ${res.lusTexte}/${res.nbFiches} fiches lues, 0 photo à l'IA, ${envois} requête au service de lecture`);
t(res.nbFiches === 20, `nombre de fiches lues = ${res.nbFiches} (attendu 20)`);
const doutes = res.fiches.filter((f) => f.doutes.length && f.salarie !== "1000012"); // S11 : la ligne fausse est le cas à trouver, elle fait aussi un « doute » de lecture t(doutes.length === 0, `aucun doute de lecture sur les fiches fictives (${doutes.map((f) => f.per + " " + f.salarie + " " + f.doutes).join(" ; ")})`);
let planted = 0, found = 0, missed = [], wrong = [], falseAlerts = [], montants = 0, montantsOk = 0, montantsKo = [];
const att = V.attendu;
for (const [k, [niveau, quoi]] of Object.entries(att)) {
  const m = M[cleJs(k)]; const T = V.missions[k];
  if (!m) { missed.push(`${k} : mission non trouvée`); planted += niveau === "vert" ? 0 : 1; continue; }
  const nbAnos = m.verifs.filter((v) => v.etat !== "ok").length;
  const tol = 2 * T.n + 2;
  // valeurs recalculées
  montants++; const bon = near(m.remDueC, T.base, 3 * T.n) && (T.cdii || near(m.ifm.attenduC, T.due_ifm, tol)); bon ? montantsOk++ : montantsKo.push(`${k} brut ${m.remDueC}/${T.base} IFM ${m.ifm.attenduC}/${T.due_ifm}`);
  if (niveau === "vert") { if (nbAnos || m.etat !== "vert") falseAlerts.push(`${k} : ${m.verifs.map((v) => v.etat + " " + v.code + " " + v.montantC).join(", ")}`); continue; }
  planted++;
  if (m.etat === niveau) {
    found++;
    const rouges = m.verifs.filter((v) => v.etat === "rouge").reduce((s, v) => s + v.montantC, 0);
    const oranges = m.verifs.filter((v) => v.etat === "orange").reduce((s, v) => s + v.montantC, 0);
    let attendu = null;
    if (quoi === "ifm+iccp") attendu = T.gap_ifm + T.gap_iccp; else if (quoi === "iccp") attendu = T.gap_iccp; else if (quoi === "hs") attendu = 2500; else if (quoi === "ligne") attendu = 9000;
    if (niveau === "rouge") { montants++; near(rouges, attendu, tol + 2) ? montantsOk++ : montantsKo.push(`${k} manque sûr ${rouges} (attendu ${attendu})`); }
    if (niveau === "orange") { t(rouges === 0, `${k} : aucun 🔴 (rien de sûr)`); }
  } else wrong.push(`${k} : attendu ${niveau}, obtenu ${m.etat}`);
}
// 🟠 « IFM absente » : montant à vérifier = IFM manquante + 10 % de congés payés dessus
for (const k of ["NORD|1000004|20030", "SUD|1000015|20130"]) { const m = M[cleJs(k)], T = V.missions[k]; const o = m.verifs.filter((v) => v.etat === "orange").reduce((s, v) => s + v.montantC, 0); montants++; near(o, Math.round(T.gap_ifm * 1.1), 3) ? montantsOk++ : montantsKo.push(`${k} à vérifier ${o} (attendu ${Math.round(T.gap_ifm * 1.1)})`); }
// après réponse « terminée sans exception » : l'IFM absente devient 🔴 sûre
const ap = {};
for (const k of ["NORD|1000004|20030", "SUD|1000015|20130"]) { const m = M2[cleJs(k)], T = V.missions[k]; ap[k] = m ? m.etat : "?"; const r = m ? m.verifs.filter((v) => v.etat === "rouge").reduce((s, v) => s + v.montantC, 0) : 0; montants++; (m?.etat === "rouge" && near(r, Math.round(T.gap_ifm * 1.1), 3)) ? montantsOk++ : montantsKo.push(`${k} après réponse : ${m?.etat} ${r} (attendu rouge ${Math.round(T.gap_ifm * 1.1)})`); }
{ const k = "SUD|1000009|20080", m = M2[cleJs(k)], T = V.missions[k]; const rouge = m.verifs.filter((v) => v.etat === "rouge").reduce((s, v) => s + v.montantC, 0), orange = m.verifs.filter((v) => v.etat === "orange").reduce((s, v) => s + v.montantC, 0);
  const sansForm = Math.round((T.base - T.formation) / 10); const iccp = Math.round((T.base + sansForm) / 10); const attRouge = sansForm + iccp; const attOr = Math.round(T.formation / 10) + Math.round(T.formation / 10 / 10) * 0;
  montants++; near(rouge, attRouge, 4) ? montantsOk++ : montantsKo.push(`${k} après réponse (formation) : 🔴 ${rouge} (attendu ${attRouge})`); t(orange > 0, `${k} après réponse : la part « heures de formation » reste 🟠 (${orange / 100} €)`); void attOr; }
// plusieurs taux dans une mission : jamais une anomalie en soi
for (const k of ["SUD|1000003|20020", "NORD|1000002|20010", "NORD|1000001|20001", "NORD|1000001|20002"]) { const m = M[cleJs(k)]; t(m && m.etat === "vert", `${k} : taux différents (${m?.tauxDistincts.join(" puis ")}) → 🟢`); }
t(M[cleJs("SUD|1000003|20020")].tauxDistincts.length === 2, "S3 : deux taux lus dans la même mission (12,30 puis 12,60)");
t(M[cleJs("NORD|1000002|20010")].nbFiches === 2 && M[cleJs("NORD|1000002|20010")].periodes.length === 2, "S2 : une mission sur 2 fiches et 2 mois regroupée en UNE mission");
t(res.s.missions.filter((m) => /20001|20002/.test(m.numero)).length === 2, "S1 : 2 missions le même mois séparées");
t(M[cleJs("NORD|1000016|20140")].etat === "vert", "S15 : IFM payée une seule fois à la fin pour toute la mission → 🟢 (calcul sur la mission entière)");
// total de l'en-tête : seulement les 🔴
const rougeAttendu = [];
{ let att$ = 0; for (const [k, [niveau, quoi]] of Object.entries(att)) { if (niveau !== "rouge") continue; const T = V.missions[k]; att$ += quoi === "ifm+iccp" ? T.gap_ifm + T.gap_iccp : quoi === "iccp" ? T.gap_iccp : quoi === "hs" ? 2500 : 9000; }
  t(near(res.s.total.certainC, att$, 20), `en-tête = somme des manques sûrs calculés en Python : ${res.s.total.certainC / 100} € ≈ ${att$ / 100} €`); }
{ const tot = res.s.total.certainC; const somme = res.s.anomalies.filter((a) => a.certain).reduce((s, a) => s + a.montantC, 0); t(tot === somme, `l'en-tête compte uniquement les 🔴 : ${tot / 100} € = somme des anomalies sûres`); void rougeAttendu; }
// fausses alertes hors missions « vertes » : aucune anomalie inattendue (smic, retenues, relire…) sur les fiches
const inattendues = res.s.anomalies.filter((a) => !a.mission && a.etat !== "info" && !["fiche_manquante"].includes(a.code));
t(inattendues.length === 0, `aucune anomalie inattendue hors calcul mission (${inattendues.map((a) => a.code + " " + a.titre).join(" | ")})`);
// explication du mois
const ex = res.expl["2025-04"] || [];
const e1 = ex.join(" ").replace(/\u00a0/g, " ");
t(/Ce mois-ci, vous avez fait 2 missions/.test(e1), "explication : « Ce mois-ci, vous avez fait 2 missions »");
t(/120 h normales à 12,10 €/.test(e1) && /8 h supplémentaires à \+25 % \(15,125 €\)/.test(e1) && /40 h normales à 13,40 €/.test(e1), "explication : heures normales et sup avec chacun son taux");
t(/6 h de nuit/.test(e1) && /7 h le dimanche/.test(e1) && /7 h de jour férié/.test(e1) && /14 paniers à 2,70 €/.test(e1), "explication : nuit, dimanche, férié, paniers");
t(/Prime de fin de mission : 161,08 €/.test(e1) && /Congés payés : 177,19 €/.test(e1) && /Prime de fin de mission : 85,89 €/.test(e1), "explication : prime de fin de mission et congés payés de chaque mission");
t(/Total brut : 2 988,38 €/.test(e1) && /Net payé : 2 421,19 €/.test(e1), "explication : total brut et net payé");
t(/Ce qui colle/.test(e1) && /Ce qui manque/.test(e1), "explication : « ce qui colle » et « ce qui manque »");
const ex5 = (res.expl["2025-09"] || []).join(" ").replace(/\u00a0/g, " ");
t(/CET|compte épargne-temps/.test(ex5) && /absence|indemnité|trajet/.test((res.expl["2025-10"] || []).join(" ") + ex5), "explication : CET, trajet ou absence cités avec leur montant");

const sortie = {
  fiches_lues_sur_telephone: `${res.lusTexte}/${res.nbFiches}`, requetes_ia: envois,
  missions_attendues: Object.keys(att).length, missions_calculees: res.s.missions.length,
  anomalies_plantees: planted, trouvees_au_bon_niveau: found, manquees_ou_mauvais_niveau: planted - found, mauvais_niveau: wrong, manquees: missed,
  fausses_alertes_sur_missions_justes: falseAlerts.length, detail_fausses_alertes: falseAlerts,
  montants_comparés_a_python: `${montantsOk}/${montants}`, ecarts_montants: montantsKo,
  apres_reponse_mission_terminee: ap,
  total_en_tete_eur: res.s.total.certainC / 100, a_verifier_eur: res.s.total.aVerifierC / 100,
  controles_ok: ok.length, controles_ko: ko,
};
console.log(JSON.stringify(sortie, null, 1));
fs.writeFileSync(dir + "mesure-missions.json", JSON.stringify({ sortie, ok, ko, missions: res.s.missions, explication: res.expl }, null, 1));
if (ko.length || wrong.length || missed.length || falseAlerts.length || montantsKo.length) { console.log("ÉCHEC"); process.exit(1); }
console.log("PROUVÉ : " + ok.length + " contrôles, 0 échec");
