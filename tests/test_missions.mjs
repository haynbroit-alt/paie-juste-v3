// Calcul mission par mission : cas limites sur des fiches lues (texte fictif), sans navigateur. Aucune vraie fiche.
import { lireTexteFiche } from "../public/js/v3/bulletin.js";
import { synthese } from "../public/js/v3/controles.js";
import { analyserMissions, calculerLigne, TOLERANCE_C } from "../public/js/v3/missions.js";
import { expliquerMois, phraseLigne } from "../public/js/v3/explication.js";
let ok = 0, ko = 0; const t = (c, m) => { if (c) ok++; else { ko++; console.log("ÉCHEC", m); } };
const L = (...c) => c.join("   ");
const fiche = (mat, siret, per, blocs, extra = []) => {
  const [y, m] = per.split("-");
  return [ "BULLETIN DE PAYE", "Période de paye", `du 01/${m}/${y} au 28/${m}/${y}`, "Convention Travail Temporaire", L("Salarié", mat), L("Siret :", siret + "00017"), ...extra,
    ...blocs.flatMap((b) => [L(`Contrat ${b.num} ${b.client}`, "F 01/01/2025 28/01/2025", "J 01"), ...b.l.map((x) => L(...x))]),
    L("Total Brut total *", b_brut(blocs)), L("Total NET A PAYER AVANT IMPOTS SUR LE REVENU", b_net(blocs)), L("Net à payer", b_net(blocs)) ].join("\n");
};
const fr = (x) => x.toFixed(2).replace(".", ",");
const b_brut = (blocs) => fr(blocs.reduce((s, b) => s + b.l.reduce((u, x) => u + Number(String(x[x.length - 1]).replace(/\s/g, "").replace(",", ".")), 0), 0));
const b_net = (blocs) => fr(Number(b_brut(blocs).replace(",", ".")) * 0.78);
const item = (id, txt) => { const r = lireTexteFiche(txt); return { id, ref: r.ref, salarie: r.salarie, employeur: r.employeur, debut: r.debut, fiche: r.fiche }; };
const norm = (blocs) => blocs;
// 1) deux taux dans la même mission, heures sup au taux de la 2e période : aucune anomalie
{
  const b = [{ num: "30001", client: "SITE A", l: [["1110 Hrs normales °", "70,000", "12,300", "861,00"], ["1110 Hrs normales °", "70,000", "12,600", "882,00"], ["1120 .Hrs Sup 125%", "4,000", "15,750", "63,00"], ["1900 IFM", "1 806,000", "0,100", "180,60"], ["1910 ICP", "1 986,600", "0,100", "198,66"]] }];
  const s = synthese([item("a", fiche("1111111", "999888777", "2025-03", b))], { aujourdhui: "2026-12" });
  t(s.missions.length === 1 && s.missions[0].tauxDistincts.length === 2, "2 taux lus dans une mission", JSON.stringify(s.missions[0]?.tauxDistincts));
  t(s.anomalies.filter((a) => a.etat !== "info" && a.code !== "retenues").length === 0, "changement de taux + sup au 2e taux : 0 anomalie", s.anomalies.map((a) => a.code).join());
  t(!s.anomalies.some((a) => a.code === "a_relire"), "changement de taux : jamais « à relire »");
}
// 2) la même mission sur 2 fiches avec 2 taux : pas de « taux isolé » même avec des voisins très différents
{
  const mk = (per, taux, h) => { const mt = h * taux; const ifm = mt / 10; return fiche("2222222", "999888777", per, [{ num: "30002", client: "SITE B", l: [["1110 Hrs normales °", fr(h).replace(",00", ",000"), taux.toFixed(3).replace(".", ","), fr(mt)], ["1900 IFM", fr(mt), "0,100", fr(ifm)], ["1910 ICP", fr(mt + ifm), "0,100", fr((mt + ifm) / 10)]] }]); };
  const items = [item("p1", mk("2025-01", 12.0, 151.67)), item("p2", mk("2025-02", 12.0, 151.67)), item("p3", mk("2025-03", 12.0, 151.67)), item("p4", mk("2025-04", 15.9, 151.67))];
  const s = synthese(items, { aujourdhui: "2026-12" });
  t(!s.anomalies.some((a) => a.code === "a_relire"), "nouveau taux à partir d'un mois : pas d'accusation ni « à relire »", s.anomalies.map((a) => a.code).join());
  t(s.missions.length === 1 && s.missions[0].nbFiches === 4, "4 fiches = 1 mission");
}
// 3) exceptions : réponse « exception » → IFM non due ; « continue » → rien dû pour l'instant
{
  const b = [{ num: "30003", client: "SITE C", l: [["1110 Hrs normales °", "100,000", "12,500", "1 250,00"]] }];
  const it = item("c", fiche("3333333", "999888777", "2025-05", b));
  const s0 = synthese([it], { aujourdhui: "2026-12" }), key = s0.missions[0].cle;
  t(s0.missions[0].etat === "orange" && s0.total.certainC === 0, "IFM et ICCP absentes sans réponse : 🟠, rien de sûr", s0.missions[0].etat);
  t(synthese([it], { aujourdhui: "2026-12", reponses: { [key]: "exception" } }).missions[0].ifm.etat === "ok", "exception indiquée : IFM non due");
  const sf = synthese([it], { aujourdhui: "2026-12", reponses: { [key]: "finie" } });
  t(sf.missions[0].etat === "rouge", "après « terminée » : 🔴");
  t(synthese([it], { aujourdhui: "2026-12", reponses: { [key]: "continue" } }).missions[0].etat === "vert", "la mission continue : 🟢 (à revérifier à la fin)");
  // montant exact : IFM 125,00 + ICCP 10 % × 1 375,00 = 137,50 → 262,50 €
  t(sf.total.certainC === 26250, "IFM 125,00 + ICCP 137,50 = 262,50 €", String(sf.total.certainC));
}
// 4) petit écart d'arrondi (≤ 3 €) : 🟠 « petit écart », jamais 🔴 ; ≤ 0,10 € : rien
{
  const mk = (ifm) => [{ num: "30004", client: "SITE D", l: [["1110 Hrs normales °", "100,000", "12,500", "1 250,00"], ["1900 IFM", "1 250,000", "0,100", ifm], ["1910 ICP", "1 375,000", "0,100", "137,50"]] }];
  const e = (v) => synthese([item("d" + v, fiche("4444444", "999888777", "2025-06", mk(v)))], { aujourdhui: "2026-12" });
  t(e("125,00").missions[0].etat === "vert", "IFM juste → 🟢");
  t(e("124,95").missions[0].etat === "vert", "5 centimes d'arrondi → 🟢");
  const p = e("123,00"); t(p.missions[0].etat === "orange" && p.total.certainC === 0 && p.anomalies.some((a) => a.code === "petit_ecart"), "2 € d'écart : 🟠 petit écart, pas de 🔴", p.missions[0].etat);
  const g = e("110,00"); t(g.missions[0].etat === "rouge" && g.total.certainC >= 1500, "15 € d'écart : 🔴", String(g.total.certainC));
}
// 5) CDI intérimaire : rien dû ; saisonnier : 🟠 avec la raison
{
  const b = [{ num: "30005", client: "SITE E", l: [["1110 Hrs normales °", "151,670", "12,700", "1 926,15"]] }];
  const c = synthese([item("e", fiche("5555555", "999888777", "2025-07", b, ["Contrat : CDI intérimaire"]))], { aujourdhui: "2026-12" });
  t(c.missions[0].etat === "vert" && c.missions[0].cdii && c.total.certainC === 0, "CDI intérimaire : 🟢");
  const sa = synthese([item("f", fiche("5555556", "999888777", "2025-07", b, ["Motif : emploi saisonnier"]))], { aujourdhui: "2026-12" });
  t(sa.missions[0].etat === "orange" && sa.missions[0].verifs.some((v) => /saisonni/.test(v.titre)), "saisonnier : 🟠 avec la raison");
}
// 6) la ligne CET lue comme un taux horaire ne revient jamais ; une fiche photo (sans détail) garde l'ancien calcul
{
  const cet = item("g", ["BULLETIN DE PAYE", "Période de paye", "du 01/05/2025 au 31/05/2025", L("Salarié", "7654321"), L("Contrat 20001 X", "F 01/05/2025 31/05/2025"), L("1922 CET Pris", "358,500", "1,000", "358,50"), L("Total Brut total *", "358,50"), L("Total NET A PAYER AVANT IMPOTS SUR LE REVENU", "280,00"), L("Net à payer", "250,00")].join("\n"));
  const s = synthese([cet], { aujourdhui: "2026-12" });
  t(!s.anomalies.some((a) => a.code === "smic"), "CET pris : jamais un taux à 1,00 €/h");
  const photo = { id: "ph", employeur: null, fiche: { est_fiche_de_paie: true, mois: 5, annee: 2025, type_contrat: "interim", heures_base: 150, taux_horaire: 13, salaire_base: 1950, brut: 2100, net_avant_impot: 1500, indemnite_fin: 50, indemnite_conges: 100 } };
  const sp = synthese([photo], { aujourdhui: "2026-12" });
  t(sp.missions.length === 0 && sp.anomalies.some((a) => a.code === "fin" || a.code === "conges"), "fiche lue par photo (sans lignes) : ancien calcul du mois conservé", sp.anomalies.map((a) => a.code).join());
}
// 7) fiche en double : une seule mission, comptée une fois
{
  const b = [{ num: "30006", client: "SITE F", l: [["1110 Hrs normales °", "100,000", "12,500", "1 250,00"], ["1900 IFM", "1 250,000", "0,050", "62,50"], ["1910 ICP", "1 312,500", "0,100", "131,25"]] }];
  const a = item("h1", fiche("6666666", "999888777", "2025-08", b));
  const s = synthese([a, { ...a, id: "h2" }], { aujourdhui: "2026-12" });
  t(s.missions.length === 1 && s.missions[0].nbFiches === 1 && s.nbDoublons === 1, "doublon : mission comptée une seule fois");
  t(s.total.certainC === 6250 + 625, "IFM à 5 % : manque 62,50 + 6,25 de congés payés = 68,75 € (une seule fois)", String(s.total.certainC));
}
// 8) deux missions le même mois, chez deux agences, tarifs différents : séparées et expliquées
{
  const m1 = [{ num: "40001", client: "SITE G", l: [["1110 Hrs normales °", "50,000", "12,100", "605,00"], ["1900 IFM", "605,000", "0,100", "60,50"], ["1910 ICP", "665,500", "0,100", "66,55"]] }];
  const m2 = [{ num: "40002", client: "SITE H", l: [["1110 Hrs normales °", "50,000", "14,000", "700,00"], ["1900 IFM", "700,000", "0,100", "70,00"], ["1910 ICP", "770,000", "0,100", "77,00"]] }];
  const items = [item("i1", fiche("7777777", "111111111", "2025-09", m1)), item("i2", fiche("7777777", "222222222", "2025-09", m2))];
  const s = synthese(items, { aujourdhui: "2026-12" });
  t(s.missions.length === 2 && s.anomalies.filter((a) => a.etat !== "info" && a.code !== "retenues").length === 0, "2 missions, 2 agences, 2 taux : séparées, 0 anomalie", s.anomalies.map((a) => a.code).join());
  const ex = expliquerMois("2025-09", items, s.missions, s.anomalies);
  const exr = ex?.resume.replace(/\u00a0/g, " "); t(ex && /Ce mois-ci, vous avez fait 2 missions/.test(exr) && /50 h normales à 12,10 €/.test(exr) && /50 h normales à 14,00 €/.test(exr), "explication du mois : 2 missions, chacune son taux", ex?.phrases[0]);
}
// 9) une ligne : quantité × taux écrit (ligne par ligne)
{
  const l = calculerLigne({ type: "normal", base: 120, taux: 12.1, montant: 1452 });
  t(l.attenduC === 145200 && l.etat === "ok", "120 h × 12,10 € = 1 452,00 €");
  t(calculerLigne({ type: "normal", base: 120, taux: 12.1, montant: 1400 }).etat === "manque", "ligne sous-payée de 52 € : manque");
  t(calculerLigne({ type: "normal", base: 120, taux: 12.1, montant: 1450 }).etat === "petit", "ligne sous-payée de 2 € : petit écart");
  t(calculerLigne({ type: "normal", base: 358.5, taux: 1, montant: 100 }).etat === "relire", "rapport absurde : à relire, pas d'accusation");
  t(phraseLigne({ type: "hs50", base: 2, taux: 18.525, montant: 37.05 }).texte.replace(/\u00a0/g, " ") === "2 h supplémentaires à +50 % (18,525 €/h)", "phrase des heures sup +50 %");
  t(TOLERANCE_C === 300, "tolérance d'arrondi 3 €");
}
console.log(`${ok} réussis, ${ko} échoués`); process.exit(ko ? 1 : 0);
