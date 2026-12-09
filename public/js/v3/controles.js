// @ts-check
/**
 * Paie Juste v3 — contrôles d'un lot de fiches : loi + contrat + pointage, puis synthèse (fonctions pures, sans réseau).
 * Les montants attendus viennent du moteur testé (calculerMois via analyserFiche), jamais de l'IA.
 */
import { analyserFiche } from "../fiche.js";
import { smicHoraire } from "../engine.js";
import { SOURCES } from "./sources.js";
import { bilanMois, fmtH } from "./pointage.js";
import { analyserMissions } from "./missions.js";
/** Nombre de dimanches du mois « AAAA-MM » (semaines qui s'y terminent). */
const dimanches = (p) => { const [a, m] = p.split("-").map(Number); let n = 0; for (let j = 1; j <= 31; j++) { const d = new Date(Date.UTC(a, m - 1, j)); if (d.getUTCMonth() !== m - 1) break; if (d.getUTCDay() === 0) n++; } return n; };

const c = (eur) => Math.round((eur ?? 0) * 100);
const HS25_MAX_MOIS = 8 * 52 / 12; // 34,67 h
export const CATEGORIES = Object.freeze({
  base: "Salaire de base", heures_sup: "Heures supplémentaires", heures_comp: "Heures complémentaires",
  fin: "Fin de contrat ou de mission", conges: "Congés payés", contrat: "Écarts avec votre contrat",
  pointage: "Heures pointées non payées", retenues: "Retenues sur le salaire",
});
const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const VIDES = new Set(["employeur", "societe", "sarl", "sas", "sasu", "eurl", "sa", "agence", "entreprise", "les", "des", "and", "the"]);
const mots = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !VIDES.has(w));
/** Même employeur ? (mots significatifs en commun, sans « SARL », « Employeur : »…) */
export function memeEmployeur(a, b) { const A = new Set(mots(a)), B = mots(b); const communs = B.filter((w) => A.has(w)).length; return communs >= Math.min(2, A.size, new Set(B).size) && communs > 0; }
export const periodeDe = (f) => (f.annee && f.mois ? `${f.annee}-${String(f.mois).padStart(2, "0")}` : null);

/** Le contrat s'applique-t-il à cette fiche ? (même employeur si connu, période comprise dans le contrat) */
export function contratApplique(contrat, item) {
  if (!contrat || !contrat.taux && !contrat.hebdo) return false;
  const p = periodeDe(item.fiche); if (!p) return false;
  if (contrat.debut && p < contrat.debut.slice(0, 7)) return false;
  if (contrat.fin && p > contrat.fin.slice(0, 7)) return false;
  if (contrat.employeur && item.employeur && !memeEmployeur(contrat.employeur, item.employeur)) return false;
  return true;
}

/**
 * Contrôle UNE fiche.
 * @param {{id:string, fiche:Record<string,any>, employeur?:string|null}} item
 * @param {{contrat?:any, jours?:any[], seulePourLeMois?:boolean}} ctx
 */
export function controlerFiche(item, ctx = {}) {
  const f = item.fiche, periode = periodeDe(f);
  const type = f.type_contrat || (ctx.contrat && contratApplique(ctx.contrat, item) ? ctx.contrat.type : null) || "cdi";
  const A = analyserFiche(f, { type, voisins: ctx.voisins || null });
  // intérim lu ligne par ligne : le calcul se fait MISSION PAR MISSION (missions.js) ; l'ancien calcul du mois entier ne parle plus de base, heures sup, fin de mission, congés payés
  const detailActif = type === "interim" && !!f.detail?.blocs?.length && !!f.brut;
  const plusieursMissions = (f.detail?.blocs?.length || 0) > 1 || new Set((f.detail?.blocs || []).flatMap((b) => b.lignes.filter((l) => l.type === "normal").map((l) => l.taux))).size > 1;
  /** @type {any[]} */
  const anomalies = [];
  const push = (a) => anomalies.push({ mois: periode, ficheId: item.id, employeur: item.employeur || null, certain: true, ...a });
  if (!A.ok) return { ok: false, raison: A.raison, anomalies, analyse: A, type, detailActif };
  // lecture pas crédible : AUCUNE accusation, seulement « à relire » (une ligne par champ, correction en un geste), jamais dans le total sûr
  if (A.relire?.length) {
    const enjeuC = A.manqueBrut || 0;
    for (const x of A.relire) push({ code: "a_relire", cat: "relire", champ: x.champ, valeur: x.valeur, probleme: x.code, montantC: 0, enjeuC, niveau: "orange", etat: "relire", certain: false, titre: titreRelire(x), source: null });
    if (A.fiable === false && !A.lignes.length) return { ok: true, analyse: A, anomalies, bilan: null, type, detailActif };
  }
  const fiable = !A.relire?.length;
  const fin = type === "interim" ? SOURCES.finInterim : SOURCES.finCdd;
  for (const r of fiable ? A.raisons : []) {
    if (detailActif && ["base", "heures_sup", "heures_comp", "indemnite_fin", "indemnite_conges"].includes(r.cle)) continue; // remplacé par le calcul mission par mission
    if (r.petit) { const l = A.lignes.find((x) => x.cle === r.cle); push({ code: "petit_ecart", cat: r.cle === "indemnite_fin" ? "fin" : r.cle === "indemnite_conges" ? "conges" : r.cle, montantC: Math.max(0, l?.ecart || 0), niveau: "orange", etat: "relire", certain: false, titre: `Petit écart de ${eur2(Math.max(0, l?.ecart || 0) / 100)} € : probablement un arrondi, à vérifier`, source: SOURCES.contrat }); continue; }
    if (r.code === "smic") { const l = A.lignes.find((x) => x.cle === "base"); push({ code: "smic", cat: "base", montantC: Math.max(0, l?.ecart || 0), niveau: "rouge", titre: `Payé ${eur2(r.taux)} € de l'heure, sous le SMIC (${eur2(r.smic)} €)`, source: SOURCES.smic }); }
    else if (r.code === "base") push({ code: "base", cat: "base", montantC: r.montant, niveau: "orange", titre: "Salaire de base plus bas que les heures × le taux écrits", source: SOURCES.contrat });
    else if (r.code === "heures_sup") push({ code: "hs_majoration", cat: "heures_sup", montantC: r.montant, niveau: "orange", titre: "Heures supplémentaires pas assez majorées", source: SOURCES.hs });
    else if (r.code === "heures_comp") push({ code: "hc_majoration", cat: "heures_comp", montantC: r.montant, niveau: "orange", titre: "Heures complémentaires pas assez majorées", source: SOURCES.hc });
    else if (r.code === "fin") push({ code: "fin", cat: "fin", montantC: r.montant, niveau: "orange", certain: type === "interim" && !f.avec_formation, titre: f.avec_formation ? "Indemnité de fin de mission absente ou trop basse : à vérifier (la fiche compte des heures de formation, la mission continue peut-être)" : type === "interim" ? "Indemnité de fin de mission absente ou trop basse" : "Prime de précarité absente ou trop basse : à vérifier (pas due dans certains CDD)", source: fin });
    else if (r.code === "conges") push({ code: "conges", cat: "conges", montantC: r.montant, niveau: "orange", certain: !f.avec_formation, titre: f.avec_formation ? "Indemnité de congés payés trop basse : à vérifier (la fiche compte des heures de formation, la mission continue peut-être)" : "Indemnité de congés payés trop basse (souvent : calculée sans l'indemnité de fin)", source: type === "interim" ? fin : SOURCES.ccp });
    else if (r.code === "retenues") push({ code: "retenues", cat: "retenues", montantC: r.montant, niveau: "orange", certain: false, titre: "Retenues plus élevées que prévu : à faire expliquer", source: SOURCES.retenues });
  }
  // plus de 8 h sup par semaine payées à +25 % au lieu de +50 % (mois complet seulement)
  const taux = A.taux;
  // Sans heure à +50 % sur la fiche : au-delà de 8 h sup par semaine, c'est +50 %. Sûr au-delà de 8 h × le nombre de semaines du mois ; entre la moyenne (34 h 40) et ce plafond, « à vérifier ».
  if (fiable && !plusieursMissions && (f.heures_base || 0) >= 151 && (f.hs25_heures || 0) > HS25_MAX_MOIS + 0.05 && !(f.hs50_heures > 0)) {
    const plafond = Math.max(HS25_MAX_MOIS, periode ? 8 * dimanches(periode) : 40);
    const sur = f.hs25_heures > plafond + 0.05, exces = f.hs25_heures - (sur ? plafond : HS25_MAX_MOIS);
    push({ code: "hs50", cat: "heures_sup", montantC: c(exces * A.tauxRef * 0.25), niveau: "orange", certain: sur, titre: `${fmtH(exces * 60)} sup payées +25 % au lieu de +50 % (au-delà de 8 h par semaine)${sur ? "" : " : à vérifier semaine par semaine"}`, source: SOURCES.hs });
  }
  // contrat
  const contrat = ctx.contrat;
  let bilan = null;
  if (contrat && contratApplique(contrat, item)) {
    if (fiable && !plusieursMissions && contrat.taux && taux < contrat.taux - 0.004) {
      const B = analyserFiche({ ...f, taux_horaire: Math.max(contrat.taux, taux) }, { type });
      if (B.ok) {
        const extra = B.lignes.reduce((s, l, i) => s + Math.max(0, l.ecart) - Math.max(0, A.lignes[i].ecart), 0);
        if (extra >= 100) push({ code: "taux_contrat", cat: "contrat", montantC: extra, niveau: "orange", titre: `Payé ${eur2(taux)} € de l'heure au lieu de ${eur2(contrat.taux)} € écrits dans votre contrat`, source: SOURCES.contrat });
      }
    }
    const debutMois = contrat.debut && contrat.debut.slice(0, 7) === periode, finMois = contrat.fin && contrat.fin.slice(0, 7) === periode;
    if (contrat.hebdo && !debutMois && !finMois && !(f.absences > 0) && !plusieursMissions) {
      const mensuel = Math.round(contrat.hebdo * 52 / 12 * 100) / 100;
      const h = f.heures_base || 0;
      if (h && h < mensuel - 0.5) push({ code: "heures_contrat", cat: "contrat", montantC: c((mensuel - h) * Math.max(taux, contrat.taux || 0)), niveau: "orange", titre: `${fmtH(h * 60)} payées au lieu de ${fmtH(mensuel * 60)} prévues par votre contrat (${contrat.hebdo} h par semaine)`, source: SOURCES.contrat });
    }
    if ((contrat.type === "cdd" || contrat.type === "interim") && finMois && !(f.indemnite_fin > 0))
      push({ code: "fin_contrat", cat: "fin", montantC: Math.round(c(f.brut) * 0.1), niveau: "orange", certain: false, titre: "Dernier mois du contrat sans indemnité de fin : à vérifier (elle peut arriver sur la fiche suivante)", source: contrat.type === "interim" ? SOURCES.finInterim : SOURCES.finCdd });
  }
  // pointage : heures notées sur le téléphone comparées aux heures payées
  if (ctx.jours && ctx.jours.length && periode && ctx.seulePourLeMois !== false) {
    const hebdo = contrat?.hebdo || 35;
    bilan = bilanMois(ctx.jours, periode, hebdo);
    if (bilan.semaines) {
      const tr = A.tauxRef;
      // ce qui manque : heures pointées au-delà du contrat, moins les heures en plus payées sur la fiche
      const manque = (b) => {
        const p25 = (f.hs25_heures || 0) * 60, p50 = (f.hs50_heures || 0) * 60, p10 = (f.hc10_heures || 0) * 60, pc25 = (f.hc25_heures || 0) * 60;
        const m50 = Math.max(0, b.hs50 - p50), m25 = Math.max(0, b.hs25 + b.hs50 - p25 - p50 - m50);
        const mc25 = Math.max(0, b.hc25 - pc25), mc10 = Math.max(0, b.hc10 + b.hc25 - p10 - pc25 - mc25);
        return { min: m25 + m50 + mc10 + mc25, c: Math.round(m25 / 60 * tr * 1.25 * 100) + Math.round(m50 / 60 * tr * 1.5 * 100) + Math.round(mc10 / 60 * tr * 1.1 * 100) + Math.round(mc25 / 60 * tr * 1.25 * 100) };
      };
      // sûr : semaines entières dans le mois ; à vérifier : semaine à cheval sur deux mois (l'employeur peut la payer le mois suivant)
      const tout = manque(bilan), sur = manque(bilanMois(ctx.jours, periode, hebdo, { entieres: true }));
      if (sur.c >= 100) push({ code: "pointage_hs", cat: "pointage", montantC: sur.c, niveau: sur.c >= 5000 ? "rouge" : "orange", titre: `Vous avez pointé ${fmtH(sur.min)} en plus qui ne sont pas payées`, source: SOURCES.preuve });
      if (tout.c - sur.c >= 100) push({ code: "pointage_bord", cat: "pointage", montantC: tout.c - sur.c, niveau: "orange", certain: false, titre: `${fmtH(tout.min - sur.min)} en plus sur une semaine à cheval sur deux mois : à vérifier sur la fiche suivante`, source: SOURCES.preuve });
      if (bilan.nuitMin >= 60) push({ code: "nuit", cat: "pointage", montantC: 0, niveau: "info", certain: false, titre: `${fmtH(bilan.nuitMin)} de nuit pointées (21 h – 6 h) : contreparties à vérifier`, source: SOURCES.nuit });
      if (bilan.dimancheMin >= 60) push({ code: "dimanche", cat: "pointage", montantC: 0, niveau: "info", certain: false, titre: `${fmtH(bilan.dimancheMin)} le dimanche : majoration à vérifier selon votre convention`, source: SOURCES.dimanche });
    }
  }
  return { ok: true, analyse: A, anomalies, bilan, type, detailActif };
}
const eur2 = (x) => Number(x).toFixed(2).replace(".", ",");
/** @param {{code:string, valeur:number|null, detail?:string}} x */
function titreRelire(x) {
  const v = x.valeur == null ? "" : Number(x.valeur).toFixed(2).replace(".", ",");
  if (x.code === "taux") return `Taux horaire lu : ${v} € : pas crédible, à relire`;
  if (x.code === "taux_isole") return `Taux horaire lu : ${v} € : très différent des autres mois (${x.detail || ""}), à relire`;
  if (x.code === "heures") return `Heures lues : ${v.replace(",00", "")} h : pas crédible pour un mois, à relire`;
  if (x.code === "base_incoherente") return `Salaire de base lu : ${v} € : ne correspond pas aux heures × le taux, à relire`;
  return `Le brut lu (${v} €) ne correspond pas à la somme des lignes (${x.detail || ""}) : à relire`;
}
const fmt1 = (x) => (Math.round(x * 100) / 100).toString().replace(".", ",");

/**
 * Contrôle un lot entier et fait la synthèse.
 * @param {Array<{id:string, fiche:any, employeur?:string|null, source?:string}>} items
 * @param {{contrat?:any, jours?:any[], aujourdhui?:string}} ctx
 */
/** Taux horaire médian des AUTRES fiches du même employeur et salarié (recoupement entre mois voisins) ; null s'il y en a moins de 2. */
function tauxVoisins(items, it) {
  const k = norm(it.employeur) + "|" + (it.salarie || "");
  const t = items.filter((x) => x !== it && x.fiche.taux_horaire > 0 && !x.fiche.confirme && norm(x.employeur) + "|" + (x.salarie || "") === k && (x.fiche.heures_base || 0) >= 100).map((x) => x.fiche.taux_horaire).sort((a, b) => a - b);
  if (t.length < 2 || !it.employeur && !it.salarie && t.length < 3) return null;
  return { median: t[Math.floor(t.length / 2)], n: t.length };
}

export function synthese(items, ctx = {}) {
  const vus = new Map(); const resultats = []; const anomalies = []; const aMissions = []; const relireIds = new Set();
  // doublons : même employeur, même mois, mêmes brut et net
  for (const it of items) {
    const f = it.fiche, p = periodeDe(f);
    const cle = [norm(it.employeur), it.salarie || "", p, it.ref || "", it.debut || "", f.brut, f.net_avant_impot, f.heures_base].join("|");
    if (p && f.brut && vus.has(cle)) { anomalies.push({ code: "doublon", cat: null, montantC: 0, niveau: "info", certain: false, mois: p, ficheId: it.id, employeur: it.employeur, titre: "Fiche en double : comptée une seule fois", source: null }); resultats.push({ id: it.id, doublon: vus.get(cle) }); continue; }
    vus.set(cle, it.id);
    // le pointage ne s'applique qu'à la fiche du contrat (ou à la seule fiche du mois si pas de contrat)
    const memeMois = items.filter((x) => periodeDe(x.fiche) === p).length;
    const pointageOk = ctx.contrat ? contratApplique(ctx.contrat, it) : memeMois === 1;
    const r = controlerFiche(it, { contrat: ctx.contrat, jours: pointageOk ? ctx.jours : [], seulePourLeMois: true, voisins: tauxVoisins(items, it) });
    resultats.push({ id: it.id, ...r });
    anomalies.push(...r.anomalies);
    if (r.detailActif) { aMissions.push(it); if (r.analyse?.relire?.length) relireIds.add(it.id); }
  }
  // calcul mission par mission (plusieurs missions le même mois, une mission sur plusieurs mois)
  const M = analyserMissions(aMissions, { reponses: ctx.reponses || {}, relireIds });
  anomalies.push(...M.anomalies);
  // fiches manquantes : employeur payé chaque mois avec un trou dans la suite
  const parEmp = new Map();
  for (const it of items) { const p = periodeDe(it.fiche); if (!p || !it.employeur || (it.fiche.heures_base || 0) < 140) continue; const k = norm(it.employeur) + "|" + (it.salarie || ""); if (!parEmp.has(k)) parEmp.set(k, { nom: it.employeur, mois: new Set() }); parEmp.get(k).mois.add(p); }
  for (const { nom, mois } of parEmp.values()) {
    const l = [...mois].sort(); if (l.length < 3) continue;
    for (let p = l[0]; p < l[l.length - 1]; p = moisSuivant(p)) if (!mois.has(p)) anomalies.push({ code: "fiche_manquante", cat: null, montantC: 0, niveau: "info", certain: false, mois: p, ficheId: null, employeur: nom, titre: `Pas de fiche de paie pour ${moisLong(p)} chez ${nom}`, source: SOURCES.bulletin });
  }
  // ancienneté : plus de 3 ans → peut-être prescrit
  const auj = ctx.aujourdhui || new Date().toISOString().slice(0, 7);
  for (const a of anomalies) if (a.mois && a.montantC > 0 && moisEntre(a.mois, auj) > 36) { a.prescrit = true; a.titre += " (plus de 3 ans : peut-être trop ancien)"; }
  // état de chaque anomalie : rouge = sûr (compté), orange = à vérifier / à relire (jamais compté dans le total sûr)
  for (const a of anomalies) a.etat = a.niveau === "info" ? "info" : a.etat === "relire" ? "relire" : a.certain && !a.prescrit ? "rouge" : "orange";
  const total = { certainC: 0, aVerifierC: 0, parCat: /** @type {Record<string, number>} */ ({}), nbRelire: anomalies.filter((a) => a.etat === "relire" && a.code === "a_relire").length };
  for (const a of anomalies) {
    if (!a.cat || !a.montantC) continue;
    if (a.certain && !a.prescrit) { total.certainC += a.montantC; total.parCat[a.cat] = (total.parCat[a.cat] || 0) + a.montantC; }
    else total.aVerifierC += a.montantC;
  }
  const rang = { rouge: 0, orange: 1, info: 2 };
  anomalies.sort((x, y) => rang[x.niveau] - rang[y.niveau] || y.montantC - x.montantC || String(x.mois).localeCompare(String(y.mois)));
  // frise mois par mois
  const frise = new Map();
  for (const it of items) { const p = periodeDe(it.fiche); if (!p) continue; const m = frise.get(p) || { mois: p, fiches: 0, brutC: 0, manqueC: 0, niveau: "vert" }; m.fiches++; m.brutC += c(it.fiche.brut); frise.set(p, m); }
  for (const a of anomalies) { if (!a.mois) continue; const m = frise.get(a.mois) || { mois: a.mois, fiches: 0, brutC: 0, manqueC: 0, niveau: "vert" }; if (a.certain && a.montantC) m.manqueC += a.montantC; if (a.niveau === "rouge") m.niveau = "rouge"; else if (a.niveau === "orange" && m.niveau !== "rouge") m.niveau = "orange"; else if (a.niveau === "info" && m.niveau === "vert") m.niveau = "info"; frise.set(a.mois, m); }
  const lisibles = resultats.filter((r) => r.ok).length;
  return { total, anomalies, missions: M.missions, frise: [...frise.values()].sort((a, b) => (a.mois < b.mois ? -1 : 1)), resultats, nbFiches: items.length, nbControlees: lisibles, nbDoublons: resultats.filter((r) => r.doublon).length,
    convention: ctx.contrat?.convention ? { texte: ctx.contrat.convention, source: SOURCES.convention } : { texte: null, source: SOURCES.convention } };
}
export const moisSuivant = (p) => { let [y, m] = p.split("-").map(Number); m++; if (m > 12) { m = 1; y++; } return `${y}-${String(m).padStart(2, "0")}`; };
const moisEntre = (a, b) => { const [y1, m1] = a.split("-").map(Number), [y2, m2] = b.split("-").map(Number); return (y2 - y1) * 12 + m2 - m1; };
const NOMS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export const moisLong = (p) => `${NOMS[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`;
export { smicHoraire };
