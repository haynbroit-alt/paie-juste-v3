// Ticket de caisse : cas sur des fiches lues (texte fictif), sans navigateur. Aucune vraie fiche.
import { lireTexteFiche } from "../public/js/v3/bulletin.js";
import { synthese } from "../public/js/v3/controles.js";
import { faireTicket, phraseArticle, ticketsDesItems } from "../public/js/v3/ticket.js";
import { eur, cts } from "../public/js/v3/missions.js";
let ok = 0, ko = 0; const t = (c, m) => { if (c) ok++; else { ko++; console.log("ÉCHEC", m); } };

const L = (...c) => c.join("   ");
const ficheTxt = (mat, siret, per, blocs, extra = [], cotis = [], brut, netAv, net) => {
  const [y, m] = per.split("-");
  return [ "BULLETIN DE PAYE", "Période de paye", `du 01/${m}/${y} au 28/${m}/${y}`, "Convention Travail Temporaire",
    "AGENCE FICTIVE TEST SARL", L("Salarié", mat), L("Siret :", siret + "00017"), ...extra,
    ...blocs.flatMap((b) => [L(`Contrat ${b.num} ${b.client}`, `F 01/${m}/${y} 17/${m}/${y}`, "J 01"), ...b.l.map((x) => L(...x))]),
    L("Total Brut total *", brut),
    ...cotis,
    L("TOTAL COTISATIONS SALARIALES", fr(-(Number(brut.replace(/\s/g, "").replace(",", ".")) - Number(netAv.replace(/\s/g, "").replace(",", "."))))),
    L("Total NET A PAYER AVANT IMPOTS SUR LE REVENU", netAv),
    L("Net à payer", net) ].join("\n");
};
const fr = (x) => (x < 0 ? "-" : "") + Math.abs(x).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const item = (id, txt) => { const r = lireTexteFiche(txt); return { id, ref: r.ref, salarie: r.salarie, employeur: r.employeur, debut: r.debut, fiche: r.fiche }; };

// phrases au format demandé
{
  const a = phraseArticle({ type: "normal", base: 120, taux: 12.10, montant: 1452 });
  const b = phraseArticle({ type: "hs25", base: 8, taux: 15.125, montant: 121 });
  const c = phraseArticle({ type: "prime", libelle: "Panier Jour Soumis", base: 14, taux: 2.70, montant: 37.80 });
  const d = phraseArticle({ type: "ifm", base: 1610.80, taux: 0.1, montant: 161.08 });
  const e = phraseArticle({ type: "iccp", base: 1771.88, taux: 0.1, montant: 177.19 });
  const n = (s) => s.replace(/\u00a0/g, " ");
  t(n(a) === "Heures normales 120 h × 12,10 € = 1 452,00 €", "phrase heures normales : " + n(a));
  t(n(b) === "Heures sup +25 % 8 h × 15,125 € = 121,00 €", "phrase heures sup : " + n(b));
  t(n(c) === "Paniers 14 × 2,70 € = 37,80 €", "phrase paniers : " + n(c));
  t(n(d) === "Prime de fin de mission 1610,8 × 10,00 % = 161,08 €", "phrase IFM (taux en %) : " + n(d));
  t(n(e) === "Congés payés 1771,88 × 10,00 % = 177,19 €", "phrase ICCP (taux en %) : " + n(e));
}

// S1-like : 2 missions, totaux = brut et net au centime, catégories de retenues
{
  const brut = "2 988,38", netAv = "2 369,69", net = "2 421,19"; // net = netAv + trajet 51,50 (exemple, on calcule vraiment ci-dessous)
  // Recalcul exact
  const l1 = [["1110 Hrs normales °", "120,000", "12,100", "1 452,00"], ["1120 .Hrs Sup 125%", "8,000", "15,125", "121,00"], ["1522 Panier Jour Soumis", "14,000", "2,700", "37,80"], ["1900 IFM", "1 610,800", "0,100", "161,08"], ["1910 ICP", "1 771,880", "0,100", "177,19"]];
  const l2 = [["1110 Hrs restantes °".replace("restantes","normales"), "40,000", "13,400", "536,00"], ["1130 Hrs de nuit", "6,000", "14,740", "88,44"], ["1150 Hrs Dimanche", "7,000", "20,100", "140,70"], ["1160 Hrs Jour Férié", "7,000", "13,400", "93,80"], ["1900 IFM", "858,940", "0,100", "85,89"], ["1910 ICP", "944,830", "0,100", "94,48"]];
  const somme = 1452+121+37.80+161.08+177.19+536+88.44+140.70+93.80+85.89+94.48;
  const ret = 206.20+11.95+94.13+25.70+199.65+70.47+14.69+9.60;
  const nAv = Math.round((somme - ret) * 100) / 100;
  const trajet = 51.50;
  const nPaye = Math.round((nAv + trajet) * 100) / 100;
  const txt = ficheTxt("1000001", "111222333", "2025-04", [
    { num: "20001", client: "CHANTIER ALPHA", l: l1 },
    { num: "20002", client: "ATELIER BETA", l: l2 },
  ], [], [
    L("Sécurité sociale plafonnée", fr(-206.20)),
    L("Sécurité sociale déplafonnée", fr(-11.95)),
    L("Complémentaire Tranche 1", fr(-94.13)),
    L("CEG T1", fr(-25.70)),
    L("CSG déductible de l'impôt sur le revenu", fr(-199.65)),
    L("CSG/CRDS non déductible", fr(-70.47)),
    L("CRDS", fr(-14.69)),
    L("Mutuelle frais de santé", fr(-9.60)),
  ], fr(somme), fr(nAv), fr(nPaye)) + "\n" + L("5275 Indem. de trajet", "5,000", "10,300", "51,50", "20002");
  const it = item("s1", txt);
  const s = synthese([it], { aujourdhui: "2026-12" });
  const tk = faireTicket(it, s.missions);
  t(Math.abs(somme - 2988.38) < 0.001, "somme S1 = 2 988,38 (contrôle du banc d'essai) " + somme);
  t(tk.brutC === cts(somme), "ticket.brutC = brut de la fiche " + tk.brutC + " / " + cts(somme));
  t(tk.netC === cts(nPaye), "ticket.netC = net de la fiche " + tk.netC + " / " + cts(nPaye));
  t(tk.identiteOk, "identiteOk");
  t(tk.articlesSommeC === tk.brutC, "somme des articles = brut imprimé " + tk.articlesSommeC + " / " + tk.brutC);
  t(tk.brutEtat === "ok", "TOTAL BRUT ✓");
  t(tk.netEtat === "ok", "NET ✓ : " + tk.netExpl);
  t(tk.missions.length === 2, "2 missions sur le ticket : " + tk.missions.length);
  t(tk.missions[0].lignes.some((l) => /Heures normales 120/.test(l.texte.replace(/\u00a0/g, " "))), "mission 1 : heures normales 120");
  t(tk.retenues.some((r) => r.cat === "retraite" && r.montantC < 0), "catégorie Retraite présente");
  t(tk.retenues.some((r) => r.cat === "csg_crds"), "catégorie CSG/CRDS présente");
  t(tk.retenues.some((r) => r.cat === "mutuelle" && r.montantC === -960), "catégorie Mutuelle = 9,60 €");
  t(!tk.retenues.some((r) => r.residuel), "pas de reliquat de retenues (tout est détaillé)");
  t(tk.nonSoumis.length === 1 && tk.nonSoumis[0].montantC === 5150, "indemnité de trajet en non soumis : " + (tk.nonSoumis[0]?.montantC));
  t(tk.residuelCotis === 0, "reliquat cotisations = 0");
  t(it.fiche.detail.retenues.length >= 8, "retenues lues : " + it.fiche.detail.retenues.length);
}

// ligne fausse : 70 h × 14 € payées 900 € → 🔴 sur la ligne, totaux toujours ceux de la fiche
{
  const brutLignes = 900 + 980 + 188 + 206.80; // 2274.80
  const nAv = 1800, nPaye = 1800;
  const txt = ficheTxt("1000012", "111222333", "2025-11", [{ num: "20100", client: "CHANTIER NU", l: [
    ["1110 Hrs normales °", "70,000", "14,000", "900,00"],
    ["1110 Hrs normales °", "70,000", "14,000", "980,00"],
    ["1900 IFM", "1 880,000", "0,100", "188,00"],
    ["1910 ICP", "2 068,000", "0,100", "206,80"],
  ] }], [], [L("Sécurité sociale plafonnée", fr(-100)), L("CSG déductible de l'impôt sur le revenu", fr(-374.80))], fr(brutLignes), fr(nAv), fr(nPaye));
  const it = item("s11", txt);
  const s = synthese([it], { aujourdhui: "2026-12" });
  const tk = faireTicket(it, s.missions);
  t(tk.brutC === cts(brutLignes) && tk.netC === cts(nPaye), "totaux = fiche même si une ligne est fausse");
  t(tk.articles.some((l) => l.type === "normal" && l.etat === "rouge"), "ligne 70 h × 14 € ≠ 900 € : 🔴");
  const rouge = tk.articles.find((l) => l.etat === "rouge");
  t(rouge && /980,00/.test(rouge.explication.replace(/\u00a0/g, " ")) && /900,00/.test(rouge.explication.replace(/\u00a0/g, " ")), "explication d'une phrase : " + rouge?.explication);
}

// fiche photo (sans lignes) : ticket quand même, totaux = fiche, retenues regroupées 🟠
{
  const photo = { id: "ph", employeur: "AGENCE X", fiche: { est_fiche_de_paie: true, mois: 5, annee: 2025, type_contrat: "interim", heures_base: 150, taux_horaire: 13, salaire_base: 1950, brut: 2100, net_avant_impot: 1500, net_paye: 1450, indemnite_fin: 50, indemnite_conges: 100, mutuelle: 20 } };
  const tk = faireTicket(photo, []);
  t(tk.brutC === 210000 && tk.netC === 145000, "photo : totaux = ceux de la fiche");
  t(tk.identiteOk, "photo : identiteOk");
  t(tk.retenues.some((r) => r.cat === "mutuelle" && r.montantC === -2000), "photo : mutuelle 20 €");
  // spécification 3 : jamais de ligne « Autres retenues » inventée pour retomber sur le net ; l'écart reste visible (🟠 à relire)
  t(!tk.retenues.some((r) => r.cat === "autre"), "photo : pas de ligne « Autres retenues » artificielle");
  t(tk.netEtat === "orange" && /relire/.test(tk.netExpl), "photo : net non retrouvé = 🟠 à relire, sans accusation");
}

// ticketsDesItems
{
  const photo = { id: "ph2", fiche: { est_fiche_de_paie: true, mois: 1, annee: 2025, brut: 100, net_avant_impot: 80, net_paye: 80 } };
  t(ticketsDesItems([photo]).length === 1 && ticketsDesItems([photo])[0].brutC === 10000, "ticketsDesItems");
}

console.log(ko ? `ÉCHEC : ${ok} ok, ${ko} échec` : `PROUVÉ : ${ok} contrôles, 0 échec`);
if (ko) process.exit(1);
