// @ts-check
/**
 * Paie Juste v3 — calcul MISSION PAR MISSION d'une fiche d'intérim (fonctions pures, déterministes, jamais d'IA).
 * Entrée : les rubriques lues sur les fiches (fiche.detail, voir bulletin.js). Tout vient des chiffres écrits sur les fiches.
 *
 * Règles (sources officielles dans sources.js) :
 *  - brut attendu d'une ligne = quantité × taux ÉCRIT sur cette ligne (jamais un taux moyen ; un changement de taux n'est pas une anomalie) ;
 *  - indemnité de fin de mission (IFM) = 10 % de la rémunération totale brute de la mission (L1251-32), sauf exceptions (L1251-33) ;
 *  - indemnité de congés payés (ICCP) = 10 % de la rémunération totale brute, IFM comprise (L1251-19) ;
 *  - 🔴 seulement si l'écart est SÛR et supérieur à la tolérance d'arrondi (3 €) ; sinon 🟠 avec l'information qui manque.
 */
import { SOURCES } from "./sources.js";
import { smicHoraire } from "../engine.js";

/** @param {number} x euros → centimes */
export const cts = (x) => Math.round(x * 100 + (x >= 0 ? 1e-7 : -1e-7));
export const TOLERANCE_C = 300; // tolérance d'arrondi : 3 €
/** Tolérance d'arrondi sur un taux d'heures sup : 0,02 € de l'heure. */
export const TOL_HS = 0.02;

/**
 * Écart d'une ligne d'heures sup ou complémentaires avec le taux légal (taux normal × 1,25…), en centimes (0 si payé assez).
 * Code 002 : taux écrit = taux complet. Code 006 : taux écrit = majoration seule (taux normal + majoration).
 * @param {{type:string, base:number|null, taux:number|null, montant:number, majorationSeule?:boolean}} l @param {number} tauxNormal
 * @returns {{tauxPaye:number, tauxLegal:number, ecartC:number, alerte:boolean}|null}
 */
export function ecartHeuresSup(l, tauxNormal) {
  const coef = { hs25: 1.25, hs50: 1.5, hc10: 1.1, hc25: 1.25 }[l.type];
  if (!coef || !(l.base > 0) || !(tauxNormal > 0)) return null;
  const tl = l.taux != null ? l.taux : Math.abs(l.montant) / l.base;
  const tauxPaye = l.majorationSeule ? tauxNormal + tl : tl;
  const tauxLegal = tauxNormal * coef;
  const ecartC = Math.max(0, cts(l.base * (tauxLegal - tauxPaye)));
  return { tauxPaye, tauxLegal, ecartC, alerte: tauxPaye < tauxLegal - TOL_HS };
}
const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
export const eur = (c) => (c / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[\u202f\u00a0 ]/g, "\u00a0") + "\u00a0€";
export const nb = (x) => String(Math.round(x * 1000) / 1000).replace(".", ",");
const taux2 = (x) => { const r = Math.round(x * 10000) / 10000; const dec = (String(r).split(".")[1] || "").length; return r.toFixed(Math.max(2, dec)).replace(".", ","); };
const periodeDe = (f) => (f.annee && f.mois ? `${f.annee}-${String(f.mois).padStart(2, "0")}` : null);
const dateFr = (j) => (j ? `${j.slice(8, 10)}/${j.slice(5, 7)}/${j.slice(0, 4)}` : "?");

/** Types de lignes : nom lisible, rémunération soumise (compte dans la base des 10 %), « cœur » (heures de travail). */
export const TYPES = Object.freeze({
  normal: { nom: "heures normales", rem: true, coeur: true }, hs25: { nom: "heures supplémentaires à +25 %", rem: true, coeur: true }, hs50: { nom: "heures supplémentaires à +50 %", rem: true, coeur: true },
  hc10: { nom: "heures complémentaires à +10 %", rem: true, coeur: true }, hc25: { nom: "heures complémentaires à +25 %", rem: true, coeur: true },
  nuit: { nom: "heures de nuit", rem: true, coeur: true }, dimanche: { nom: "heures de dimanche", rem: true, coeur: true }, ferie: { nom: "heures de jour férié", rem: true, coeur: true },
  conge: { nom: "heures de congés payés pris", rem: true, coeur: false }, formation: { nom: "heures de formation", rem: true, coeur: false }, autre_heures: { nom: "autres heures payées", rem: true, coeur: false },
  prime: { nom: "primes et paniers soumis à cotisations", rem: true, coeur: false }, absence: { nom: "retenue pour absence", rem: true, coeur: false },
  indemnite_ns: { nom: "indemnité non soumise (panier repas, trajet, transport)", rem: false }, cet: { nom: "compte épargne-temps (CET)", rem: false }, autre: { nom: "autre rubrique", rem: false },
  ifm: { nom: "indemnité de fin de mission", rem: false }, iccp: { nom: "indemnité de congés payés", rem: false },
});

/**
 * Recalcule une ligne : quantité × taux écrit = montant attendu.
 * @param {{type:string, base:number|null, taux:number|null, montant:number}} l
 */
export function calculerLigne(l) {
  const paye = cts(l.montant);
  const t = TYPES[l.type];
  const verifiable = t?.rem && l.type !== "absence" && l.base != null && l.taux != null && l.taux > 0 && l.base >= 0;
  if (!verifiable) return { ...l, payeC: paye, attenduC: paye, ecartC: 0, etat: "ok", verifiable: false };
  const attenduC = cts(l.base * l.taux);
  const ecartC = attenduC - paye;
  const tol = Math.max(5, Math.round(l.base * 0.0005 * 100) + 2);
  const rapport = attenduC > 0 ? paye / attenduC : 1;
  // un rapport absurde = chiffre mal lu : « à relire », jamais une accusation
  const etat = Math.abs(ecartC) <= tol ? "ok" : (rapport < 0.5 || rapport > 1.5) ? "relire" : ecartC < 0 ? "trop" : ecartC <= TOLERANCE_C ? "petit" : "manque";
  return { ...l, payeC: paye, attenduC, ecartC, etat, verifiable: true };
}

/**
 * @typedef {{id:string, employeur?:string|null, salarie?:string|null, ref?:string|null, debut?:string|null, fiche:Record<string,any>}} Item
 * @param {Item[]} items fiches d'intérim (doublons déjà retirés)
 * @param {{reponses?:Record<string,string>, relireIds?:Set<string>}} [ctx]
 */
export function analyserMissions(items, ctx = {}) {
  const reponses = ctx.reponses || {}, relireIds = ctx.relireIds || new Set();
  /** @type {Map<string, any>} */ const map = new Map();
  for (const it of items) {
    const det = it.fiche?.detail; if (!det?.blocs?.length) continue;
    const periode = periodeDe(it.fiche); if (!periode) continue;
    for (const b of det.blocs) {
      const cle = `${norm(it.employeur)}|${it.salarie || ""}|${b.numero ? b.numero : "fiche:" + it.id}`;
      let m = map.get(cle);
      if (!m) { m = { cle, numero: b.numero || null, client: null, employeur: it.employeur || null, salarie: it.salarie || null, blocs: [], cdii: false, saisonnier: false, vacances: false, relire: false }; map.set(cle, m); }
      m.client = m.client || b.client || null;
      m.cdii ||= !!det.cdii; m.saisonnier ||= !!det.saisonnier; m.vacances ||= !!det.vacances;
      if (relireIds.has(it.id)) m.relire = true;
      const lignes = b.lignes.map(calculerLigne);
      m.blocs.push({ ficheId: it.id, periode, du: b.du || it.debut || `${periode}-01`, au: b.au || det.finPeriode || null, lignes });
    }
  }
  const missions = [...map.values()].map((m) => calculerMission(m, reponses[m.cle] || null));
  missions.sort((a, b) => (a.du || "").localeCompare(b.du || "") || String(a.numero).localeCompare(String(b.numero)));
  return { missions, anomalies: missions.flatMap(anomaliesDe) };
}

/** Une mission (toutes ses fiches) : sommes par type, base des 10 %, verdicts. */
function calculerMission(m, reponse) {
  m.blocs.sort((a, b) => (a.periode < b.periode ? -1 : a.periode > b.periode ? 1 : (a.du || "").localeCompare(b.du || "")));
  const dernier = m.blocs[m.blocs.length - 1];
  const toutes = m.blocs.flatMap((b) => b.lignes.map((l) => ({ ...l, ficheId: b.ficheId, periode: b.periode })));
  const du = m.blocs.map((b) => b.du).filter(Boolean).sort()[0] || null;
  const aus = m.blocs.map((b) => b.au).filter(Boolean).sort();
  const au = aus[aus.length - 1] || null;
  /** @type {Record<string, any>} */ const types = {};
  for (const l of toutes) {
    const t = (types[l.type] ||= { type: l.type, base: 0, payeC: 0, attenduC: 0, taux: [], nb: 0 });
    t.base += l.base || 0; t.payeC += l.payeC; t.attenduC += l.attenduC; t.nb++;
    if (l.taux != null && !t.taux.includes(l.taux)) t.taux.push(l.taux);
  }
  const rem = toutes.filter((l) => TYPES[l.type]?.rem);
  const remPayeC = rem.reduce((s, l) => s + l.payeC, 0);
  const remDueC = rem.reduce((s, l) => s + (l.etat === "relire" ? l.payeC : l.attenduC), 0);
  const coeurDueC = rem.filter((l) => TYPES[l.type].coeur).reduce((s, l) => s + (l.etat === "relire" ? l.payeC : l.attenduC), 0);
  const formationDueC = rem.filter((l) => l.type === "formation").reduce((s, l) => s + l.attenduC, 0);
  const formationH = rem.filter((l) => l.type === "formation").reduce((s, l) => s + (l.base || 0), 0);
  const ifmL = toutes.filter((l) => l.type === "ifm"), iccpL = toutes.filter((l) => l.type === "iccp");
  const congesPrisC = toutes.filter((l) => l.congesPris).reduce((s, l) => s + l.payeC, 0);
  const intempC = toutes.filter((l) => l.intemperies).reduce((s, l) => s + l.payeC, 0);
  const ifmPayeC = ifmL.reduce((s, l) => s + l.payeC, 0), iccpPayeC = iccpL.reduce((s, l) => s + l.payeC, 0);
  const ifmBaseEcriteC = ifmL.length && ifmL.every((l) => l.base != null) ? ifmL.reduce((s, l) => s + cts(l.base), 0) : null;
  const iccpBaseEcriteC = iccpL.length && iccpL.every((l) => l.base != null) ? iccpL.reduce((s, l) => s + cts(l.base), 0) : null;
  const nbBlocs = m.blocs.length, tolOk = 10 + 2 * nbBlocs;
  const dernierBloc = dernier;
  const termineeProbable = dernierBloc.lignes.some((l) => (l.type === "ifm" || l.type === "iccp") && l.payeC > 0);
  const avecFormation = formationDueC > 0;
  /** @type {any[]} */ const verifs = [];
  const base = { mission: m.cle, ficheId: dernier.ficheId, mois: dernier.periode };
  const finieConfirmee = reponse === "finie";

  // 1) chaque ligne : quantité × taux écrit (jamais un taux moyen) — plusieurs taux dans une mission sont normaux
  const tauxDistincts = [...new Set(rem.filter((l) => l.type === "normal" && l.taux != null).map((l) => l.taux))].sort((a, b) => a - b);
  for (const l of toutes) {
    if (!l.verifiable) continue;
    if (l.etat === "relire") verifs.push({ ...base, ficheId: l.ficheId, mois: l.periode, cle: "ligne", etat: "relire", certain: false, montantC: 0, code: "a_relire_ligne", titre: `La ligne « ${l.libelle} » (${nb(l.base)} × ${taux2(l.taux)} € = ${eur(l.payeC)}) ne colle pas du tout : chiffre peut-être mal lu, à relire` });
    else if (l.etat === "manque") verifs.push({ ...base, ficheId: l.ficheId, mois: l.periode, cle: "ligne", etat: "rouge", certain: true, montantC: l.ecartC, code: "base", cat: "base", titre: `« ${l.libelle} » : ${nb(l.base)} × ${taux2(l.taux)} € = ${eur(l.attenduC)}, payé ${eur(l.payeC)}`, source: SOURCES.contrat });
    else if (l.etat === "petit") verifs.push({ ...base, ficheId: l.ficheId, mois: l.periode, cle: "ligne", etat: "petit", certain: false, montantC: l.ecartC, code: "petit_ecart", cat: "base", titre: `Petit écart de ${eur(l.ecartC)} sur « ${l.libelle} » : probablement un arrondi, à vérifier`, source: SOURCES.contrat });
  }
  // 1 bis) SMIC : chaque ligne d'heures normales est comparée au SMIC de SON mois (un taux plus bas que le SMIC n'est jamais normal ; un taux plus haut qu'un autre l'est)
  for (const l of toutes) {
    if (l.type !== "normal" || !(l.taux > 0) || !(l.base > 0)) continue;
    const smic = smicHoraire(l.periode); if (smic == null || l.taux >= smic - 0.004 || l.taux < smic * 0.5) continue; // moins de la moitié du SMIC : lecture suspecte, traitée ailleurs
    const manque = cts(l.base * (smic - l.taux)); if (manque <= tolOk) continue;
    verifs.push({ ...base, ficheId: l.ficheId, mois: l.periode, cle: "smic", etat: manque <= TOLERANCE_C ? "petit" : "rouge", certain: manque > TOLERANCE_C, montantC: manque, code: manque <= TOLERANCE_C ? "petit_ecart" : "smic", cat: "base", titre: `Payé ${taux2(l.taux)} € de l'heure, sous le SMIC (${taux2(smic)} €) : ${nb(l.base)} h × ${taux2(smic - l.taux)} € = ${eur(manque)} de moins`, source: SOURCES.smic });
  }
  // 2) heures supplémentaires : majoration par rapport au taux normal de la MÊME mission
  for (const b of m.blocs) {
    const normaux = [...new Set(b.lignes.filter((l) => l.type === "normal" && l.taux > 0).map((l) => l.taux))];
    if (!normaux.length) continue;
    for (const l of b.lignes) {
      if (!["hs25", "hs50", "hc10", "hc25"].includes(l.type) || !(l.base > 0)) continue;
      const coef = { hs25: 1.25, hs50: 1.5, hc10: 1.1, hc25: 1.25 }[l.type];
      // deux conventions PROMAN : « 002 HEURES SUP » écrit le taux complet (125 %) ; « 006 MAJORATION HS » n'écrit que la majoration (+25 %)
      const tauxLigne = l.taux != null ? l.taux : l.payeC / 100 / l.base;
      const ecrit = l.majorationSeule ? Math.min(...normaux) + tauxLigne : tauxLigne;
      const attendus = normaux.map((r) => r * coef);
      if (l.majorationSeule && normaux.some((r) => r + tauxLigne >= r * coef - TOL_HS)) continue;
      if (attendus.some((a) => Math.abs(ecrit - a) <= TOL_HS)) continue; // majoration juste (avec le taux d'une des périodes de la mission), arrondi 0,02 €/h
      const mini = Math.min(...attendus);
      if (ecrit >= mini - TOL_HS) continue; // plusieurs taux normaux : on ne peut pas dire lequel s'appliquait, aucune accusation
      const planchers = Math.min(...normaux) * 1.1;
      const manque = cts(l.base * (mini - ecrit));
      const sur = ecrit < planchers - 0.012 && normaux.length === 1;
      if (manque < 5) continue;
      const leg = l.type.startsWith("hs");
      verifs.push({ ...base, ficheId: b.ficheId, mois: b.periode, cle: "hs", etat: sur && manque > TOLERANCE_C ? "rouge" : manque > TOLERANCE_C ? "orange" : "petit", certain: sur && manque > TOLERANCE_C, montantC: manque, code: leg ? "hs_majoration" : "hc_majoration", cat: leg ? "heures_sup" : "heures_comp",
        titre: `${nb(l.base)} h ${TYPES[l.type].nom.replace("heures ", "")} payées ${taux2(ecrit)} € au lieu de ${taux2(mini)} € (${taux2(Math.min(...normaux))} € × ${coef.toString().replace(".", ",")}) : manque ${eur(manque)}${sur ? "" : " (un accord de branche peut prévoir moins, jamais sous +10 %) : à vérifier"}`, source: SOURCES.hsInterim });
    }
  }
  // 3) IFM et ICCP
  const ifmDueC = Math.round(remDueC * 0.1), ifmDueMinC = Math.round((remDueC - formationDueC) * 0.1);
  const exceptionTexte = m.saisonnier ? "mission saisonnière" : m.vacances ? "contrat de vacances scolaires ou universitaires" : null;
  const questions = [];
  let ifm = { attenduC: ifmDueC, payeC: ifmPayeC, ecartC: 0, etat: "ok", raison: "" };
  let iccp = { attenduC: 0, payeC: iccpPayeC, ecartC: 0, etat: "ok", raison: "" };
  if (m.cdii) {
    ifm = { attenduC: 0, payeC: ifmPayeC, ecartC: 0, etat: "ok", raison: "CDI intérimaire : pas d'indemnité de fin de mission" };
    iccp = { attenduC: 0, payeC: iccpPayeC, ecartC: 0, etat: "ok", raison: "CDI intérimaire : les congés se prennent comme dans un CDI" };
  } else if (reponse === "continue") {
    ifm = { attenduC: 0, payeC: ifmPayeC, ecartC: 0, etat: "ok", raison: "Mission en cours : l'indemnité sera versée à la fin" };
    iccp = { attenduC: 0, payeC: iccpPayeC, ecartC: 0, etat: "ok", raison: "Mission en cours : l'indemnité sera versée à la fin" };
  } else {
    const exception = reponse === "exception";
    // --- IFM
    if (exception) ifm = { attenduC: 0, payeC: ifmPayeC, ecartC: 0, etat: "ok", raison: "Exception indiquée par vous : indemnité de fin de mission non due" };
    // contrat de formation seule (« HEURES FORMATION PLAN », sans heure de travail) : pas de mission, donc pas d'indemnité de fin de mission
    else if (formationDueC > 0 && formationDueC === remDueC && ifmPayeC === 0) ifm = { attenduC: 0, payeC: 0, ecartC: 0, etat: "ok", raison: "Heures de formation seules : pas d'indemnité de fin de mission" };
    else {
      const gapC = ifmDueC - ifmPayeC;
      /** certitude : fin de mission établie (la dernière fiche verse IFM/ICCP, ou vous l'avez confirmé), pas de formation à éclaircir */
      const fini = finieConfirmee || termineeProbable;
      if (ifmPayeC === 0) {
        if (ifmDueC <= tolOk) ifm = { attenduC: ifmDueC, payeC: 0, ecartC: 0, etat: "ok", raison: "" };
        else {
          const certainC = finieConfirmee ? (avecFormation ? ifmDueMinC : ifmDueC) : 0;
          ifm = { attenduC: ifmDueC, payeC: 0, ecartC: gapC, etat: certainC > TOLERANCE_C ? "rouge" : "orange", raison: "absente" };
          if (certainC > TOLERANCE_C) verifs.push({ ...base, cle: "ifm", etat: "rouge", certain: true, montantC: certainC, code: "fin", cat: "fin", titre: `Indemnité de fin de mission absente : attendue ${eur(certainC)}, payée 0,00 €`, source: SOURCES.ifm });
          if (gapC - certainC > tolOk) {
            const reste = gapC - certainC, avecCascade = !finieConfirmee ? reste + Math.round(reste * 0.1) : reste; // les congés payés sur l'IFM sont comptés dans la ligne « congés payés » dès que la fin de mission est confirmée
            verifs.push({ ...base, cle: "ifm", etat: "orange", certain: false, montantC: avecCascade, code: "fin", cat: "fin", titre: avecFormation && finieConfirmee ? `Indemnité de fin de mission sur les heures de formation : ${eur(reste)} si elles font partie de la mission (pas due si la formation suit la mission)` : `Indemnité de fin de mission absente : attendue ${eur(gapC)}, payée 0,00 €${exceptionTexte ? ` (${exceptionTexte} : elle peut ne pas être due)` : " (pas due si vous avez quitté la mission, refusé un CDI, faute grave…)"}${avecCascade > reste ? `, soit ${eur(avecCascade)} avec les congés payés sur cette indemnité` : ""}`, source: avecFormation ? SOURCES.formation : SOURCES.ifm, question: "ifm" });
            questions.push("ifm");
          }
        }
      } else if (gapC > tolOk) {
        const arithC = ifmBaseEcriteC != null ? Math.max(0, Math.round(ifmBaseEcriteC * 0.1) - ifmPayeC) : gapC;
        const baseC = Math.max(0, gapC - arithC);
        const certain = fini && !(avecFormation && !finieConfirmee);
        ifm = { attenduC: ifmDueC, payeC: ifmPayeC, ecartC: gapC, etat: gapC > TOLERANCE_C && certain ? "rouge" : gapC > TOLERANCE_C ? "orange" : "petit", raison: "partielle" };
        const poser = (montantC, certainX, titre, source) => {
          if (montantC <= tolOk) return;
          verifs.push({ ...base, cle: "ifm", etat: montantC <= TOLERANCE_C ? "petit" : certainX ? "rouge" : "orange", certain: certainX && montantC > TOLERANCE_C, montantC, code: montantC <= TOLERANCE_C ? "petit_ecart" : "fin", cat: "fin", titre, source, question: certainX ? null : "ifm" });
          if (!certainX && montantC > TOLERANCE_C) questions.push("ifm");
        };
        if (arithC > tolOk) poser(arithC, certain, avecFormation && !certain ? `Indemnité de fin de mission : ${eur(ifmPayeC)} payés, ${eur(Math.round((ifmBaseEcriteC ?? remDueC) * 0.1))} attendus : manque ${eur(arithC)} (la fiche compte des heures de formation : la mission continue peut-être)` : !fini ? `Indemnité de fin de mission : ${eur(ifmPayeC)} payés, ${eur(ifmDueC)} attendus : manque ${eur(gapC)} (la dernière fiche ne la verse pas : mission en cours ou fiche manquante)` : `Indemnité de fin de mission : 10 % de ${eur(ifmBaseEcriteC ?? remDueC)} = ${eur(Math.round((ifmBaseEcriteC ?? remDueC) * 0.1))}, payée ${eur(ifmPayeC)} : manque ${eur(arithC)}`, SOURCES.ifm);
        if (baseC > tolOk) {
          const coeurSousEstime = ifmBaseEcriteC != null && coeurDueC - ifmBaseEcriteC > TOLERANCE_C;
          poser(baseC, certain && coeurSousEstime, `La base de l'indemnité de fin de mission (${eur(ifmBaseEcriteC ?? 0)}) est plus basse que vos lignes de rémunération (${eur(remDueC)}) : manque ${eur(baseC)} si les lignes en trop doivent y entrer`, SOURCES.ifm);
        }
      }
    }
    // --- ICCP : 10 % de la rémunération brute IFM comprise ; l'IFM de référence est celle qui est due (ou, si elle est contestable, celle qui a été payée)
    const ifmRefC = exception ? ifmPayeC : (ifmPayeC > 0 || finieConfirmee) ? (finieConfirmee && ifmPayeC === 0 && avecFormation ? ifmDueMinC : ifmDueC) : 0;
    // congés déjà pris et payés pendant la mission : déduits de l'indemnité (ils sont payés une fois, pas deux) ; intempéries : dans la base
    const iccpDueC = Math.max(0, Math.round((remDueC + ifmRefC + intempC) * 0.1) - congesPrisC);
    const gapI = iccpDueC - iccpPayeC;
    iccp = { attenduC: iccpDueC, payeC: iccpPayeC, ecartC: Math.max(0, gapI), etat: "ok", raison: "" };
    if (gapI > tolOk) {
      const fini = finieConfirmee || termineeProbable;
      const incertainFormation = avecFormation && !finieConfirmee;
      if (iccpPayeC === 0) {
        const certain = fini && !incertainFormation;
        iccp.etat = gapI > TOLERANCE_C ? (certain ? "rouge" : "orange") : "petit"; iccp.raison = "absente";
        verifs.push({ ...base, cle: "iccp", etat: gapI <= TOLERANCE_C ? "petit" : certain ? "rouge" : "orange", certain: certain && gapI > TOLERANCE_C, montantC: gapI, code: gapI <= TOLERANCE_C ? "petit_ecart" : "conges", cat: "conges", titre: `Indemnité de congés payés absente : attendue ${eur(gapI)}, payée 0,00 €${certain ? "" : " (mission peut-être en cours : elle est versée à la fin)"}`, source: SOURCES.iccpInterim, question: certain ? null : "iccp" });
        if (!certain && gapI > TOLERANCE_C) questions.push("iccp");
      } else {
        // calcul sur une base écrite : erreur de calcul ou base trop basse ?
        const arithC = iccpBaseEcriteC != null ? Math.max(0, Math.round(iccpBaseEcriteC * 0.1) - iccpPayeC) : gapI;
        const baseC = Math.max(0, gapI - arithC);
        const sansIfm = iccpBaseEcriteC != null && Math.abs(iccpBaseEcriteC - remDueC) <= TOLERANCE_C && ifmRefC > 0; // base = rémunération sans l'IFM : le cas classique
        const certainBase = sansIfm || (iccpBaseEcriteC != null && coeurDueC - iccpBaseEcriteC > TOLERANCE_C) || (iccpBaseEcriteC != null && iccpBaseEcriteC >= remDueC + ifmPayeC - TOLERANCE_C && ifm.etat === "rouge");
        const certain = fini && !incertainFormation;
        iccp.etat = gapI <= TOLERANCE_C ? "petit" : certain ? "rouge" : "orange"; iccp.raison = sansIfm ? "sans_ifm" : "partielle";
        const poser = (montantC, certainX, titre) => {
          if (montantC <= tolOk) return;
          verifs.push({ ...base, cle: "iccp", etat: montantC <= TOLERANCE_C ? "petit" : certainX ? "rouge" : "orange", certain: certainX && montantC > TOLERANCE_C, montantC, code: montantC <= TOLERANCE_C ? "petit_ecart" : "conges", cat: "conges", titre, source: SOURCES.iccpInterim, question: certainX ? null : "iccp" });
          if (!certainX && montantC > TOLERANCE_C) questions.push("iccp");
        };
        if (arithC > tolOk) poser(arithC, certain, `Indemnité de congés payés : 10 % de ${eur(iccpBaseEcriteC ?? 0)} = ${eur(Math.round((iccpBaseEcriteC ?? 0) * 0.1))}, payée ${eur(iccpPayeC)} : manque ${eur(arithC)}`);
        if (baseC > tolOk) poser(baseC, certain && certainBase, sansIfm ? `Indemnité de congés payés calculée sans l'indemnité de fin de mission : 10 % de ${eur(iccpBaseEcriteC ?? 0)} = ${eur(Math.round((iccpBaseEcriteC ?? 0) * 0.1))}, alors qu'il faut 10 % de ${eur(remDueC + ifmRefC)} = ${eur(iccpDueC)} (IFM comprise) : manque ${eur(baseC)}` : `Indemnité de congés payés : ${eur(iccpPayeC)} payés, ${eur(iccpDueC)} attendus (10 % de ${eur(remDueC + ifmRefC)}) : manque ${eur(baseC)}`);
      }
    }
  }
  if (m.relire) { verifs.length = 0; verifs.push({ ...base, cle: "ligne", etat: "relire", certain: false, montantC: 0, code: "a_relire_mission", titre: "Une fiche de cette mission a des chiffres à relire : je ne calcule rien d'accusateur avant", question: null }); }

  const ordre = { rouge: 0, orange: 1, relire: 2, petit: 3, ok: 4 };
  verifs.sort((a, b) => ordre[a.etat] - ordre[b.etat]);
  const etat = verifs.some((v) => v.etat === "rouge") ? "rouge" : verifs.some((v) => ["orange", "relire", "petit"].includes(v.etat)) ? "orange" : "vert";
  const out = { ...m, du, au, dernier: { ficheId: dernier.ficheId, periode: dernier.periode }, periodes: [...new Set(m.blocs.map((b) => b.periode))], types, tauxDistincts,
    nbFiches: new Set(m.blocs.map((b) => b.ficheId)).size, remPayeC, remDueC, congesPrisC, intempC, coeurDueC, formationH, avecFormation, ifm, iccp, ifmBaseEcriteC, iccpBaseEcriteC, termineeProbable, reponse, verifs, etat, questions: [...new Set(questions)] };
  out.resume = resumeMission(out);
  out.calcul = calculMission(out);
  return out;
}

/** Nom de la mission : « Mission 10001 chez CHANTIER A » (numéro + client si présents). */
export function nomMission(m) { return `Mission${m.numero ? " " + m.numero : ""}${m.client ? " chez " + m.client : m.employeur ? " (" + m.employeur + ")" : ""}`; }

/** « Mission X chez Y, du … au … : brut 1 234,56 € → fin de mission attendue 123,46 €, payée 0 € → manque 123,46 € » */
function resumeMission(m) {
  const dates = m.du ? `, du ${dateFr(m.du)}${m.au ? ` au ${dateFr(m.au)}` : ""}` : "";
  const tol = 10 + 2 * m.blocs.length;
  const dire = (x, nom, f) => {
    if (x.attenduC === 0 && x.raison) return `${nom} : ${x.raison.charAt(0).toLowerCase()}${x.raison.slice(1)}`;
    if (x.attenduC === 0 && x.payeC === 0) return null;
    const ecart = x.attenduC - x.payeC;
    return `${nom} ${f ? "attendue" : "attendus"} ${eur(x.attenduC)}, ${f ? "payée" : "payés"} ${eur(x.payeC)}` + (ecart > tol ? ` → manque ${eur(ecart)}` : x.payeC - x.attenduC > TOLERANCE_C ? ` → ${f ? "payée" : "payés"} en plus` : " ✓");
  };
  const morceaux = [dire(m.ifm, "fin de mission", true), dire(m.iccp, "congés payés", false)].filter(Boolean);
  return `${nomMission(m)}${dates} : brut ${eur(m.remDueC)}${morceaux.length ? " → " + morceaux.join(" ; ") : ""}`;
}

/** « Voir le calcul » : ligne par ligne, avec le taux écrit sur chaque ligne. */
function calculMission(m) {
  /** @type {Array<{texte:string, montantC?:number, niveau?:string}>} */ const L = [];
  const lignesParType = new Map();
  for (const b of m.blocs) for (const l of b.lignes) { if (!TYPES[l.type]?.rem) continue; const k = `${l.type}|${l.taux ?? ""}`; if (!lignesParType.has(k)) lignesParType.set(k, { ...l, base: 0, payeC: 0, attenduC: 0, nbl: 0 }); const t = lignesParType.get(k); t.base += l.base || 0; t.payeC += l.payeC; t.attenduC += l.attenduC; t.nbl++; }
  for (const l of lignesParType.values()) {
    const unite = l.type === "prime" ? "" : " h";
    const calc = l.verifiable && l.taux != null ? `${nb(l.base)}${unite} × ${taux2(l.taux)} € = ${eur(l.attenduC)}` : eur(l.payeC);
    L.push({ texte: `${TYPES[l.type].nom} : ${calc}${l.verifiable && Math.abs(l.attenduC - l.payeC) > 5 ? ` (payé ${eur(l.payeC)})` : ""}`, montantC: l.verifiable ? l.attenduC : l.payeC });
  }
  L.push({ texte: `Brut de la mission (base des 10 %)`, montantC: m.remDueC, niveau: "total" });
  const rIfm = m.ifm, rIccp = m.iccp;
  if (m.cdii) L.push({ texte: "CDI intérimaire : pas d'indemnité de fin de mission" });
  else if (m.reponse === "continue") L.push({ texte: "Vous avez indiqué que la mission continue : indemnités versées à la fin" });
  else {
    L.push({ texte: `Fin de mission = 10 % × ${eur(m.remDueC)} = ${eur(Math.round(m.remDueC * 0.1))} — payée ${eur(rIfm.payeC)}${rIfm.attenduC && rIfm.attenduC - rIfm.payeC > 10 ? ` — manque ${eur(rIfm.attenduC - rIfm.payeC)}` : ""}${m.reponse === "exception" ? " (exception indiquée : non due)" : ""}`, montantC: rIfm.payeC });
    const ifmRef = m.reponse === "exception" ? m.ifm.payeC : Math.max(rIfm.payeC, rIfm.etat === "ok" || m.reponse === "finie" || rIfm.payeC > 0 ? rIfm.attenduC : 0);
    L.push({ texte: `Congés payés = 10 % × (${eur(m.remDueC)} + ${eur(ifmRef)} de fin de mission${m.intempC ? ` + ${eur(m.intempC)} d'intempéries` : ""})${m.congesPrisC ? ` − ${eur(m.congesPrisC)} de congés déjà pris` : ""} = ${eur(rIccp.attenduC)} — payée ${eur(rIccp.payeC)}${rIccp.attenduC - rIccp.payeC > 10 ? ` — manque ${eur(rIccp.attenduC - rIccp.payeC)}` : ""}`, montantC: rIccp.payeC });
  }
  return L;
}

/** Anomalies au format de la synthèse. */
function anomaliesDe(m) {
  return m.verifs.filter((v) => v.etat !== "ok").map((v) => ({
    code: v.code, cat: v.cat || null, montantC: v.montantC || 0, niveau: v.etat === "rouge" ? "orange" : "orange", certain: !!v.certain, titre: v.titre, source: v.source || null,
    mission: m.cle, ficheId: v.ficheId, mois: v.mois, employeur: m.employeur, etat: v.etat === "relire" ? "relire" : v.certain ? "rouge" : "orange", question: v.question || null, nomMission: nomMission(m),
  }));
}
