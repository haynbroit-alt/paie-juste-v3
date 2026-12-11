// Régression « lectures pas crédibles » — DONNÉES 100 % FICTIVES (aucune vraie fiche, aucun vrai nom ni numéro).
// Reproduit : (1) un taux de 1,00 €/h mal lu, (2) de petits écarts d'arrondi, (3) de vrais écarts d'indemnités qui restent 🔴,
// (4) le motif de lecture qui avait envoyé des PDF avec texte à l'IA : rubriques de plusieurs contrats, colonne calendrier, fiche sur 2 pages,
// montant « base × taux » pris pour des heures (CET), (5) deux fiches du même mois de deux employeurs/matricules, (6) la correction en un geste.
import { createRequire } from "node:module";
import { startServer } from "./server.mjs";
import { analyserFiche, verifierPlausibilite } from "../public/js/fiche.js";
import { synthese } from "../public/js/v3/controles.js";
import { lireTexteFiche } from "../public/js/v3/bulletin.js";
import { fusionnerSuites, douteux } from "../public/js/v3/lot.js";
let pass = 0, fail = 0; const echecs = [];
const t = (cond, nom, info = "") => { if (cond) pass++; else { fail++; echecs.push(nom + (info ? " : " + info : "")); } };

const base = (o = {}) => { const f = { est_fiche_de_paie: true, lisible: true, mois: 5, annee: 2025, type_contrat: "interim", cadre: false, alsace_moselle: false, heures_base: 150, taux_horaire: 15, salaire_base: 2250,
  hs25_heures: null, hs25_montant: null, hs50_heures: null, hs50_montant: null, hc10_heures: null, hc10_montant: null, hc25_heures: null, hc25_montant: null, primes: null, absences: null,
  indemnite_fin: null, indemnite_conges: null, brut: 2250, mutuelle: null, net_avant_impot: null, taux_pas: null, net_paye: null, ...o };
  return f; };
const it = (id, fiche, extra = {}) => ({ id, fiche, employeur: "AGENCE FICTIVE", ref: null, ...extra });
const sure = (s) => s.total.certainC, codes = (s) => s.anomalies.map((a) => a.code);

// ---- 1) taux de 1,00 €/h mal lu (heures = un montant, taux = 1,000) : jamais une accusation
{
  const f = base({ heures_base: 358.5, taux_horaire: 1.0, salaire_base: 358.5, brut: 358.5 });
  const s = synthese([it("a", f)], { aujourdhui: "2026-12" });
  t(sure(s) === 0, "1,00 €/h : rien dans le total sûr", String(sure(s)));
  t(!codes(s).includes("smic") && codes(s).includes("a_relire"), "1,00 €/h : « à relire » et pas « sous le SMIC »", codes(s).join());
  t(s.anomalies.filter((a) => a.code === "a_relire").every((a) => a.etat === "relire" && a.niveau === "orange" && a.montantC === 0), "1,00 €/h : état 🟠, montant non affiché");
  t(s.anomalies.some((a) => a.champ === "taux_horaire") && s.anomalies.some((a) => a.champ === "heures_base"), "taux ET heures signalés à relire");
  // même taux, mais tout le reste crédible : 1,00 € est TOUJOURS sous 50 % du SMIC
  t(verifierPlausibilite(base({ taux_horaire: 5.9, salaire_base: 885 }), 11.88).some((x) => x.code === "taux") && verifierPlausibilite(base({ taux_horaire: 6.0, salaire_base: 900, brut: 900 }), 11.88).every((x) => x.code !== "taux"), "seuil 50 % du SMIC");
  t(verifierPlausibilite(base({ taux_horaire: 400, salaire_base: 60000, brut: 60000 }), 11.88).some((x) => x.code === "taux"), "taux au-dessus du plafond");
}
// ---- 2) tolérance d'arrondi : 1,00 / 1,93 / 5,20 / 12,50 € d'écart sur la base (144,5 h à 15 €/h = 2 167,50 €)
for (const [ecart, attendu] of [[1.0, "rien"], [1.93, "rien"], [5.2, "orange"], [12.5, "orange"], [60, "rouge"]]) {
  const paye = Math.round((2167.5 - ecart) * 100) / 100;
  const f = base({ heures_base: 144.5, taux_horaire: 15, salaire_base: paye, brut: paye });
  const s = synthese([it("b", f)], { aujourdhui: "2026-12" });
  const etats = s.anomalies.filter((a) => a.cat === "base").map((a) => a.etat);
  const obtenu = !etats.length ? "rien" : etats.includes("rouge") ? "rouge" : "orange";
  t(obtenu === attendu, `écart de base ${ecart} € → ${attendu}`, `${obtenu} ${etats}`);
  if (attendu !== "rouge") t(sure(s) === 0, `écart ${ecart} € : jamais dans le total sûr`, String(sure(s)));
}
// ---- 3) vrais écarts d'indemnités : restent 🔴 et comptés (fiche d'intérim cohérente, 10 % + 10 %)
{
  const b = 2250, fin = 225, iccp = 247.5;
  const bonne = base({ indemnite_fin: fin, indemnite_conges: iccp, brut: b + fin + iccp });
  t(synthese([it("c0", bonne)], { aujourdhui: "2026-12" }).anomalies.filter((a) => a.montantC).length === 0, "fiche juste : rien à signaler");
  const sans = base({ indemnite_fin: 0, indemnite_conges: 225, brut: b + 225 }); // fin de mission absente
  const s1 = synthese([it("c1", sans)], { aujourdhui: "2026-12" });
  t(s1.anomalies.some((a) => a.code === "fin" && a.etat === "rouge" && a.certain) && sure(s1) >= 20000, "IFM absente : 🔴 et comptée", `${codes(s1)} ${sure(s1)}`);
  const bas = base({ indemnite_fin: fin, indemnite_conges: 225, brut: b + fin + 225 }); // ICCP calculée sans l'IFM
  const s2 = synthese([it("c2", bas)], { aujourdhui: "2026-12" });
  t(s2.anomalies.some((a) => a.code === "conges" && a.etat === "rouge") && sure(s2) >= 2000, "ICCP trop basse : 🔴 et comptée", `${codes(s2)} ${sure(s2)}`);
  // les deux ensemble avec une fiche à relire à côté : le total sûr ne bouge pas
  const s3 = synthese([it("c3", sans), it("c4", base({ heures_base: 358.5, taux_horaire: 1, salaire_base: 358.5, brut: 358.5 }), { salarie: "X" })], { aujourdhui: "2026-12" });
  t(sure(s3) === sure(s1), "une fiche à relire ne change pas le total sûr");
}
// ---- 4) brut ≠ somme des lignes → à relire (aucune accusation sur cette fiche)
{
  const f = base({ indemnite_fin: 0, indemnite_conges: 225, brut: 2900 });
  const s = synthese([it("d", f)], { aujourdhui: "2026-12" });
  t(codes(s).includes("a_relire") && sure(s) === 0 && s.anomalies.some((a) => a.probleme === "brut_incoherent"), "brut ≠ lignes : à relire, rien de compté", codes(s).join());
}
// ---- 5) recoupement entre mois voisins : un taux très différent des autres mois du même employeur
{
  const mois = [1, 2, 3, 4].map((m) => it("m" + m, base({ mois: m, annee: 2026 }), { salarie: "S1" }));
  const isole = it("m5", base({ mois: 5, annee: 2026, taux_horaire: 7.5, salaire_base: 1125, brut: 1125 }), { salarie: "S1" });
  const s = synthese([...mois, isole], { aujourdhui: "2026-12" });
  t(s.anomalies.some((a) => a.probleme === "taux_isole" && a.ficheId === "m5") && sure(s) === 0, "taux isolé vs mois voisins : à relire", codes(s).join());
}
// ---- 6) correction en un geste : valeur corrigée → recalcul ; valeur confirmée → plus « à relire »
{
  const f = base({ heures_base: 358.5, taux_horaire: 1.0, salaire_base: 358.5, brut: 358.5 });
  const corrige = { ...f, heures_base: 24, taux_horaire: 14.94, salaire_base: 358.5, confirme: ["taux_horaire", "heures_base"] };
  const s = synthese([it("e", corrige)], { aujourdhui: "2026-12" });
  t(!codes(s).includes("a_relire"), "après correction : plus à relire", codes(s).join());
  t(verifierPlausibilite({ ...f, confirme: true }, 11.88).length === 0, "confirmé en entier : cru");
}
// ---- 7) lecture locale d'un texte de paie à plusieurs contrats (motif réel, valeurs et noms inventés)
const SEP = "   ";
const L = (...c) => c.join(SEP);
const page1 = (s) => [
  "BULLETIN DE PAYE", "Période de paye", "du 01/05/2025 au 31/05/2025", "Convention Travail Temporaire", "AGENCE FICTIVE SARL", "1 RUE DES TESTS", "75000 VILLEFICTIVE",
  L("Salarié", s), L("N° sécu. soc.", "1 00 00 00 000 000 00"), L("Siret :", "11122233300017", "Naf 7820Z"),
  L("N°", "Rubrique", "Base", "Taux", "Payer", "Retenir", "Patronales", "Calendrier"),
  L("Contrat 10001 CHANTIER A", "F 01/05/2025 16/05/2025", "J 01"),
  L("1100 Hrs travaillées", "70,000", "V 02"),
  L("1110 Hrs normales °", "70,000", "14,550", "1 018,50", "S 03", "7,50"),
  L("1522 Panier Jour Soumis", "9,000", "2,700", "24,30", "D 04", "7,50"),
  L("1900 IFM", "1 042,800", "0,100", "104,28", "L 05", "7,50"),
  L("1910 ICP", "1 147,080", "0,100", "114,71", "M 06"),
  L("1921 CET Acquis ~", "218,990", "1,000", "-218,99", "M 07"),
  L("Contrat 10002 CHANTIER B", "F 19/05/2025 31/05/2025", "J 08"),
  L("1110 Hrs normales °", "63,000", "14,550", "916,65", "V 09", "7,50"),
  L("1120 .Hrs Sup 125%", "6,500", "18,190", "118,24", "S 10"),
  L("1900 IFM", "1 034,890", "0,100", "103,49", "D 11", "7,50"),
  L("1910 ICP", "1 138,380", "0,100", "113,84", "L 12"),
  L("Total Brut total *", "2 295,02", "D 13"),
];
const page2 = (s) => [
  "BULLETIN DE PAYE", "Période de paye", "du 01/05/2025 au 31/05/2025", L("Salarié", s),
  L("Sécurité sociale - Maladie", "2 295,020", "-16,52"), L("Complémentaire santé", "40,000", "-9,60"),
  L("Total des cotisations et contributions", "-480,00", "-300,00"),
  L("Total NET A PAYER AVANT IMPOTS SUR LE REVENU", "1 723,19"),
  L("5275 Indem. de panier BTP", "9,000", "10,300", "92,70", "10001"),
  L("Payé par Virement le 31/05/25", "Net à payer 1 623,19 Eur", "1 623,19"),
  L("Cumuls", "Hrs travaillées", "Salaire brut", "Net imposable"),
];
{
  const brut = [...page1("1234567"), ...page2("1234567")].join("\n");
  const r = lireTexteFiche(brut), f = r.fiche;
  t(f.mois === 5 && f.annee === 2025, "période lue sur deux lignes (« Période de paye » puis « du … au … »)", `${f.mois}/${f.annee}`);
  t(f.brut === 2295.02 && f.net_avant_impot === 1723.19, "brut et net lus malgré la colonne calendrier", `${f.brut} ${f.net_avant_impot}`);
  t(f.heures_base === 133 && f.taux_horaire === 14.55 && f.salaire_base === 1935.15, "heures et base additionnées sur 2 contrats", `${f.heures_base} ${f.taux_horaire} ${f.salaire_base}`);
  t(f.indemnite_fin === 207.77 && f.indemnite_conges === 228.55, "IFM et ICP lues (« ICP » = congés payés)", `${f.indemnite_fin} ${f.indemnite_conges}`);
  t(f.hs25_heures === 6.5 && f.hs25_montant === 118.24, "heures sup +25 % lues");
  t(f.primes === 24.3 && f.autres_lignes === -218.99, "panier soumis = prime ; CET acquis (négatif) = autre ligne", `${f.primes} ${f.autres_lignes}`);
  t(douteux(f).length === 0, "tout concorde (aucun doute) : lue sur le téléphone, 0 envoi", douteux(f).join());
  t(r.salarie === "1234567" && /^SIRET 111222333/.test(r.employeur), "matricule et employeur-clé repérés", `${r.salarie} ${r.employeur}`);
  // un CET « pris » (base 358,500 × taux 1,000) : ce n'est ni des heures ni un taux horaire
  const cet = lireTexteFiche(["BULLETIN DE PAYE", "Période de paye", "du 01/05/2025 au 31/05/2025", L("Salarié", "7654321"), L("Contrat 20001 X", "F 01/05/2025 31/05/2025"), L("1922 CET Pris", "358,500", "1,000", "358,50"), L("Total Brut total *", "358,50"),
    L("Total NET A PAYER AVANT IMPOTS SUR LE REVENU", "280,00"), L("Net à payer", "250,00")].join("\n")).fiche;
  t(cet.brut === 358.5 && cet.taux_horaire === null && cet.heures_base === null && cet.autres_lignes === 358.5, "CET pris : jamais lu comme 358,5 h à 1,00 €/h", `${cet.heures_base} ${cet.taux_horaire}`);
  // fiche sur 2 pages : lue ensemble ; deux fiches du même mois (deux matricules) restent séparées
  const mk = (s, fichier) => [{ fichier, page: 1, nom: fichier + " · page 1", texte: page1(s).join("\n") }, { fichier, page: 2, nom: fichier + " · page 2", texte: page2(s).join("\n") }];
  const groupes = await fusionnerSuites([...mk("1234567", "a.pdf"), ...mk("7654321", "b.pdf")]);
  t(groupes.length === 2 && groupes.every((g) => /pages 1-2/.test(g.nom)), "2 pages d'une même fiche → 1 fiche (par fichier)", groupes.map((g) => g.nom).join());
  const items = groupes.map((g, i) => { const x = lireTexteFiche(g.texte); return { id: "g" + i, ref: x.ref, salarie: x.salarie, employeur: x.employeur, debut: x.debut, fiche: x.fiche }; });
  const s = synthese(items, { aujourdhui: "2026-12" });
  t(s.nbFiches === 2 && s.nbDoublons === 0, "même mois, deux matricules : 2 fiches distinctes (pas de fusion)", `${s.nbFiches} ${s.nbDoublons}`);
  t(!codes(s).includes("smic") && !codes(s).includes("a_relire"), "aucune fausse accusation sur ce motif", codes(s).join());
  const s1 = synthese([items[0], { ...items[0], id: "g9" }], { aujourdhui: "2026-12" });
  t(s1.nbDoublons === 1, "vrai doublon (même fiche ajoutée 2 fois) : compté une fois");
}

// ---- 8) navigateur : PDF fictif à cellules positionnées, 2 pages, lu par pdf.js SANS aucun envoi ; puis correction en un geste dans l'appli
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const srv = process.env.BASE_URL ? null : await startServer(0);
const BASE = process.env.BASE_URL || `http://127.0.0.1:${srv.address().port}`;
const b = await chromium.launch();
{
  const cx = [30, 300, 380, 440, 500, 540]; // colonnes
  const html = (pages) => `<html><body style="margin:0;font:10px Arial">${pages.map((lignes) => `<div style="position:relative;width:595px;height:841px;page-break-after:always">${lignes.map((l, i) =>
    l.split(SEP).map((c, j) => `<span style="position:absolute;top:${20 + i * 12}px;left:${j === 0 ? 20 : 200 + j * 55}px;white-space:pre">${c.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</span>`).join("")).join("")}</div>`).join("")}</body></html>`;
  const pg = await b.newPage();
  await pg.setContent(html([page1("1234567"), page2("1234567")]));
  const pdf = await pg.pdf({ width: "595px", height: "841px", printBackground: true });
  await pg.close();
  const ctx = await b.newContext({ viewport: { width: 360, height: 740 }, locale: "fr-FR" }); const p = await ctx.newPage();
  let posts = 0; await p.route("https://paie-juste-lecture.lasto.workers.dev/**", (r) => { posts++; r.abort(); });
  await p.goto(BASE + "/app", { waitUntil: "networkidle" });
  const r = await p.evaluate(async (b64) => {
    const lot = await import("/js/v3/lot.js"), ctl = await import("/js/v3/controles.js");
    const file = { name: "fiche-fictive.pdf", type: "application/pdf", arrayBuffer: async () => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer };
    const pages = await lot.decouper([file]);
    const out = await lot.lireLot(pages, { envoyer: async () => { throw new Error("aucun envoi attendu"); } });
    const s = ctl.synthese(out.fiches, { aujourdhui: "2026-12" });
    return { pages: pages.length, fiches: out.fiches.length, lusTexte: out.lusTexte, lusIA: out.lusIA, attente: out.attente.length, f: out.fiches[0]?.fiche, nom: out.fiches[0]?.nom, anos: s.anomalies.map((a) => a.code), sure: s.total.certainC };
  }, pdf.toString("base64"));
  t(r.pages === 2 && r.fiches === 1 && r.lusTexte === 1 && r.lusIA === 0 && r.attente === 0, "PDF à cellules positionnées : 2 pages → 1 fiche lue sur le téléphone, 0 IA", JSON.stringify({ ...r, f: undefined }));
  t(r.f && r.f.mois === 5 && r.f.brut === 2295.02 && r.f.salaire_base === 1935.15 && r.f.indemnite_fin === 207.77, "pdf.js : champs lus", JSON.stringify(r.f && { m: r.f.mois, b: r.f.brut, s: r.f.salaire_base, i: r.f.indemnite_fin }));
  t(posts === 0, "aucun appel au service de lecture", String(posts));
  await ctx.close();
}
{ // parcours dans l'appli : fiche lue par l'IA avec 1,00 €/h → 🟠 à relire (pas de 🔴), correction en un geste, recalcul
  const ctx = await b.newContext({ viewport: { width: 360, height: 740 }, locale: "fr-FR", hasTouch: true }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(BASE + "/app", { waitUntil: "networkidle" });
  const mal = base({ heures_base: 358.5, taux_horaire: 1.0, salaire_base: 358.5, brut: 358.5 });
  await p.evaluate((f) => { localStorage.setItem("paie-juste-v3", JSON.stringify({ journal: [], attente: [], contrat: null, fiches: [{ id: "x1".repeat(16), nom: "p.jpg", ref: null, employeur: null, fiche: f, lu: "ia", doutes: [] }] })); }, mal);
  await p.reload({ waitUntil: "networkidle" });
  await p.click('.onglets [data-onglet="fiches"]');
  await p.waitForSelector(".verdict");
  const v = await p.textContent(".verdict");
  t(await p.locator(".verdict.orange").count() === 1 && await p.locator(".verdict.rouge").count() === 0, "écran : verdict 🟠 (pas 🔴)");
  t(!/sous le SMIC/.test(await p.textContent("#synthese")), "écran : jamais « sous le SMIC » pour un taux mal lu");
  t(!/Il vous manque/.test(v) && /à relire/.test(await p.textContent("#synthese")), "écran : pas de « Il vous manque », « à relire » affiché");
  t(await p.locator(".relire-f").count() >= 2, "écran : une correction en un geste par champ");
  const champ = p.locator(".relire-f input").first(); // taux
  await champ.fill("14,94"); await p.locator(".relire-f button[type=submit]").first().click();
  t(await p.evaluate(() => window.PJ3.etat().fiches[0].fiche.taux_horaire) === 14.94, "correction enregistrée dans la fiche");
  t(await p.evaluate(() => window.PJ3.etat().fiches[0].fiche.confirme.includes("taux_horaire")), "champ marqué confirmé");
  await p.locator(".relire-f button:not([type=submit])").first().click(); // « C'est bien ça » pour les heures
  t(errs.length === 0, "aucune erreur console", errs.join());
  await ctx.close();
}
{ // accessibilité de l'écran « à relire » (axe-core, WCAG A/AA)
  const AXE = (await import("node:fs")).readFileSync(new URL("./vendor/axe.min.js", import.meta.url), "utf8");
  const ctx = await b.newContext({ viewport: { width: 360, height: 740 }, bypassCSP: true }); const p = await ctx.newPage();
  await p.goto(BASE + "/app", { waitUntil: "networkidle" });
  await p.evaluate((f) => localStorage.setItem("paie-juste-v3", JSON.stringify({ journal: [], attente: [], contrat: null, fiches: [{ id: "z".repeat(32), nom: "p.jpg", fiche: f, lu: "ia", doutes: [] }] })), base({ heures_base: 358.5, taux_horaire: 1.0, salaire_base: 358.5, brut: 358.5 }));
  await p.reload({ waitUntil: "networkidle" }); await p.click('.onglets [data-onglet="fiches"]'); await p.waitForSelector(".relire-f");
  await p.addScriptTag({ content: AXE });
  const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } })).violations.map((x) => x.id));
  t(v.length === 0, "écran « à relire » : 0 violation WCAG A/AA", v.join());
  await ctx.close();
}
await b.close(); srv?.close();
console.log(`${pass} réussis, ${fail} échoués`);
for (const e of echecs) console.log("ÉCHEC", e);
process.exit(fail ? 1 : 0);
