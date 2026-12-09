// @ts-check
/**
 * Paie Juste v3 — ticket de caisse d'une fiche de paie.
 * Construit uniquement à partir des chiffres écrits sur la fiche. Fonctions pures, jamais d'IA.
 */
import { calculerLigne, cts, eur, nb, TOLERANCE_C, ecartHeuresSup } from "./missions.js";
import { categorieRetenue } from "./bulletin.js";

const NOMS_MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export const CAT_NOM = Object.freeze({
  retraite: "Retraite", sante: "Santé / prévoyance", chomage: "Chômage", csg_crds: "CSG/CRDS",
  mutuelle: "Mutuelle", reduction: "Réduction pour heures supplémentaires", autre: "Autres retenues", impot: "Impôt à la source",
});
const CAT_ORDRE = ["retraite", "sante", "chomage", "csg_crds", "mutuelle", "reduction", "autre"];
const tauxTxt = (x) => { const r = Math.round(x * 10000) / 10000; const dec = (String(r).split(".")[1] || "").length; return r.toFixed(Math.max(2, dec)).replace(".", ","); };
/** Taux d'une indemnité (0,1 → « 10,00 % ») */
const pctTxt = (t) => `${((t ?? 0.1) * 100).toFixed(2).replace(".", ",")}\u00a0%`;
const dateCourte = (j) => (j ? `${j.slice(8, 10)}/${j.slice(5, 7)}` : "?");
const estHeures = (type) => !["prime", "indemnite_ns", "ifm", "iccp", "cet", "autre"].includes(type);

/** Nom d'article, en mots simples. */
export function nomArticle(l) {
  if (l.type === "prime" && /panier|repas/i.test(l.libelle || "")) return "Paniers";
  if (l.type === "indemnite_ns" || l.type === "autre" || l.type === "autre_heures" || l.type === "prime" || l.type === "absence") {
    const s = String(l.libelle || "").replace(/\bIndem\.?\s*/i, "Indemnité ").replace(/\bHrs?\b\.?/i, "Heures").replace(/\s+/g, " ").trim();
    if (s) return s;
  }
  if (l.type === "cet") {
    // 490 = mise en CET (retenue placée sur le compte épargne-temps) ; 495 = paiement / déblocage du CET
    if (l.code === "490") return "Mise en CET (épargne)" + (l.cetRef === "390" ? " · fin de mission" : l.cetRef === "399" ? " · congés payés" : "");
    if (l.code === "495") return "Paiement / déblocage CET";
    return /acquis/i.test(l.libelle || "") ? "CET mis de côté" : /pris/i.test(l.libelle || "") ? "Paiement / déblocage CET" : (l.libelle || "CET");
  }
  return ({
    normal: "Heures normales", hs25: "Heures sup +25 %", hs50: "Heures sup +50 %",
    hc10: "Heures comp. +10 %", hc25: "Heures comp. +25 %",
    nuit: "Heures de nuit", dimanche: "Heures de dimanche", ferie: "Heures de jour férié",
    conge: "Congés payés pris", formation: "Heures de formation",
    ifm: "Prime de fin de mission", iccp: "Congés payés",
  }[l.type] || l.libelle || "Ligne");
}

/**
 * Une ligne d'article au format ticket : « Heures normales 120 h × 12,10 € = 1 452,00 € ».
 * @param {{type:string, libelle?:string, base:number|null, taux:number|null, montant:number}} l
 */
export function phraseArticle(l) {
  const nom = nomArticle(l), mt = eur(cts(l.montant));
  const q = l.base != null ? nb(l.base) : null, tx = l.taux != null ? tauxTxt(l.taux) : null;
  if (l.type === "ifm" || l.type === "iccp") return `${nom} ${q != null ? q + "\u00a0×\u00a0" : ""}${pctTxt(l.taux)} = ${mt}`;
  if (q != null && tx != null) return estHeures(l.type) ? `${nom} ${q}\u00a0h\u00a0×\u00a0${tx}\u00a0€ = ${mt}` : `${nom} ${q}\u00a0×\u00a0${tx}\u00a0€ = ${mt}`;
  if (q != null) return `${nom} ${q}${estHeures(l.type) ? "\u00a0h" : ""} = ${mt}`;
  return `${nom} = ${mt}`;
}

/** Détail quantité × prix, sans le montant (celui-ci va à droite du ticket). */
export function detailArticle(l) {
  const q = l.base != null ? nb(l.base) : null, tx = l.taux != null ? tauxTxt(l.taux) : null;
  if (l.type === "ifm" || l.type === "iccp") return `${q != null ? q + "\u00a0×\u00a0" : ""}${pctTxt(l.taux)}`; // un taux en %, jamais en €
  if (q != null && tx != null) return estHeures(l.type) ? `${q}\u00a0h\u00a0×\u00a0${tx}\u00a0€` : `${q}\u00a0×\u00a0${tx}\u00a0€`;
  if (q != null) return estHeures(l.type) ? `${q}\u00a0h` : String(q);
  return "";
}

function verifArticle(l, mission, tauxNormal = null) {
  const payeC = cts(l.montant), texte = phraseArticle(l), nom = nomArticle(l), detail = detailArticle(l);
  const fin = (o) => ({ nom, detail, ...o });
  if (["hs25", "hs50", "hc10", "hc25"].includes(l.type) && tauxNormal) {
    const e = ecartHeuresSup(l, tauxNormal);
    if (e) {
      const t2 = (x) => (Math.round(x * 10000) / 10000).toFixed(Math.max(2, (String(Math.round(x * 10000) / 10000).split(".")[1] || "").length)).replace(".", ",");
      const pc = { hs25: "25", hs50: "50", hc10: "10", hc25: "25" }[l.type];
      const qui = l.type.startsWith("hs") ? "Heures sup'" : "Heures complémentaires";
      if (e.alerte) return fin({ texte, montantC: payeC, type: l.type, etat: "rouge", hsEcartC: e.ecartC,
        explication: `${qui} payées ${t2(e.tauxPaye)} € de l'heure au lieu de ${t2(e.tauxLegal)} € (${t2(tauxNormal)} € + ${pc} %) : il manque ${eur(e.ecartC)}.`,
        pourquoi: `${qui} payées ${eur(e.ecartC)} de moins que le taux légal` });
      return fin({ texte, montantC: payeC, type: l.type, etat: "ok", hsEcartC: e.ecartC,
        explication: e.ecartC ? `${qui} : ${t2(e.tauxPaye)} € de l'heure pour ${t2(e.tauxLegal)} € attendus (${t2(tauxNormal)} € + ${pc} %) : écart d'arrondi de ${eur(e.ecartC)}, négligeable.` : `${qui} : ${t2(e.tauxPaye)} € de l'heure = ${t2(tauxNormal)} € + ${pc} %, le taux exact.` });
    }
  }

  if (l.type === "ifm" || l.type === "iccp") {
    const r = mission && (l.type === "ifm" ? mission.ifm : mission.iccp);
    let attenduC = null;
    if (l.base != null && l.taux != null) attenduC = Math.round(cts(l.base) * l.taux);
    else if (l.base != null) attenduC = Math.round(cts(l.base) * 0.1);
    const ecart = attenduC != null ? attenduC - payeC : null;
    if (r && r.etat === "rouge") {
      return fin({ texte, montantC: payeC, type: l.type, etat: "rouge", explication: l.type === "ifm"
        ? `La prime de fin de mission devrait être 10 % du brut de la mission, soit ${eur(r.attenduC)} ; la fiche indique ${eur(payeC)}.`
        : `Les congés payés devraient être 10 % du brut, prime de fin de mission comprise, soit ${eur(r.attenduC)} ; la fiche indique ${eur(payeC)}.` });
    }
    if (r && r.etat === "orange") {
      return fin({ texte, montantC: payeC, type: l.type, etat: "orange", explication: r.titre || "Il me manque une information pour vérifier cette indemnité." });
    }
    if (ecart != null && Math.abs(ecart) > TOLERANCE_C) {
      return fin({ texte, montantC: payeC, type: l.type, etat: "rouge", explication: `10 % de ${eur(cts(l.base))} font ${eur(attenduC)} ; la fiche indique ${eur(payeC)}.` });
    }
    if (ecart != null && Math.abs(ecart) > 10) {
      return fin({ texte, montantC: payeC, type: l.type, etat: "orange", explication: `Petit écart d'arrondi : 10 % de ${eur(cts(l.base))} font ${eur(attenduC)} ; la fiche indique ${eur(payeC)}.` });
    }
    const base = l.base != null ? ` de ${eur(cts(l.base))}` : "";
    return fin({ texte, montantC: payeC, type: l.type, etat: "ok", explication: `${nomArticle(l)} : 10 %${base}, soit ${eur(payeC)}, comme sur la fiche.` });
  }
  const calc = calculerLigne(l);
  if (calc.verifiable) {
    const unite = estHeures(l.type) ? "\u00a0h × " : " × ";
    const eq = `${nb(l.base)}${unite}${tauxTxt(l.taux)}\u00a0€ = ${eur(calc.attenduC)}`;
    if (Math.abs(calc.ecartC) > TOLERANCE_C) {
      return fin({ texte, montantC: payeC, type: l.type, etat: calc.etat === "relire" ? "orange" : "rouge", explication: `${nomArticle(l)} : ${eq} ; la fiche indique ${eur(payeC)}.` });
    }
    if (Math.abs(calc.ecartC) > 10) {
      return fin({ texte, montantC: payeC, type: l.type, etat: "orange", explication: `Petit écart d'arrondi : ${eq} ; la fiche indique ${eur(payeC)}.` });
    }
    if (mission && (l.type === "hs25" || l.type === "hs50")) {
      const v = mission.verifs.find((x) => x.cle === "hs" || x.code === "hs_majoration");
      if (v && v.etat !== "ok") return fin({ texte, montantC: payeC, type: l.type, etat: v.etat === "rouge" ? "rouge" : "orange", explication: v.titre });
    }
    return fin({ texte, montantC: payeC, type: l.type, etat: "ok", explication: `${nomArticle(l)} : ${eq}, comme sur la fiche.` });
  }
  if (l.type === "absence") return fin({ texte, montantC: payeC, type: l.type, etat: "ok", explication: `Retenue pour absence : ${eur(Math.abs(payeC))}, comme indiqué sur la fiche.` });
  if (l.type === "cet") return fin({ texte, montantC: payeC, type: l.type, etat: "ok", explication: `${nomArticle(l)} : ${eur(Math.abs(payeC))}, comme indiqué sur la fiche (cette ligne n'est pas un taux horaire).` });
  return fin({ texte, montantC: payeC, type: l.type, etat: "ok", explication: `${nomArticle(l)} : ${eur(payeC)}, montant lu sur la fiche.` });
}

function missionDuBloc(item, b, missions) {
  if (!missions?.length) return null;
  return missions.find((x) => x.numero === (b.numero || null) && x.blocs.some((bb) => bb.ficheId === item.id)) || null;
}

/**
 * Ticket d'une fiche : articles, total brut, retenues groupées, net à payer.
 * Les totaux affichés sont ceux imprimés sur la fiche.
 * @param {{id?:string, employeur?:string|null, salarie?:string|null, ref?:string|null, fiche:Record<string,any>}} item
 * @param {any[]} [missions]
 */
export function faireTicket(item, missions = []) {
  const f = item.fiche || {};
  const brutC = f.brut != null ? cts(f.brut) : null;
  const netAvantC = f.net_avant_impot != null ? cts(f.net_avant_impot) : null;
  const netC = f.net_paye != null ? cts(f.net_paye) : (f.net_avant_impot != null ? cts(f.net_avant_impot) : null);
  const periode = f.annee && f.mois ? `${NOMS_MOIS[f.mois - 1]} ${f.annee}` : "";
  const detail = f.detail || {};
  const blocs = detail.blocs || [];
  const missionsParts = [];
  const articles = [];
  const nonSoumis = [];

  for (const b of blocs) {
    const mission = missionDuBloc(item, b, missions);
    const lignes = [];
    const tauxNormal = b.lignes.find((x) => x.type === "normal" && x.taux > 0)?.taux || null;
    for (const l of b.lignes) {
      const v = verifArticle(l, mission, tauxNormal);
      if (l.type === "indemnite_ns") { v.nonSoumis = true; nonSoumis.push(v); continue; }
      lignes.push(v); articles.push(v);
    }
    if (!lignes.length) continue;
    const chez = b.client ? `chez ${b.client}` : item.employeur ? `via ${item.employeur}` : "";
    missionsParts.push({
      titre: [b.numero ? `Mission ${b.numero}` : (blocs.length > 1 ? "Mission" : ""), chez].filter(Boolean).join(" ") || "Mission",
      dates: b.du ? `du ${dateCourte(b.du)}${b.au ? " au " + dateCourte(b.au) : ""}` : "",
      numero: b.numero, client: b.client, lignes,
    });
  }

  if (!blocs.length) {
    const add = (type, base, taux, montant, libelle) => {
      if (montant == null || montant === 0) return;
      articles.push(verifArticle({ type, base: base ?? null, taux: taux ?? null, montant, libelle }, null));
    };
    add("normal", f.heures_base, f.taux_horaire, f.salaire_base, "Heures normales");
    add("hs25", f.hs25_heures, null, f.hs25_montant);
    add("hs50", f.hs50_heures, null, f.hs50_montant);
    add("hc10", f.hc10_heures, null, f.hc10_montant);
    add("hc25", f.hc25_heures, null, f.hc25_montant);
    if (f.primes) add("prime", null, null, f.primes, "Primes");
    if (f.absences) add("absence", null, null, -Math.abs(f.absences));
    add("ifm", null, 0.1, f.indemnite_fin);
    add("iccp", null, 0.1, f.indemnite_conges);
    if (articles.length) missionsParts.push({ titre: item.employeur || "Votre fiche", dates: "", numero: null, client: null, lignes: articles, sansDetail: true });
  }

  const articlesSommeC = articles.reduce((s, l) => s + l.montantC, 0);
  /** @type {Array<{libelle:string, categorie:string, montantC:number, residuel?:boolean}>} */
  const ret = (detail.retenues || []).map((r) => ({ libelle: r.libelle, categorie: r.categorie || categorieRetenue(r.libelle) || "autre", montantC: cts(r.montant) }));
  if (f.mutuelle && !detail.cotisTable && !ret.some((r) => r.categorie === "mutuelle")) ret.push({ libelle: "Mutuelle", categorie: "mutuelle", montantC: -cts(f.mutuelle) });

  const horsImpot = ret.filter((r) => r.categorie !== "impot");
  const impots = ret.filter((r) => r.categorie === "impot");
  let retenuesHorsImpotC = horsImpot.reduce((s, r) => s + r.montantC, 0);
  let impotC = impots.reduce((s, r) => s + r.montantC, 0);
  const nsC = nonSoumis.reduce((s, l) => s + l.montantC, 0);

  // jamais de ligne inventée pour retomber sur le net : ce qui n'est pas lu reste visible comme un écart
  const residuelCotis = 0;
  const acompteC = cts(detail.acompte || f.acompte || 0);
  const cotisOk = detail.cotisTable ? detail.cotisOk : null;
  const groupes = [];
  for (const cat of CAT_ORDRE) {
    const ls = horsImpot.filter((r) => r.categorie === cat);
    if (!ls.length) continue;
    const montantC = ls.reduce((s, r) => s + r.montantC, 0);
    groupes.push({
      cat, nom: CAT_NOM[cat], montantC, etat: cotisOk === false ? "orange" : "ok",
      explication: cotisOk === false
        ? `À relire : la somme des parts salarié lues (${eur(cts(detail.sommeCotisSalarie || 0))}) n'est pas égale au total des cotisations imprimé (${eur(cts(detail.totalCotisSalarie || 0))}).`
        : ls.length === 1
          ? `${CAT_NOM[cat]} : ${eur(Math.abs(montantC))}, montant lu sur la fiche.`
          : `${CAT_NOM[cat]} : ${ls.map((r) => eur(Math.abs(r.montantC))).join(" + ")} = ${eur(Math.abs(montantC))}, d'après les lignes de la fiche.`,
    });
  }
  const ligneImpot = impots.length ? {
    cat: "impot", nom: CAT_NOM.impot, montantC: impotC, etat: "ok",
    explication: `Impôt à la source : ${eur(Math.abs(impotC))}, comme sur la fiche.`,
  } : null;

  let brutEtat = "ok", brutExpl = "Le total brut est celui imprimé sur la fiche.";
  if (brutC == null) { brutEtat = "orange"; brutExpl = "Le brut n'a pas été lu sur cette fiche."; }
  else if (articles.length && articlesSommeC === brutC) brutExpl = `La somme des lignes (${eur(articlesSommeC)}) est égale au brut imprimé sur la fiche.`;
  else if (!articles.length) { brutEtat = "orange"; brutExpl = "Le détail des lignes n'a pas été lu ; je reprends le brut imprimé sur la fiche."; }
  else if (Math.abs(articlesSommeC - brutC) > 0) {
    brutEtat = Math.abs(articlesSommeC - brutC) > TOLERANCE_C ? "rouge" : "orange";
    brutExpl = `La somme des lignes fait ${eur(articlesSommeC)}, le brut imprimé est ${eur(brutC)}.`;
  }

  const nsFinalC = nonSoumis.reduce((s, l) => s + l.montantC, 0);
  const nsRecapC = detail.nonSoumisRecap != null ? cts(detail.nonSoumisRecap) : null;
  const nsOk = nsRecapC != null ? nsRecapC === nsFinalC : null;
  // net = brut − retenues du salarié − impôt + éléments non soumis − acompte déjà versé
  const netCalculeC = brutC != null ? brutC + retenuesHorsImpotC + impotC + nsFinalC - acompteC : null;
  // ancien format : le net lu peut être le « net avant impôt » sans les frais non soumis
  const netSansNsC = brutC != null ? brutC + retenuesHorsImpotC : null;
  let netEtat = "ok", netExpl = "Le net à payer est celui imprimé sur la fiche.";
  if (netC == null) { netEtat = "orange"; netExpl = "Le net à payer n'a pas été lu sur cette fiche."; }
  else if (netCalculeC != null && netCalculeC === netC) netExpl = `Brut, moins les retenues${impotC ? ", moins l'impôt" : ""}${nsFinalC ? ", plus les frais non soumis" : ""}${acompteC ? ", moins l'acompte déjà versé" : ""} : on retrouve le net imprimé.`;
  else if (netSansNsC != null && netSansNsC === netC) netExpl = "Brut, moins les retenues : on retrouve le net imprimé.";
  else if (netCalculeC != null) {
    netEtat = "orange";
    netExpl = `À relire : le recalcul donne ${eur(netCalculeC)}, le net imprimé est ${eur(netC)} (une ligne de la fiche n'a peut-être pas été lue).`;
  }

  const identiteOk = brutC != null && netC != null; // les totaux du ticket SONT ceux de la fiche
  return {
    ficheId: item.id || null, employeur: item.employeur || null, ref: item.ref || null, salarie: item.salarie || null,
    periode, titre: [item.employeur, periode].filter(Boolean).join(" · ") || "Votre fiche",
    missions: missionsParts, articles,
    brutC, brutEtat, brutExpl, articlesSommeC,
    retenues: groupes, retenuesTotalC: retenuesHorsImpotC, residuelCotis,
    netAvantC, netAvantAffiche: netAvantC != null && brutC != null && netAvantC === brutC + retenuesHorsImpotC,
    impot: ligneImpot, impotC,
    nonSoumis, nsC: nsFinalC, nsRecapC, nsOk,
    acompteC, cotisOk, totalCotisC: detail.totalCotisSalarie != null ? cts(detail.totalCotisSalarie) : null,
    parCat: Object.fromEntries(CAT_ORDRE.map((k) => [k, horsImpot.filter((r) => r.categorie === k).reduce((s, r) => s + r.montantC, 0)])),
    hs: articles.filter((a) => a.hsEcartC != null).map((a) => ({ nom: a.nom, detail: a.detail, ecartC: a.hsEcartC, etat: a.etat })),
    netC, netEtat, netExpl, identiteOk,
  };
}

const MOIS_COURT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
/** « sept. 2026 » */
export const moisCourt = (mois, annee) => (mois && annee ? `${MOIS_COURT[mois - 1]} ${annee}` : "mois ?");

/** Une phrase simple pour dire POURQUOI il manque de l'argent (sans texte de loi : la règle est sur la page « Méthode et sources »). */
export function phrasePourquoi(a) {
  const m = a.montantC ? eur(a.montantC) : "";
  switch (a.code) {
    case "hs_majoration": case "hs50": return `Heures sup' payées ${m} de moins que le taux légal`;
    case "hc_majoration": return `Heures complémentaires payées ${m} de moins que le taux légal`;
    case "fin": return `Prime de fin de mission : il manque ${m}`;
    case "conges": return `Congés payés : il manque ${m}`;
    case "smic": return `Heures payées sous le SMIC : il manque ${m}`;
    case "base": return `Heures payées moins cher que le taux écrit : il manque ${m}`;
    case "taux_contrat": return `Taux horaire plus bas que celui du contrat : il manque ${m}`;
    case "heures_contrat": return `Moins d'heures payées que prévu au contrat`;
    case "pointage_hs": case "pointage_bord": return `Heures pointées mais pas payées : ${m}`;
    case "retenues": return "On vous retire plus que prévu : à faire expliquer";
    case "petit_ecart": return `Petit écart de ${m}, sans doute un arrondi`;
    case "a_relire": case "a_relire_ligne": case "a_relire_mission": return "Un chiffre de la fiche est à relire";
    case "fin_contrat": return "Fin de contrat sans prime de fin : à vérifier";
    default: return String(a.titre || "").split(/ : | \(/)[0];
  }
}

/**
 * Résumé d'une fiche, comme une facture : mois, brut, net, ce qui MANQUE (en €) et pourquoi, en une phrase.
 * @param {any} item fiche lue @param {{anomalies:any[], missions?:any[]}} s synthèse du lot
 */
export function resumeFiche(item, s) {
  const f = item.fiche || {};
  const t = faireTicket(item, s?.missions || []);
  const as = (s?.anomalies || []).filter((a) => a.ficheId === item.id && a.niveau !== "info" && a.code !== "doublon");
  const surs = as.filter((a) => a.etat === "rouge" && a.montantC > 0);
  const aVerifier = as.filter((a) => a.etat !== "rouge");
  const manqueC = surs.reduce((x, a) => x + a.montantC, 0);
  const aVerifierC = aVerifier.reduce((x, a) => x + (a.montantC || 0), 0);
  const principal = [...surs].sort((a, b) => b.montantC - a.montantC)[0] || [...aVerifier].sort((a, b) => (b.montantC || 0) - (a.montantC || 0))[0] || null;
  const etat = surs.length ? "rouge" : aVerifier.length || t.brutEtat === "orange" || t.netEtat === "orange" ? "orange" : "vert";
  let pourquoi = principal ? phrasePourquoi(principal) : null;
  if (!pourquoi && etat === "orange") pourquoi = t.netEtat === "orange" ? "Le net n'a pas pu être vérifié : à relire" : "Le brut n'a pas pu être vérifié : à relire";
  const hsEcartC = (t.hs || []).reduce((x, h) => x + h.ecartC, 0);
  return {
    id: item.id || null, periode: f.annee && f.mois ? `${f.annee}-${String(f.mois).padStart(2, "0")}` : null, mois: moisCourt(f.mois, f.annee),
    employeur: item.employeur || null, ref: item.ref || null, brutC: t.brutC, netC: t.netC, manqueC, aVerifierC, etat,
    pourquoi: pourquoi || "Rien ne manque", rienNeManque: etat === "vert", regle: principal?.source ? "/methode#espace" : null,
    hsEcartC, nbPoints: as.length, ticket: t,
  };
}

/** @param {Array<any>} items @param {any[]} [missions] */
export function ticketsDesItems(items, missions = []) {
  return (items || []).filter((it) => it?.fiche?.est_fiche_de_paie !== false && (it.fiche?.brut != null || it.fiche?.detail?.blocs?.length)).map((it) => faireTicket(it, missions));
}
