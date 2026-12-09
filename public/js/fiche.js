// @ts-check
/**
 * Paie Juste — analyse d'une fiche de paie lue (mode facile). Fonctions pures, sans réseau.
 * Les montants attendus sont calculés par le moteur testé (calculerMois / estimerNet), jamais par l'IA.
 */
import { calculerMois, estimerNet, smicHoraire } from "./engine.js";

const c = (eur) => Math.round((eur ?? 0) * 100);
const HS25_MAX_MOIS = 8 * 52 / 12; // 8 h par semaine à +25 % (L3121-36), ramenées au mois

/** Plafonds de bon sens pour une lecture (photo ou texte) : au-delà, on demande de relire au lieu d'accuser. */
export const PLAUSIBLE = { tauxMinSmic: 0.5, tauxMax: 150, heuresMax: 300, ecartVoisins: 0.3 };

/**
 * Une valeur lue est-elle crédible ? Retourne les champs à relire (jamais comptés dans le total sûr).
 * Contrôles : taux horaire entre 50 % du SMIC et 150 €/h · heures du mois ≤ 300 · heures × taux ≈ salaire de base · brut ≈ somme des lignes ·
 * taux proche de celui des autres mois du même employeur (`voisins` : {median, n}).
 * Une valeur corrigée à la main (`f.confirme`) est crue.
 * @param {Record<string, any>} f @param {number|null} smic @param {{median:number, n:number}|null} [voisins]
 * @returns {Array<{code: string, champ: string, valeur: number|null, detail?: string}>}
 */
export function verifierPlausibilite(f, smic, voisins = null) {
  if (f.confirme === true) return [];
  const pb = [];
  const v = (k) => f[k] ?? 0;
  const heures = f.heures_base ?? null;
  const taux = f.taux_horaire ?? (f.salaire_base != null && heures ? f.salaire_base / heures : null);
  const tauxMin = f.taux_min ?? taux;
  if (taux != null && (taux > PLAUSIBLE.tauxMax || (smic != null && Math.min(taux, tauxMin ?? taux) < smic * PLAUSIBLE.tauxMinSmic) || taux <= 0)) pb.push({ code: "taux", champ: "taux_horaire", valeur: taux });
  else if (taux != null && !(f.type_contrat === "interim" && f.detail?.blocs?.length) && voisins && voisins.n >= 2 && voisins.median > 0 && Math.abs(taux / voisins.median - 1) > PLAUSIBLE.ecartVoisins) pb.push({ code: "taux_isole", champ: "taux_horaire", valeur: taux, detail: `les autres mois : ${Math.round(voisins.median * 100) / 100} €/h` });
  if (heures != null && (heures > PLAUSIBLE.heuresMax || heures < 0)) pb.push({ code: "heures", champ: "heures_base", valeur: heures });
  if (f.taux_horaire && heures && f.salaire_base != null && f.salaire_base > 0) {
    const r = f.salaire_base / (heures * f.taux_horaire); // écart énorme : un des trois chiffres est mal lu (un petit écart est traité plus bas, avec tolérance)
    if (r > 1.5 || r < 0.5) pb.push({ code: "base_incoherente", champ: "salaire_base", valeur: f.salaire_base });
  }
  if (f.brut) {
    const somme = v("salaire_base") + v("hs25_montant") + v("hs50_montant") + v("hc10_montant") + v("hc25_montant") + v("primes") + v("autres_lignes") + v("indemnite_fin") + v("indemnite_conges") - v("absences") - v("cet_mis");
    const ecart = Math.abs(somme - f.brut);
    if (ecart > Math.max(1, f.brut * 0.002) && f.salaire_base != null) pb.push({ code: "brut_incoherent", champ: "brut", valeur: f.brut, detail: `lignes ${Math.round(somme * 100) / 100} € · brut ${f.brut} €` });
  }
  const ok = Array.isArray(f.confirme) ? f.confirme : []; // champs déjà corrigés ou confirmés par la personne
  return pb.filter((x) => !ok.includes(x.champ));
}

/**
 * @param {Record<string, any>} f valeurs confirmées par la personne (mêmes clés que la lecture)
 * @param {{type?: "cdi"|"cdd"|"interim", heuresEnPlus?: number}} rep réponses aux questions
 */
export function analyserFiche(f, rep = {}) {
  const periode = f.annee && f.mois ? `${f.annee}-${String(f.mois).padStart(2, "0")}` : null;
  const type = rep.type || f.type_contrat || "cdi";
  const heures = f.heures_base ?? null;
  let taux = f.taux_horaire ?? (f.salaire_base && heures ? f.salaire_base / heures : null);
  if (!periode || !taux || !heures) return { ok: false, raison: "incomplet" };
  taux = Math.round(taux * 10000) / 10000;
  const smic = smicHoraire(periode);
  if (smic === null) return { ok: false, raison: "periode" };
  // lecture crédible ? sinon on ne calcule rien d'accusateur : les champs douteux sont à relire (jamais dans le total sûr)
  const relire = verifierPlausibilite(f, smic, rep.voisins || null);
  if (relire.some((x) => ["taux", "taux_isole", "heures", "base_incoherente"].includes(x.code)))
    return { ok: true, fiable: false, relire, periode, type, taux, smic, tauxRef: Math.max(taux, smic), manqueBrut: 0, manqueNet: 0, niveau: "orange", raisons: [], lignes: [], retenues: null, attendu: null };
  const tauxRef = Math.max(taux, smic);
  const partiel = heures < 151.66 && !(f.hs25_heures || f.hs50_heures);
  // heures travaillées absentes de la fiche, déclarées par la personne
  const enPlus = Math.max(0, rep.heuresEnPlus || 0);
  let hs25 = f.hs25_heures || 0, hs50 = f.hs50_heures || 0, hc10 = f.hc10_heures || 0, hc25 = f.hc25_heures || 0;
  if (enPlus) {
    if (partiel) { const cap = Math.max(0, heures / 10 - hc10); const a = Math.min(enPlus, cap); hc10 += a; hc25 += enPlus - a; }
    else { const cap = Math.max(0, HS25_MAX_MOIS - hs25); const a = Math.min(enPlus, cap); hs25 += a; hs50 += enPlus - a; }
  }
  const avecFin = (f.indemnite_fin || 0) > 0 || (type === "interim" && (f.indemnite_conges || 0) > 0);
  const commun = { periode, type, heures_base: heures, primes: f.primes || 0, avec_fin: avecFin, avec_iccp: (f.indemnite_conges || 0) > 0,
    cadre: !!f.cadre, alsace: !!f.alsace_moselle, mutuelle: f.mutuelle || 0, pas: f.taux_pas || 0 };
  const E = calculerMois({ ...commun, taux: tauxRef, hs25, hs50, hc10, hc25 });
  if (!E.ok) return { ok: false, raison: "invalide", erreurs: E.erreurs };
  const r = E.r;
  // ce que la fiche a payé pour les mêmes lignes
  const payeBase = f.salaire_base != null ? c(f.salaire_base) : c(heures * taux);
  const payeHs = c(f.hs25_montant) + c(f.hs50_montant), payeHc = c(f.hc10_montant) + c(f.hc25_montant);
  const payeFin = c(f.indemnite_fin), payeIccp = c(f.indemnite_conges), payePrimes = c(f.primes);
  const lignes = [
    { cle: "base", attendu: r.base, paye: payeBase },
    { cle: "heures_sup", attendu: r.hs, paye: payeHs },
    { cle: "heures_comp", attendu: r.hc, paye: payeHc },
    { cle: "indemnite_fin", attendu: r.fin, paye: payeFin },
    { cle: "indemnite_conges", attendu: r.iccp, paye: payeIccp },
  ].map((l) => {
    // tolérance d'arrondi : en dessous, rien n'est signalé ; juste au-dessus (jusqu'à 3×), « petit écart » à vérifier ; au-delà, un manque
    const tol = l.cle === "base" ? Math.max(300, Math.round(3 * heures)) : Math.max(300, Math.round(l.attendu * 0.005));
    const ecart = l.attendu - l.paye;
    return { ...l, ecart, tol, etat: ecart > 3 * tol ? "manque" : ecart > tol ? "petit" : "ok" };
  });
  // une fiche qui a déjà un vrai manque : on additionne aussi les petits écarts de ses autres lignes (≥ 1 €) ; sans vrai manque, les écarts d'arrondi ne comptent pas
  const manqueBrut = lignes.some((l) => l.etat === "manque") ? Math.max(0, lignes.reduce((s, l) => s + (l.ecart >= 100 ? l.ecart : 0), 0)) : 0;
  const ratioNet = r.brut > 0 ? r.netAvantImpot / r.brut : 0.78;
  const manqueNet = Math.round(manqueBrut * ratioNet);
  const raisons = [];
  const smicBas = taux < smic - 0.004 || (f.taux_min != null && f.taux_min < smic - 0.004);
  const lb = lignes.find((l) => l.cle === "base");
  const etatDe = (l) => (l.etat === "petit" ? { petit: true } : {});
  if (smicBas && lb && lb.etat !== "ok") raisons.push({ code: "smic", taux: Math.min(taux, f.taux_min ?? taux), smic, cle: "base", ...etatDe(lb) });
  if (lb && lb.etat !== "ok" && !smicBas) raisons.push({ code: "base", montant: lb.ecart, cle: "base", ...etatDe(lb) });
  const ajoute = (cle, code, extra = {}) => { const l = lignes.find((x) => x.cle === cle); if (l && l.etat !== "ok") raisons.push({ code, montant: l.ecart, cle, ...extra, ...etatDe(l) }); };
  ajoute("heures_sup", enPlus && !partiel ? "heures_en_plus" : "heures_sup", { heures: enPlus });
  ajoute("heures_comp", enPlus && partiel ? "heures_en_plus" : "heures_comp", { heures: enPlus });
  ajoute("indemnite_fin", "fin");
  ajoute("indemnite_conges", "conges");
  // contrôle des retenues (information, hors réclamation) : cotisations estimées sur le brut de la fiche
  let retenues = null;
  if (f.brut && f.net_avant_impot) {
    const brutFiche = c(f.brut);
    const est = estimerNet(brutFiche, payeHs, payeHc, commun);
    // cotisations du salarié lues colonne par colonne (part salarié seule) : on compare brut − cotisations, sans les frais non soumis ni l'acompte
    const netFiche = f.cotisations_salarie != null ? brutFiche - c(f.cotisations_salarie) : c(f.net_avant_impot);
    const ecart = est.netAvantImpot - netFiche; // > 0 : la fiche verse moins que l'estimation
    retenues = { netEstime: est.netAvantImpot, netFiche, ecart, etat: ecart > Math.max(500, brutFiche * 0.03) ? "eleve" : "ok" };
    if (retenues.etat === "eleve") raisons.push({ code: "retenues", montant: ecart, cle: "cotisations" });
  }
  const niveau = manqueBrut >= 5000 || raisons.some((x) => x.code === "smic" && !x.petit) ? "rouge" : manqueBrut >= 100 || retenues?.etat === "eleve" || raisons.length ? "orange" : "vert";
  const fiable = relire.length === 0;
  return { ok: true, fiable, relire, periode, type, taux, smic, tauxRef, manqueBrut, manqueNet, niveau, raisons, lignes, retenues, attendu: r };
}
