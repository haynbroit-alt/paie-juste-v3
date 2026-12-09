// Tests de non-régression sur de VRAIES fiches PROMAN (2022-2026), lues avec le code de l'appli dans Chromium (pdf.js, positions des cases).
// Le PDF contient des données personnelles : il reste HORS du dépôt. Usage : PROMAN_PDF=/chemin/lot.pdf node tests/proman/test_proman.mjs
// Sans PDF : le test le dit (INCONNU) et s'arrête sans échec. Aucun envoi IA (lecture photo simulée en 503). N'affiche aucun identifiant personnel.
import { createRequire } from "module";
import fs from "fs";
import { startServer } from "../server.mjs";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const PDF = process.env.PROMAN_PDF || new URL("../../../lot1.pdf", import.meta.url).pathname;
if (!fs.existsSync(PDF)) { console.log("INCONNU : PDF des fiches PROMAN absent (" + "PROMAN_PDF" + ")"); process.exit(0); }
const srv = await startServer(0);
const b = await chromium.launch(); const p = await b.newPage();
p.on("pageerror", (e) => console.log("pageerror", e.message));
await p.goto("http://127.0.0.1:" + srv.address().port + "/404", { waitUntil: "domcontentloaded" });
const res = await p.evaluate(async ({ b64 }) => {
  const lot = await import("/js/v3/lot.js"), ctl = await import("/js/v3/controles.js"), tk = await import("/js/v3/ticket.js");
  const file = { name: "lot.pdf", type: "application/pdf", arrayBuffer: async () => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer };
  const pages = await lot.decouper([file]);
  const r = await lot.lireLot(pages, { envoyer: async () => ({ status: 503, data: {} }) });
  const s = ctl.synthese(r.fiches, { aujourdhui: "2026-12" });
  return { nbPages: pages.length, attente: r.attente.length, fiches: r.fiches.map((f) => {
    const t = tk.faireTicket(f, s.missions), z = tk.resumeFiche(f, s);
    return { ref: f.ref, mois: z.mois, brutF: f.fiche.brut, netF: f.fiche.net_paye ?? f.fiche.net_avant_impot, brutC: t.brutC, netC: t.netC, brutEtat: t.brutEtat, netEtat: t.netEtat,
      cotisC: -t.retenuesTotalC, totalCotisC: t.totalCotisC, cotisOk: t.cotisOk, parCat: t.parCat, nsC: t.nsC, nsRecapC: t.nsRecapC, nsOk: t.nsOk, acompteC: t.acompteC,
      ns: t.nonSoumis.map((x) => ({ nom: x.nom, c: x.montantC })), articles: t.articles.map((a) => ({ nom: a.nom, detail: a.detail, c: a.montantC, type: a.type })),
      hs: t.hs, residuel: t.residuelCotis, retenuesNoms: t.retenues.map((g) => g.nom),
      anomalies: s.anomalies.filter((a) => a.ficheId === f.id && a.niveau !== "info").map((a) => ({ code: a.code, etat: a.etat, c: a.montantC })), resume: { etat: z.etat, pourquoi: z.pourquoi, manqueC: z.manqueC } };
  }) };
}, { b64: fs.readFileSync(PDF).toString("base64") });
await b.close(); srv.close();

let ok = 0, ko = 0;
const t = (cond, msg) => { if (cond) ok++; else ko++; console.log((cond ? "PROUVÉ " : "ÉCHEC  ") + msg); };
const e = (c) => (c == null ? "?" : (c / 100).toFixed(2).replace(".", ",") + " €");
const FM = (mois) => res.fiches.find((f) => f.mois === mois); // sélection par mois (les numéros de bulletin réels ne sont pas dans le dépôt)
const cat = (f, k) => -(f.parCat[k] || 0);
const hsMax = (f) => Math.max(0, ...f.hs.map((h) => h.ecartC));

// 1) Août 2026
{ const f = FM("août 2026"); t(!!f, "août 2026 : bulletin trouvé");
  if (f) {
    t(f.mois === "août 2026", "août : mois = " + f.mois);
    t(f.brutC === 111999, "août : brut = " + e(f.brutC));
    t(f.cotisC === 25140 && f.cotisOk, "août : cotisations salarié = " + e(f.cotisC) + " (total imprimé " + e(f.totalCotisC) + ")");
    t(f.nsC === 12231 && f.nsOk, "août : non soumis = " + e(f.nsC) + " (case du bas " + e(f.nsRecapC) + ")");
    t(f.netC === 99090, "août : net = " + e(f.netC));
    t(f.hs.length === 1 && hsMax(f) === 0 && /1 h × 18,75/.test(f.hs[0].detail.replace(/\u00a0/g, " ")), "août : écart heures sup' = " + e(hsMax(f)) + " (" + (f.hs[0]?.detail || "").replace(/\u00a0/g, " ") + ")");
  } }
// 2) Septembre 2026
{ const f = FM("sept. 2026"); t(!!f, "sept. 2026 : bulletin trouvé");
  if (f) {
    t(f.mois === "sept. 2026", "sept. : mois = " + f.mois + " (distinct d'août : " + (FM("août 2026") !== f) + ")");
    t(f.brutC === 260000, "sept. : brut = " + e(f.brutC));
    t(f.cotisC === 56855 && f.cotisOk, "sept. : cotisations salarié = " + e(f.cotisC));
    t(f.nsC === 27499 && f.nsOk, "sept. : non soumis = " + e(f.nsC));
    t(f.acompteC === 50000, "sept. : acompte = " + e(f.acompteC));
    t(f.netC === 180644 && f.netEtat === "ok", "sept. : net = " + e(f.netC) + " (recalcul " + f.netEtat + ")");
    t(hsMax(f) <= 5 && hsMax(f) === 4 && !f.anomalies.some((a) => /hs/.test(a.code)), "sept. : écart heures sup' = " + e(hsMax(f)) + " (≤ 0,05 €, sans alerte)");
  } }
// 3) Novembre 2026
{ const f = FM("nov. 2026"); t(!!f, "nov. 2026 : bulletin trouvé");
  if (f) {
    t(f.mois === "nov. 2026", "nov. : mois = " + f.mois);
    t(f.brutC === 30051, "nov. : brut = " + e(f.brutC));
    t(f.cotisC === 6803 && f.cotisOk, "nov. : cotisations salarié = " + e(f.cotisC));
    t(cat(f, "retraite") === 3635, "nov. : retraite = " + e(cat(f, "retraite")));
    t(cat(f, "sante") + cat(f, "mutuelle") === 272, "nov. : santé / prévoyance = " + e(cat(f, "sante") + cat(f, "mutuelle")));
    t(cat(f, "csg_crds") === 2896, "nov. : CSG/CRDS = " + e(cat(f, "csg_crds")));
    t(cat(f, "chomage") === 0, "nov. : chômage salarié = " + e(cat(f, "chomage")));
    t(cat(f, "autre") === 0 && !f.retenuesNoms.includes("Autres retenues"), "nov. : autres retenues = " + e(cat(f, "autre")) + " (pas de ligne d'équilibrage)");
    t(cat(f, "reduction") === 0, "nov. : réduction heures sup = " + e(cat(f, "reduction")) + " (l'allègement employeur -64,46 € n'est pas compté)");
    const dep = f.ns.find((x) => /deplacement/i.test(x.nom)), pan = f.ns.find((x) => /rest/i.test(x.nom));
    t(f.nsC === 4009 && dep?.c === 1929 && pan?.c === 2080 && f.ns.length === 2, "nov. : non soumis = " + e(f.nsC) + " (" + e(dep?.c) + " déplacement + " + e(pan?.c) + " panier)");
    t(f.articles.some((a) => /trajet/i.test(a.nom) && a.c === 1314) && !f.ns.some((x) => /trajet/i.test(x.nom)), "nov. : prime de trajet 13,14 € dans le brut, pas dans les non soumis");
    t(f.netC === 27257, "nov. : net = " + e(f.netC));
    const cet = f.articles.filter((a) => a.type === "cet");
    t(cet.length === 2 && cet.every((a) => /^Mise en CET \(épargne\)/.test(a.nom)) && cet.every((a) => a.c < 0) && !cet.some((a) => /390281|399309/.test(a.detail)), "nov. : CET = " + cet.map((a) => a.nom + " " + e(a.c)).join(" ; "));
    const ifm = f.articles.find((a) => a.type === "ifm"), cp = f.articles.find((a) => a.type === "iccp");
    t(/10,00\s%/.test((ifm?.detail || "").replace(/\u00a0/g, " ")) && /10,00\s%/.test((cp?.detail || "").replace(/\u00a0/g, " ")), "nov. : taux 390 / 399 en % : " + (ifm?.detail || "").replace(/\u00a0/g, " ") + " ; " + (cp?.detail || "").replace(/\u00a0/g, " "));
  } }
// 4) Toutes les fiches : totaux exacts, colonnes justes, aucune alerte inventée
for (const f of res.fiches) {
  t(f.brutC === Math.round(f.brutF * 100) && f.brutEtat === "ok", f.mois + " (" + (res.fiches.indexOf(f) + 1) + "/" + res.fiches.length + ") : brut = fiche (" + e(f.brutC) + ", somme des lignes " + f.brutEtat + ")");
  t(f.netC === Math.round(f.netF * 100) && f.netEtat === "ok", f.mois + " : net = fiche (" + e(f.netC) + ", recalcul " + f.netEtat + ")");
  t(f.cotisOk === true, f.mois + " : part salarié = total des cotisations imprimé (" + e(f.cotisC) + ")");
  t(f.nsOk !== false, f.mois + " : non soumis = case du bas (" + e(f.nsC) + " / " + e(f.nsRecapC) + ")");
  t(f.anomalies.length === 0 && f.resume.etat === "vert", f.mois + " : aucune alerte (" + (f.anomalies.map((a) => a.code + " " + e(a.c)).join(", ") || "rien ne manque") + ")");
}
t(res.fiches.length === 12 && new Set(res.fiches.map((f) => f.ref)).size === 12, "un PDF de " + res.nbPages + " pages = " + res.fiches.length + " bulletins distincts");
console.log((ko ? "ÉCHEC" : "PROUVÉ") + " : " + ok + " contrôles, " + ko + " échec");
process.exit(ko ? 1 : 0);
