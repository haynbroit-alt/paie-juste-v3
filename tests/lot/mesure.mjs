// Mesure de détection sur le lot synthétique : lit les VRAIS fichiers (PDF, ZIP) dans Chromium avec les modules de l'appli,
// contrôle (loi + contrat + pointage), puis compare aux anomalies plantées.
// Usage : node mesure.mjs [--ia-simulee]   (par défaut les photos ne sont PAS envoyées : elles « attendent ») ; BASE_URL=… pour l'aperçu.
import { createRequire } from "module";
import fs from "fs";
import { startServer } from "../server.mjs";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const V = JSON.parse(fs.readFileSync(new URL("./verite_lot.json", import.meta.url)));
const srv = process.env.BASE_URL ? null : await startServer(0);
const BASE = process.env.BASE_URL || `http://127.0.0.1:${srv.address().port}`;
const DIR = new URL("./fichiers/", import.meta.url).pathname;
const fichiers = fs.readdirSync(DIR).filter((f) => f !== "contrat.pdf").map((f) => ({ name: f, type: f.endsWith(".pdf") ? "application/pdf" : "application/zip", b64: fs.readFileSync(DIR + f).toString("base64") }));
const iaSimulee = process.argv.includes("--ia-simulee");
const b = await chromium.launch(); const p = await b.newPage();
p.on("pageerror", (e) => console.log("pageerror", e.message));
await p.goto(BASE + "/404", { waitUntil: "domcontentloaded" });
const t0 = Date.now();
const res = await p.evaluate(async ({ fichiers, V, iaSimulee }) => {
  const lot = await import("/js/v3/lot.js"), ctl = await import("/js/v3/controles.js"), pt = await import("/js/v3/pointage.js");
  const files = fichiers.map((f) => ({ name: f.name, type: f.type, arrayBuffer: async () => Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0)).buffer }));
  const pages = await lot.decouper(files);
  const envoyer = async () => ({ status: 503, data: { erreur: "service_non_configure" } });
  const r = await lot.lireLot(pages, { envoyer });
  const jours = pt.journeesEffectives(V.pointages.map((x) => ({ type: "journee", ...x })));
  const s = ctl.synthese(r.fiches, { contrat: V.contrat, jours, aujourdhui: "2026-12" });
  return { pages: pages.length, r: { lusTexte: r.lusTexte, attente: r.attente.length, ignorees: r.ignorees, erreurs: r.erreurs }, fiches: r.fiches.map((f) => ({ id: f.id, ref: f.ref, employeur: f.employeur, fiche: f.fiche })), s };
}, { fichiers, V, iaSimulee });
const ms = Date.now() - t0;
await b.close(); srv?.close();
// lecture : champs comparés à la vérité (par numéro de bulletin)
const parRef = new Map(V.fiches.map((f) => [f.ref, f]));
let champsOk = 0, champs = 0; const fautesLecture = [];
for (const f of res.fiches) {
  const v = parRef.get(f.ref); if (!v) { fautesLecture.push("ref inconnue " + f.ref); continue; }
  const cmp = [["brut", f.fiche.brut, v.brut / 100], ["net_avant_impot", f.fiche.net_avant_impot, v.net_avant_impot / 100], ["heures_base", f.fiche.heures_base, v.heures_base], ["taux_horaire", f.fiche.taux_horaire, v.taux], ["salaire_base", f.fiche.salaire_base, v.salaire_base / 100],
    ["hs25_heures", f.fiche.hs25_heures || 0, v.hs25], ["indemnite_fin", f.fiche.indemnite_fin || 0, v.fin / 100], ["indemnite_conges", f.fiche.indemnite_conges || 0, v.iccp / 100], ["periode", `${f.fiche.annee}-${String(f.fiche.mois).padStart(2, "0")}`, v.periode]];
  for (const [k, a, e] of cmp) { champs++; if (typeof e === "string" ? a === e : Math.abs((a ?? -1) - e) < 0.006) champsOk++; else fautesLecture.push(`${f.ref}.${k}: lu ${a} attendu ${e}`); }
}
// détection : anomalies par fiche (via l'id → ref)
const refDe = new Map(res.fiches.map((f) => [f.id, f.ref]));
const ATTENDU = { hs10: ["hs_majoration"], sous_smic: ["smic"], iccp_sans_fin: ["conges"], fin_absente: ["fin"], taux_contrat: ["taux_contrat"], retenues: ["retenues"], heures_contrat: ["heures_contrat"], hs50: ["hs50"], pointage_hs: ["pointage_hs", "pointage_bord"] };
const plantes = V.fiches.filter((f) => f.erreur && !f.photo);
const trouves = [], manques = [], fausses = [], petitsOrange = []; // petitsOrange : erreurs plantées de quelques euros, signalées 🟠 « petit écart » (tolérance d'arrondi), non comptées
const anoParRef = new Map();
for (const a of res.s.anomalies) { const ref = a.ficheId ? refDe.get(a.ficheId) : null; if (!ref) continue; if (!anoParRef.has(ref)) anoParRef.set(ref, []); anoParRef.get(ref).push(a); }
for (const f of plantes) { const codes = (anoParRef.get(f.ref) || []).map((a) => a.code); (ATTENDU[f.erreur].some((c) => codes.includes(c)) ? trouves : codes.includes("petit_ecart") ? petitsOrange : manques).push(`${f.ref} ${f.erreur} → [${codes}]`); }
for (const [ref, as] of anoParRef) { const v = parRef.get(ref); for (const a of as) { if (a.niveau === "info" || !a.montantC) continue; if (a.code === "petit_ecart" && v?.erreur) continue; if (!v?.erreur || !ATTENDU[v.erreur].includes(a.code) && !(v.erreur === "fin_absente" && a.code === "conges") && !(v.erreur === "sous_smic" && ["fin", "conges", "hs_majoration"].includes(a.code))) fausses.push(`${ref} ${a.code} ${a.montantC / 100} € (${v?.erreur || "fiche juste"})`); } }
// montants : l'appli contre la référence Python indépendante, fiche par fiche
const ecartsMontant = []; let sommeAppli = 0, sommeRef = 0;
for (const [ref, attendu] of Object.entries(V.manques_attendus_c || {})) {
  const v = parRef.get(ref); if (v.photo) continue;
  const app = (anoParRef.get(ref) || []).filter((a) => a.certain && a.montantC).reduce((s, a) => s + a.montantC, 0);
  sommeAppli += app; sommeRef += attendu; if (Math.abs(app - attendu) > 1) ecartsMontant.push(`${ref} ${v.erreur}: appli ${app / 100} réf ${attendu / 100}`);
}
const infos = res.s.anomalies.filter((a) => a.niveau === "info").map((a) => `${a.code} ${a.mois}`);
const sortie = { pages: res.pages, fiches_lues_sur_appareil: res.r.lusTexte, photos_en_attente: res.r.attente, pages_ignorees: res.r.ignorees.length, erreurs: res.r.erreurs.length,
  champs_justes: `${champsOk}/${champs}`, anomalies_plantees_texte: plantes.length, trouvees_rouge: trouves.length, trouvees_orange_petit_ecart: petitsOrange.length, manquees: manques.length, fausses_alertes: fausses.length,
  doublon_detecte: infos.some((x) => x.startsWith("doublon")), fiche_manquante_detectee: infos.includes("fiche_manquante 2026-08"),
  montants_identiques_a_la_reference: `${Object.keys(V.manques_attendus_c || {}).filter((r) => !parRef.get(r).photo).length - ecartsMontant.length}/${Object.keys(V.manques_attendus_c || {}).filter((r) => !parRef.get(r).photo).length}`, somme_appli_eur: sommeAppli / 100, somme_reference_eur: sommeRef / 100,
  total_certain_eur: res.s.total.certainC / 100, a_verifier_eur: res.s.total.aVerifierC / 100, par_categorie_eur: Object.fromEntries(Object.entries(res.s.total.parCat).map(([k, v]) => [k, v / 100])), duree_ms: ms };
console.log(JSON.stringify(sortie, null, 1));
if (manques.length) console.log("MANQUÉES", manques); if (fausses.length) console.log("FAUSSES", fausses.slice(0, 30)); if (fautesLecture.length) console.log("LECTURE", fautesLecture.slice(0, 30));
console.log("infos", infos); if (ecartsMontant.length) console.log("ÉCARTS MONTANT", ecartsMontant);
fs.writeFileSync(new URL("./mesure-texte.json", import.meta.url), JSON.stringify({ sortie, ecartsMontant, manques, fausses, fautesLecture, infos, trouves }, null, 1));
