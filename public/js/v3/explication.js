// @ts-check
/**
 * Paie Juste v3 — explication d'un mois en français de tous les jours, construite UNIQUEMENT à partir des lignes de la fiche
 * (heures, taux, montants écrits) et du calcul mission par mission. Fonctions pures, aucune IA.
 */
import { TYPES, eur, nb, nomMission } from "./missions.js";

const NOMS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const moisLong = (p) => `${NOMS[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`;
const c = (x) => Math.round((x || 0) * 100 + 1e-7);
const taux2 = (x) => { const r = Math.round(x * 10000) / 10000; const dec = (String(r).split(".")[1] || "").length; return r.toFixed(Math.max(2, dec)).replace(".", ","); };
const dateCourte = (j) => (j ? `${j.slice(8, 10)}/${j.slice(5, 7)}` : "?");
/** « a, b et c » */
export const liste = (a) => (a.length <= 1 ? a.join("") : a.slice(0, -1).join(", ") + " et " + a[a.length - 1]);

/**
 * Une ligne de fiche, en mots simples.
 * @param {{type:string, libelle?:string, base:number|null, taux:number|null, montant:number}} l
 * @returns {{texte:string, court:string, montantC:number, soumis:boolean}}
 */
export function phraseLigne(l) {
  l = { ...l, libelle: String(l.libelle || "").replace(/\bIndem\.?\s*/i, "Indemnité ").replace(/\bHrs?\b\.?/i, "Heures").replace(/\s+/g, " ").trim() };
  const mt = c(l.montant), h = l.base != null ? nb(l.base) : null, tx = l.taux != null ? taux2(l.taux) : null;
  const avec = (nom, unite = "h") => (h && tx ? `${h}\u00a0${unite} ${nom} à ${tx} €${unite === "h" ? "/h" : ""}` : `${nom}`);
  switch (l.type) {
    case "normal": return { texte: `${avec("normales")}`, court: h && tx ? `${h}\u00a0h normales à ${tx}\u00a0€` : "heures normales", montantC: mt, soumis: true };
    case "hs25": return { texte: `${h ?? "?"} h supplémentaires à +25 %${tx ? ` (${tx} €/h)` : ""}`, court: `${h ?? "?"} h supplémentaires à +25 % (${tx ?? "?"} €)`, montantC: mt, soumis: true };
    case "hs50": return { texte: `${h ?? "?"} h supplémentaires à +50 %${tx ? ` (${tx} €/h)` : ""}`, court: `${h ?? "?"} h supplémentaires à +50 % (${tx ?? "?"} €)`, montantC: mt, soumis: true };
    case "hc10": return { texte: `${h ?? "?"} h complémentaires à +10 %${tx ? ` (${tx} €/h)` : ""}`, court: `${h ?? "?"} h complémentaires à +10 % (${tx ?? "?"} €)`, montantC: mt, soumis: true };
    case "hc25": return { texte: `${h ?? "?"} h complémentaires à +25 %${tx ? ` (${tx} €/h)` : ""}`, court: `${h ?? "?"} h complémentaires à +25 % (${tx ?? "?"} €)`, montantC: mt, soumis: true };
    case "nuit": return { texte: `${avec("de nuit")}`, court: `${h ?? "?"} h de nuit`, montantC: mt, soumis: true };
    case "dimanche": return { texte: `${avec("travaillées le dimanche")}`, court: `${h ?? "?"} h le dimanche`, montantC: mt, soumis: true };
    case "ferie": return { texte: `${avec("de jour férié")}`, court: `${h ?? "?"} h de jour férié`, montantC: mt, soumis: true };
    case "conge": return { texte: `${avec("de congés payés pris")}`, court: `${h ?? "?"} h de congés pris`, montantC: mt, soumis: true };
    case "formation": return { texte: `${avec("de formation")}`, court: `${h ?? "?"} h de formation`, montantC: mt, soumis: true };
    case "autre_heures": return { texte: `${l.libelle || "autres heures"}${h && tx ? ` : ${h} h à ${tx} €/h` : ""}`, court: l.libelle || "autres heures", montantC: mt, soumis: true };
    case "prime": {
      const panier = /panier|repas/i.test(l.libelle || "");
      return { texte: `${panier ? `${h ?? "?"} panier${l.base > 1 ? "s" : ""} repas` : l.libelle || "prime"}${h && tx ? ` à ${tx} €` : ""} (soumis aux cotisations)`, court: panier ? `${h ?? "?"} panier${l.base > 1 ? "s" : ""} à ${tx ?? "?"} €` : l.libelle || "prime", montantC: mt, soumis: true };
    }
    case "absence": return { texte: `${l.libelle || "absence"} : retenue de ${eur(Math.abs(mt))}`, court: "une absence retenue", montantC: mt, soumis: true };
    case "indemnite_ns": return { texte: `${l.libelle || "indemnité"}${h && tx ? ` : ${h} × ${tx} €` : ""} (frais, non soumis aux cotisations)`, court: l.libelle || "indemnité", montantC: mt, soumis: false };
    case "cet": return { texte: mt < 0 ? `${l.libelle || "CET"} : ${eur(Math.abs(mt))} d'heures mises de côté (compte épargne-temps), donc retirées de ce mois` : `${l.libelle || "CET"} : ${eur(mt)} repris du compte épargne-temps`, court: mt < 0 ? "CET mis de côté" : "CET repris", montantC: mt, soumis: false };
    case "ifm": return { texte: `Prime de fin de mission${l.base != null ? ` : 10 % de ${eur(c(l.base))}` : ""}`, court: "prime de fin de mission", montantC: mt, soumis: false };
    case "iccp": return { texte: `Congés payés (indemnité)${l.base != null ? ` : 10 % de ${eur(c(l.base))}` : ""}`, court: "congés payés", montantC: mt, soumis: false };
    default: return { texte: `${l.libelle || "autre ligne"}${h && tx ? ` : ${h} × ${tx} €` : ""}`, court: l.libelle || "autre ligne", montantC: mt, soumis: false };
  }
}

/**
 * Explication d'un mois.
 * @param {string} periode « AAAA-MM »
 * @param {Array<{id:string, fiche:Record<string,any>, employeur?:string|null}>} items fiches du mois
 * @param {any[]} missions résultat de analyserMissions (toutes les missions)
 * @param {any[]} anomalies anomalies de la synthèse
 */
export function expliquerMois(periode, items, missions, anomalies = []) {
  const slips = items.filter((it) => it.fiche?.detail?.blocs?.length && `${it.fiche.annee}-${String(it.fiche.mois).padStart(2, "0")}` === periode);
  if (!slips.length) return null;
  const ids = new Set(slips.map((s) => s.id));
  /** @type {Array<any>} */ const parts = [];
  for (const it of slips) {
    for (const b of it.fiche.detail.blocs) {
      const mission = missions.find((x) => x.numero === (b.numero || null) && x.blocs.some((bb) => bb.ficheId === it.id)) || null;
      const lignes = b.lignes.map(phraseLigne);
      const brutMission = b.lignes.filter((l) => TYPES[l.type]?.rem).reduce((s, l) => s + c(l.montant), 0);
      parts.push({ mission, numero: b.numero, client: b.client, du: b.du, au: b.au, employeur: it.employeur, lignes, lignesBrutes: b.lignes, brutMissionC: brutMission });
    }
  }
  const nbMissions = parts.length;
  const brutC = slips.reduce((s, it) => s + c(it.fiche.brut), 0);
  const netAvantC = slips.reduce((s, it) => s + c(it.fiche.net_avant_impot), 0);
  const netPayeC = slips.reduce((s, it) => s + c(it.fiche.net_paye), 0);
  const mutuelleC = slips.reduce((s, it) => s + c(it.fiche.mutuelle), 0);
  const cotisC = brutC && netAvantC ? brutC - netAvantC : 0;
  const impotC = netAvantC && netPayeC ? netAvantC - netPayeC : 0;

  // 1) la phrase de synthèse, en premier
  const phraseMission = (p) => {
    const cote = p.lignes.filter((l) => l.montantC !== 0 && !["prime de fin de mission", "congés payés"].includes(l.court) && l.soumis).map((l) => l.court);
    const ns = p.lignes.filter((l) => !l.soumis && !["prime de fin de mission", "congés payés"].includes(l.court)).map((l) => `${l.court} ${eur(l.montantC)}`);
    const ifm = p.lignesBrutes.filter((l) => l.type === "ifm").reduce((s, l) => s + c(l.montant), 0);
    const iccp = p.lignesBrutes.filter((l) => l.type === "iccp").reduce((s, l) => s + c(l.montant), 0);
    const chez = p.client ? `chez ${p.client}` : p.employeur ? `via ${p.employeur}` : "";
    const nom = [p.numero ? `mission ${p.numero}` : "", chez].filter(Boolean).join(" ") || "mission";
    const dates = p.du ? ` (du ${dateCourte(p.du)}${p.au ? ` au ${dateCourte(p.au)}` : ""})` : "";
    return `${nom}${dates} : ${liste(cote.length ? cote : ["pas de ligne de salaire lue"])}, soit ${eur(p.brutMissionC)} de salaire` + (ns.length ? `, plus ${liste(ns)}` : "") + (ifm ? `. Prime de fin de mission : ${eur(ifm)}` : "") + (iccp ? `. Congés payés : ${eur(iccp)}` : "");
  };
  const debut = nbMissions > 1 ? `Ce mois-ci, vous avez fait ${nbMissions} missions : ` : "Ce mois-ci, vous avez fait 1 mission : ";
  // 2) ce qui colle / ce qui manque (du calcul mission par mission et de la synthèse)
  const colle = [], manque = [];
  const msDuMois = [...new Set(parts.map((p) => p.mission).filter(Boolean))];
  const lignesOk = msDuMois.filter((m) => !m.verifs.some((v) => v.cle === "ligne" || v.cle === "hs"));
  const aIfm = (m) => parts.some((p) => p.mission === m && p.lignesBrutes.some((l) => l.type === "ifm")), aIccp = (m) => parts.some((p) => p.mission === m && p.lignesBrutes.some((l) => l.type === "iccp"));
  const ifmOk = msDuMois.filter((m) => m.ifm.etat === "ok" && m.ifm.attenduC > 0 && aIfm(m)), iccpOk = msDuMois.filter((m) => m.iccp.etat === "ok" && m.iccp.attenduC > 0 && aIccp(m));
  const ailleurs = msDuMois.filter((m) => m.ifm.etat === "ok" && m.ifm.payeC > 0 && !aIfm(m));
  if (lignesOk.length) colle.push(`${lignesOk.length > 1 ? "pour chacune des " + lignesOk.length + " missions" : "pour la mission"}, chaque ligne de salaire = heures × taux écrit sur la ligne`);
  if (ifmOk.length) colle.push(`prime de fin de mission juste (${liste(ifmOk.map((m) => eur(m.ifm.payeC)))})`);
  if (iccpOk.length) colle.push(`congés payés justes (${liste(iccpOk.map((m) => eur(m.iccp.payeC)))})`);
  for (const m of ailleurs) colle.push(`${nomMission(m)} : la prime de fin de mission est payée sur une autre fiche de la mission, le calcul est fait sur la mission entière et il est juste`);
  for (const m of msDuMois) {
    if (m.cdii) colle.push(`${nomMission(m)} : CDI intérimaire, pas de prime de fin de mission`);
    for (const v of m.verifs) if (v.etat !== "ok" && (!v.mois || v.mois === periode || m.periodes.length === 1)) manque.push(`${nomMission(m)} : ${v.titre}`);
  }
  for (const a of anomalies) if (a.mois === periode && !a.mission && a.niveau !== "info" && ids.has(a.ficheId) && a.code !== "a_relire") manque.push(a.titre);
  const phrasesMissions = parts.map((p) => phraseMission(p));
  const phrases = [debut + phrasesMissions.join(" ; ") + "."];
  phrases.push(`Total brut : ${eur(brutC)}${cotisC ? `. Retenues (cotisations, mutuelle…) : ${eur(cotisC)}` : ""}${netPayeC ? `. Net payé : ${eur(netPayeC)}` : ""}.`);
  phrases.push(colle.length ? `Ce qui colle : ${liste(colle)}.` : "Ce qui colle : rien de vérifiable.");
  phrases.push(manque.length ? `Ce qui manque ou à vérifier : ${liste(manque)}.` : "Ce qui manque : rien.");

  // 3) le détail, mission par mission, ligne par ligne
  const detail = parts.map((p) => ({
    titre: [p.numero ? `Mission ${p.numero}` : "Mission", p.client ? `chez ${p.client}` : p.employeur || ""].filter(Boolean).join(" ") + (p.du ? ` · du ${dateCourte(p.du)}${p.au ? ` au ${dateCourte(p.au)}` : ""}` : ""),
    lignes: p.lignes.map((l) => ({ texte: l.texte, montantC: l.montantC })),
    resume: p.mission?.resume || null,
  }));
  const totaux = [{ texte: "Total brut", montantC: brutC }];
  if (cotisC) totaux.push({ texte: `Retenues : cotisations${mutuelleC ? `, dont mutuelle ${eur(mutuelleC)}` : ""} (brut − net avant impôt)`, montantC: -cotisC });
  if (netAvantC) totaux.push({ texte: "Net avant impôt", montantC: netAvantC });
  if (impotC) totaux.push({ texte: "Impôt à la source (net avant impôt − net payé)", montantC: -impotC });
  if (netPayeC) totaux.push({ texte: "Net payé", montantC: netPayeC });
  return { periode, titre: moisLong(periode), nbMissions, phrases, intro: debut.replace(/ : $/, " :"), phrasesMissions, resume: phrases.join(" "), detail, totaux, colle, manque, brutC, netPayeC };
}
