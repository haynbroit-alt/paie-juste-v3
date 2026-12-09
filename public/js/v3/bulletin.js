// @ts-check
/**
 * Paie Juste v3 — lecture LOCALE du texte d'une fiche de paie (PDF avec texte), sans IA et sans réseau.
 * Sortie au même format que le service de lecture photo (worker/lecture.js), pour que les contrôles soient identiques.
 * Reprend les règles de la v1 (bulletin-parse.js) : lignes reconstruites par position, mots-clés, premier montant après le total.
 */

/** Montants au format français : 1 823,07 · 1.823,07 · 1823,07 · 12,0200 · -32,50 */
const NOMBRE = /-?\d{1,3}(?:[ \u00a0.]\d{3})+,\d{2,4}|-?\d+,\d{2,4}|-?\d+\.\d{2}(?!\d)/g;
/** @param {string} s */
const num = (s) => { const t = s.replace(/[ \u00a0]/g, ""); return t.includes(",") ? Number(t.replace(/\./g, "").replace(",", ".")) : Number(t); };
/** @param {string} l */
const nombres = (l) => (l.replace(/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{4}\b/g, " ").match(NOMBRE) || []).map(num).filter((n) => Number.isFinite(n)); // une date n'est jamais un montant
/** @param {string} s */
export const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’`]/g, "'");
const MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];

/** Tout ce qui suit « Pour info -> » sur une ligne est une colonne d'information (cumul, base de calcul) : jamais un montant de la ligne. */
const POUR_INFO = /\s*pour info\s*-*>.*$/i;
/** « 490 Mise en CET 390 281,77 28,18 » : le code de la rubrique d'origine (390 ou 399) est collé à la base ; on les sépare. */
const CET_REF = /^490\s+Mise en CET\s+(390|399)\s+([\d\s,]+)/i;
/** Un nombre seul dans une case (« 1 119,99 », « -64,46 », « 10,0000 ») */
const CASE_NOMBRE = /^-?\d{1,3}(?:[ \u00a0.]\d{3})*,\d{2,4}$|^-?\d+,\d{2,4}$/;

/**
 * Prépare les lignes (et leurs cases, si le PDF les donne) : espaces, « Pour info -> » retiré, code CET séparé.
 * @param {string} texte @param {Array<Array<{s:string,x:number,x2:number}>>|null|undefined} cellules
 * @returns {Array<{l:string, c:Array<{s:string,x:number,x2:number}>|null, cetRef:string|null}>}
 */
export function preparerLignes(texte, cellules) {
  const brutes = String(texte || "").replace(/\r/g, "").split("\n");
  /** @type {Array<{l:string, c:any, cetRef:string|null}>} */ const out = [];
  brutes.forEach((l0, i) => {
    let l = l0.replace(/[ \t]+/g, " ").trim();
    if (!l) return;
    let cases = cellules && cellules[i] ? cellules[i] : null;
    if (POUR_INFO.test(l)) {
      l = l.replace(POUR_INFO, "").trim();
      if (cases) { const k = cases.findIndex((x) => /pour info/i.test(x.s)); if (k >= 0) cases = cases.slice(0, k); }
    }
    let cetRef = null;
    const m = CET_REF.exec(l);
    if (m) { cetRef = m[1]; l = l.replace(/^490\s+Mise en CET\s+(390|399)\s+/i, "490 Mise en CET (rubrique " + m[1] + ") "); }
    out.push({ l, c: cases, cetRef });
  });
  return out;
}

/** Valeur d'une case de nombre. @param {string} s */
const valeurCase = (s) => (CASE_NOMBRE.test(s.trim()) ? num(s.trim()) : null);

/**
 * Colonnes d'un tableau d'après sa ligne d'en-tête : bord droit de chaque titre (les montants sont alignés à droite).
 * @param {Array<{s:string,x:number,x2:number}>} cases @param {Record<string, RegExp>} titres
 * @returns {Record<string, number>|null}
 */
export function colonnes(cases, titres) {
  if (!cases) return null;
  /** @type {Record<string, number>} */ const cols = {};
  for (const [nom, re] of Object.entries(titres)) { const k = cases.find((x) => re.test(norm(x.s))); if (k) cols[nom] = k.x2; }
  return Object.keys(cols).length >= 2 ? cols : null;
}

/**
 * Les nombres d'une ligne rangés par colonne (chaque nombre va à la colonne dont le bord droit est le plus proche du sien).
 * @param {Array<{s:string,x:number,x2:number}>|null} cases @param {Record<string, number>|null} cols
 * @returns {Record<string, number>|null}
 */
export function parColonne(cases, cols) {
  if (!cases || !cols) return null;
  /** @type {Record<string, number>} */ const out = {};
  for (const k of cases) {
    const v = valeurCase(k.s); if (v === null) continue;
    let best = null, d = Infinity;
    for (const [nom, x2] of Object.entries(cols)) { const e = Math.abs(k.x2 - x2); if (e < d) { d = e; best = nom; } }
    if (best && d <= 40) out[best] = v;
  }
  return out;
}

/**
 * Mois de la fiche : date de FIN de la période principale. Les dates d'un bloc « Rappel période antérieure » sont ignorées
 * (le bloc s'arrête à « Eléments de la période »). À défaut : le mois qui précède « Règlement le JJ/MM/AAAA ».
 * @param {string[]} lignesNorm lignes normalisées
 * @returns {{mois:number, annee:number, debut:string, fin:string, source:string}|null}
 */
export function periodePrincipale(lignesNorm) {
  let rappel = false;
  /** @type {Array<{du:string, au:string}>} */ const principales = [];
  let reglement = null;
  for (const t of lignesNorm) {
    if (/rappel periode anterieure/.test(t)) { rappel = true; continue; }
    if (/elements de la periode/.test(t)) { rappel = false; continue; }
    const r = /reglement le (\d{2})[/.-](\d{2})[/.-](\d{4})/.exec(t); if (r && !reglement) reglement = r;
    const m = /periode\s*(?:de pai[ey]e?\s*)?du\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s*au\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(t);
    if (m && !rappel) principales.push({ du: `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`, au: `${m[6]}-${m[5].padStart(2, "0")}-${m[4].padStart(2, "0")}` });
  }
  if (principales.length) {
    const fin = principales.map((x) => x.au).sort().pop() || "";
    const debut = principales.map((x) => x.du).filter((x) => x.slice(0, 7) === fin.slice(0, 7)).sort()[0] || principales.map((x) => x.du).sort()[0];
    return { mois: Number(fin.slice(5, 7)), annee: Number(fin.slice(0, 4)), debut, fin, source: "periode" };
  }
  if (reglement) {
    let mo = Number(reglement[2]) - 1, an = Number(reglement[3]); if (mo < 1) { mo = 12; an--; }
    return { mois: mo, annee: an, debut: `${an}-${String(mo).padStart(2, "0")}-01`, fin: "", source: "reglement" };
  }
  return null;
}

/** Une page ressemble-t-elle à une fiche de paie ? (règles simples de la v1) @param {string} t texte normalisé */
export function estFiche(t) {
  let s = 0;
  if (/bulletin de (paie|paye|salaire)/.test(t)) s += 3;
  if (/net\s*a\s*payer|net paye|net verse/.test(t)) s += 3;
  if (/(salaire|total) brut|brut total/.test(t)) s += 2;
  if (/cotisations?/.test(t)) s += 1;
  if (/\bcsg\b/.test(t)) s += 1;
  return s >= 4;
}

/**
 * @param {string} texte texte d'UNE page (lignes séparées par \n)
 * @returns {{fiche: Record<string, any>, ref: string|null, employeur: string|null, texteUtile: number}}
 */
export function lireTexteFiche(texte, cellules = null) {
  const prep = preparerLignes(texte, cellules);
  const lignes = prep.map((x) => x.l);
  const tout = norm(lignes.join("\n"));
  /** @type {Record<string, any>} */
  const f = { est_fiche_de_paie: estFiche(tout), lisible: true, mois: null, annee: null, type_contrat: null, cadre: null, alsace_moselle: null,
    heures_base: null, taux_horaire: null, salaire_base: null, hs25_heures: null, hs25_montant: null, hs50_heures: null, hs50_montant: null,
    hc10_heures: null, hc10_montant: null, hc25_heures: null, hc25_montant: null, primes: null, autres_lignes: null, absences: null, indemnite_fin: null,
    indemnite_conges: null, brut: null, mutuelle: null, net_avant_impot: null, taux_pas: null, net_paye: null };
  const add = (k, v) => { f[k] = Math.round(((f[k] || 0) + v) * 100) / 100; };
  // période : « Période du 01/03/2026 au … », « Période : mars 2026 », « Mois de mars 2026 »
  const pp = periodePrincipale(lignes.map(norm));
  let m = pp ? null : /periode\s*(?:de pai[ey]e?\s*)?(?:du|:)?\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(tout) || /(?:^|\n)\s*du\s+(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s+au\s+\d{1,2}[/.-]\d{1,2}[/.-]\d{4}/.exec(tout);
  let debut = null;
  if (pp) { f.mois = pp.mois; f.annee = pp.annee; debut = pp.debut; }
  else if (m) { f.mois = Number(m[2]); f.annee = Number(m[3]); debut = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; }
  else if ((m = new RegExp(`(?:periode|mois)[^\\n]{0,20}?(${MOIS.join("|")})\\s+(\\d{4})`).exec(tout))) { f.mois = MOIS.indexOf(m[1]) + 1; f.annee = Number(m[2]); }
  if (/mission d'interim|travail temporaire|fin de mission|\binterim(aires?)?\b|\bett\b|indemn\.? fin mission/.test(tout)) f.type_contrat = "interim";
  else if (/contrat\s*:\s*cdd|duree determinee|precarite|fin de contrat/.test(tout)) f.type_contrat = "cdd";
  else if (/contrat\s*:\s*cdi|duree indeterminee/.test(tout)) f.type_contrat = "cdi";
  if (/statut\s*:\s*cadre\b|\bapec\b/.test(tout)) f.cadre = true; else if (/non cadre/.test(tout)) f.cadre = false;
  f.alsace_moselle = /alsace|moselle/.test(tout);
  const refM = /bulletin\s*n[°o]\s*:?\s*([a-z0-9-]{2,20})/i.exec(lignes.join("\n"));
  const ref = refM ? refM[1].toUpperCase() : null;
  // « BULLETIN DE PAIE numéro 9000002 - 000002 » : sert à ne jamais coller deux bulletins différents d'un même PDF
  const numeroBulletin = /bulletin de pai[ey]e?\s+(?:numero|n°|no)\s*:?\s*(\d{4,10}\s*-\s*\d{3,10})/.exec(tout)?.[1]?.replace(/\s+/g, "") || null;
  const salarie = /(?:^|\n)salarie\s+(\d{4,12})\b/.exec(tout)?.[1] || null;
  const siret = /siret\s*:?\s*(\d{14})/.exec(tout)?.[1] || null;
  const nomEmployeur = (lignes[0] || "").replace(/\s{2,}.*$/, "").replace(/bulletin de pa(?:ie|ye)\b.*/i, "").trim().slice(0, 60);
  const employeur = nomEmployeur || (siret ? `SIRET ${siret.slice(0, 9)}` : null);
  let iBrut = -1, contrats = 0;
  const taux = new Set(); // taux horaires distincts (une fiche d'intérim peut cumuler plusieurs contrats)
  const heuresPayees = (h, tx, mt) => { add("heures_base", h); add("salaire_base", mt); if (tx > 0) taux.add(tx); };
  lignes.forEach((l0, i) => {
    // colonne « calendrier » à droite des rubriques (« J 12 », « S 03 ») : jamais un montant
    const l = /\d,\d{2}\s+[LMJVSD] \d{1,2}(?:\s.*)?$|^\d{3,5}\s.*\s[LMJVSD] \d{1,2}(?:\s.*)?$/.test(l0) ? l0.replace(/\s+[LMJVSD] \d{1,2}(?:\s.*)?$/, "") : l0;
    const t = norm(l), n = nombres(l);
    if (/^contrat\b/.test(t)) { contrats++; return; }
    if (/^\d{3,5}\s.*\bformation\b/.test(t) && iBrut < 0) f.avec_formation = true; // heures de formation : l'indemnité de fin/de congés peut ne porter que sur ces heures
    if (!n.length) return;
    const last = n[n.length - 1];
    if (/cumul/.test(t)) return;
    if (/net\s*a\s*payer avant impot|net avant impot/.test(t)) { if (f.net_avant_impot === null) f.net_avant_impot = Math.abs(last); return; }
    if (/net paye|net verse|net a payer\b(?! avant)/.test(t)) { if (f.net_paye === null) f.net_paye = Math.abs(last); return; }
    if (/(salaire|total) brut|brut total|brut soumis|^brut\b/.test(t)) { if (f.brut === null) { f.brut = Math.abs(last); iBrut = i; } return; }
    if (/impot sur le revenu|prelevement a la source/.test(t)) { const p = /(\d+[.,]\d+)\s*%/.exec(l); if (p) f.taux_pas = num(p[1]) || null; return; }
    if (/mutuelle|complementaire sante|frais de sante|prevoyance/.test(t)) { add("mutuelle", Math.abs(last)); return; }
    if (iBrut >= 0) return; // après le brut : cotisations et totaux, rien d'autre à lire
    if (/hrs? travaill|heures? travaill/.test(t) && n.length < 3) return; // heures seules, sans montant
    if (/indemnite compensatrice de conges|\bi\.?c\.?c\.?p\b|\bi\.?c\.?p\b|conges payes (verses|fin)/.test(t) && !/^\d*\s*hrs? conges/.test(t)) { add("indemnite_conges", Math.abs(last)); return; }
    if (/fin de mission|indemn?\.? fin mission|precarite|fin de contrat|\bi\.?f\.?m\b/.test(t)) { add("indemnite_fin", Math.abs(last)); return; }
    if (/^490\s/.test(l)) { add("cet_mis", Math.abs(last)); return; }
    if (/^399\s+conges payes\b/.test(t)) { add("indemnite_conges", Math.abs(last)); return; } // PROMAN : indemnité de congés payés (10 %) // mise en CET : retenue placée sur le compte épargne-temps
    if (/^495\s/.test(l)) { add("autres_lignes", Math.abs(last)); return; } // paiement / déblocage du CET
    if (/absence|retenue/.test(t)) { add("absences", Math.abs(last)); return; }
    const triple = n.length >= 3 ? { h: n[n.length - 3], tx: n[n.length - 2], mt: last } : null;
    // heures de nuit, de dimanche ou de jour férié (ou leur majoration) : comptées dans le brut, ni heures normales ni heures sup
    if (/\b(nuit|dimanche|ferie)\b/.test(t) && !/\bsup/.test(t) && !/°/.test(l)) { add("autres_lignes", last); return; }
    if (/(heures?|hrs?)\.? compl/.test(t)) {
      const k = /25\s?%/.test(t) ? "hc25" : "hc10";
      if (triple) { add(k + "_heures", triple.h); add(k + "_montant", triple.mt); } else add(k + "_montant", last);
      return;
    }
    // « 006 MAJORATION HS » : seulement les +25 % (les heures sont déjà payées au taux normal ailleurs) → comptée dans le brut, pas comme heures sup
    if (/^006\s|^majoration hs|^\d{3,5}\s+majoration\s+h/.test(t)) { add("autres_lignes", last); return; }
    if (/(heures?|hrs?)\.? sup|\bh\.?\s?sup|majoration/.test(t)) {
      const k = /50\s?%/.test(t) ? "hs50" : "hs25";
      if (triple) { add(k + "_heures", triple.h); add(k + "_montant", triple.mt); } else add(k + "_montant", last);
      return;
    }
    if (/salaire de base|salaire mensuel|(heures?|hrs?)\.? normales/.test(t)) {
      if (triple) heuresPayees(triple.h, triple.tx, triple.mt); else f.salaire_base = last;
      return;
    }
    // heures payées au taux normal sous un autre libellé : congés payés, fériés, formation, visite médicale, RTT (repérées par « ° »)
    if (triple && /\b(hrs?|heures?)\b/.test(t) && /°/.test(l) && !/\bcet\b/.test(t)) { heuresPayees(triple.h, triple.tx, triple.mt); return; }
    if (/paniers?\b.*soumis|prime|gratification|bonus|13e mois/.test(t)) { add("primes", Math.abs(last)); return; }
    // autre rubrique chiffrée « base × taux = montant » (trajet, CET pris…) : comptée dans le brut, jamais comme heures ni comme taux horaire
    if (triple && /^\d{3,5}\s/.test(l) && Math.abs(Math.abs(triple.h * triple.tx) - Math.abs(triple.mt)) <= Math.max(0.05, Math.abs(triple.mt) * 0.01)) { add("autres_lignes", triple.mt); return; }
  });
  // plusieurs taux (plusieurs contrats) : taux moyen pondéré pour le calcul, plus bas taux gardé pour le contrôle du SMIC
  if (f.heures_base && f.salaire_base != null && taux.size) {
    f.taux_horaire = taux.size === 1 ? [...taux][0] : Math.round((f.salaire_base / f.heures_base) * 10000) / 10000;
    f.taux_min = Math.min(...taux);
  }
  f.nb_contrats = contrats || null;
  const detail = lireDetail(lignes, tout, prep);
  if (detail.blocs.length || (detail.retenues && detail.retenues.length)) f.detail = detail;
  // tableau des cotisations lu colonne par colonne : seule la part salarié compte (jamais la base ni la part employeur)
  if (detail.cotisTable) {
    f.cotisations_salarie = detail.totalCotisSalarie ?? detail.sommeCotisSalarie;
    f.mutuelle = detail.mutuelleSalarie || null;
  }
  if (detail.netAPayer != null) f.net_paye = detail.netAPayer;
  if (detail.acompte) f.acompte = detail.acompte;
  if (detail.nonSoumisRecap != null) f.non_soumis = detail.nonSoumisRecap;
  return { fiche: f, ref, numeroBulletin, salarie, employeur, debut, texteUtile: tout.replace(/\s/g, "").length };
}

/** Les lignes d'une fiche en train de se lire : type, libellé, quantité (heures…), taux, montant. */
const SEUIL_CAL = /\d,\d{2}\s+[LMJVSD] \d{1,2}(?:\s.*)?$|^\d{3,5}\s.*\s[LMJVSD] \d{1,2}(?:\s.*)?$/;
const cts2 = (x) => Math.round(x * 100 + (x >= 0 ? 1e-7 : -1e-7));
const enDate = (j) => { const m = /(\d{2})[/.-](\d{2})[/.-](\d{4})/.exec(j || ""); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };

/**
 * Classe une rubrique de paie (libellé normalisé) en type de ligne.
 * @param {string} t libellé normalisé sans code ni nombres
 * @returns {string|null}
 */
export function typeDeLigne(t) {
  if (/fin de mission|indemn?\.? fin mission|precarite|fin de contrat|\bi\.?f\.?m\b/.test(t)) return "ifm";
  if (/indemnite compensatrice de conges|\bi\.?c\.?c\.?p\b|\bi\.?c\.?p\b|conges payes (verses|fin)/.test(t) && !/^hrs? conges/.test(t)) return "iccp";
  if (/\bcet\b|compte epargne/.test(t)) return "cet";
  if (/absence|retenue|maladie\b.*hrs|hrs? abs/.test(t)) return "absence";
  if (/(heures?|hrs?)\.? compl/.test(t)) return /25\s?%/.test(t) ? "hc25" : "hc10";
  if (/\bnuit\b/.test(t)) return "nuit";
  if (/\bdimanche\b|\bdim\b/.test(t)) return "dimanche";
  if (/\bferie|jours? feries?|1er mai/.test(t)) return "ferie";
  if (/(heures?|hrs?)\.? sup|\bh\.?\s?sup|majoration/.test(t)) return /(?:^|[^0-9])1?50\s?%/.test(t) ? "hs50" : "hs25";
  if (/formation/.test(t)) return "formation";
  if (/conges?\b|\bcp\b|\brtt\b/.test(t) && /\b(hrs?|heures?|jours?)\b/.test(t)) return "conge";
  if (/salaire de base|salaire mensuel|(heures?|hrs?)\.? normales|hrs? trav/.test(t)) return "normal";
  if (/indem|panier|trajet|transport|repas|deplacement|outillage|usure|salissure/.test(t)) return /non soumis/.test(t) ? "indemnite_ns" : /soumis/.test(t) ? "prime" : "indemnite_ns";
  if (/prime|gratification|bonus|13e mois/.test(t)) return "prime";
  if (/visite med|hrs? delegation|delegation/.test(t)) return "autre_heures";
  return null;
}


/**
 * Classe une ligne de retenue (après le brut) : retraite, santé, chômage, CSG/CRDS, mutuelle, impôt, réduction, autre.
 * @param {string} t libellé normalisé
 * @returns {string|null} null = ce n'est pas une retenue (totaux, net, cumuls)
 */
export function categorieRetenue(t) {
  const s = norm(t);
  if (/total (des )?cotisations|salaire brut|total brut|brut total|brut soumis|^brut\b|net a payer|net paye|net verse|cumul|^paye par virement/.test(s)) return null;
  if ((/impot sur le revenu|prelevement a la source/.test(s)) && !/\bcsg\b/.test(s)) return "impot";
  if (/\bcsg\b|\bcrds\b/.test(s)) return "csg_crds";
  if (/reduction (des )?cotisations|exoneration/.test(s)) return "reduction";
  if (/mutuelle|complementaire sante|frais de sante|prevoyance/.test(s)) return "mutuelle";
  if (/chomage|\bags\b/.test(s)) return "chomage";
  if (/\bmaladie\b|alsace|moselle/.test(s)) return "sante";
  if (/securite sociale|vieillesse|retraite|arrco|agirc|complementaire tranche|\bceg\b|\bapec\b|\bcet\b/.test(s)) return "retraite";
  if (/cotisation|contribution/.test(s)) return "autre";
  return "inconnue";
}

/**
 * Détail des rubriques, regroupées par contrat (mission) : c'est la matière du calcul mission par mission. Aucune IA.
 * Zones (bulletins PROMAN et semblables) : au-dessus de « Total Brut » = éléments soumis, compris dans le brut ;
 * entre « Total Brut » et « Cotisations et contributions sociales » = éléments NON soumis (déplacement, repas, transport) et acompte ;
 * puis le tableau des cotisations, lu colonne par colonne (seule la « Part salarié » est une retenue du salarié).
 * @param {string[]} lignes @param {string} tout texte normalisé de la page
 * @param {Array<{l:string, c:any, cetRef:string|null}>} [prep] lignes avec leurs cases (positions) quand le PDF les donne
 */
export function lireDetail(lignes, tout, prep) {
  /** @type {Array<{numero:string|null, client:string|null, du:string|null, au:string|null, lignes:any[]}>} */
  const blocs = [];
  /** @type {Array<{libelle:string, code:string|null, base:number|null, taux:number|null, montant:number, categorie:string}>} */
  const retenues = [];
  /** @type {any} */ let cur = null;
  const bloc = (numero) => { let b = numero ? blocs.find((x) => x.numero === numero) : null; if (!b) { b = { numero: numero || null, client: null, du: null, au: null, lignes: [] }; blocs.push(b); } return b; };
  const P = prep || lignes.map((l) => ({ l, c: null, cetRef: null }));
  const touteLesNorm = P.map((x) => norm(x.l));
  // frontière stricte : une vraie ligne « Total Brut » et un tableau « Cotisations et contributions sociales »
  const strict = touteLesNorm.some((t) => /^total brut\b/.test(t)) && touteLesNorm.some((t) => /^cotisations et contributions sociales/.test(t));
  let zone = "gains"; // gains → nonsoumis → cotisations → apres
  let colsGains = null, colsCotis = null, colsRecap = null, colsImpot = null, section = null, enteteNet = null;
  let acompte = 0, totalCotisSalarie = null, sommeCotisC = 0, mutuelleC = 0, nonSoumisRecap = null, netAPayer = null, cotisTable = false, hsExonere = null;
  for (let i = 0; i < P.length; i++) {
    const l0 = P[i].l, cases = P[i].c;
    const l = SEUIL_CAL.test(l0) ? l0.replace(/\s+[LMJVSD] \d{1,2}(?:\s.*)?$/, "") : l0;
    const t = norm(l);
    // en-têtes de tableaux (positions des colonnes)
    if (/^elements du revenu\b/.test(t)) { colsGains = colonnes(cases, { base: /^base$/, taux: /^taux$/, gains: /^gains$/, retenues: /^retenues$/ }) || colsGains; continue; }
    if (/^cotisations et contributions sociales/.test(t)) { zone = "cotisations"; cotisTable = true; colsCotis = colonnes(cases, { base: /^base$/, taux: /^taux salarial$/, salarie: /^part salarie$/, employeur: /^part employeur$/ }) || colsCotis; continue; }
    if (/^brut\b.*\bnon soumis\b/.test(t)) { colsRecap = colonnes(cases, { brut: /^brut$/, cotis: /^cotisations$/, vhs: /^val\. hrs\. sup\.$/, imposable: /^imposable$/, ns: /^non soumis$/, deduire: /^a deduire$/, gains: /^gains$/, retenues: /^retenues$/, employeur: /^total employeur$/ }); continue; }
    if (/^impot sur le revenu\b.*\b(periode|montant)\b/.test(t) && !/preleve/.test(t)) { colsImpot = colonnes(cases, { taux: /^taux( personnalise)?$/, periode: /^(periode|montant)$/, cumul: /^cumul$/ }); continue; }
    if (zone === "cotisations" && /^sante$/.test(t)) { section = "sante"; continue; }
    if (zone === "cotisations" && /^retraite$/.test(t)) { section = "retraite"; continue; }
    if (t.replace(/\s/g, "") === "netapayer") { enteteNet = cases && cases[0] ? cases[0] : { x: 0, x2: 0, s: "" }; continue; }
    const pc = /^periode du (\d{2}[/.-]\d{2}[/.-]\d{4}) au (\d{2}[/.-]\d{2}[/.-]\d{4})\s+contrat\s+([a-z0-9/-]+)/i.exec(t);
    if (pc) {
      cur = bloc(pc[3].toUpperCase());
      const du = enDate(pc[1]), au = enDate(pc[2]);
      if (du) cur.du = cur.du && cur.du < du ? cur.du : du; if (au) cur.au = cur.au && cur.au > au ? cur.au : au;
      continue;
    }
    const ent = /^contrat\s+(\d\S*)\s*(.*)$/i.exec(l);
    if (/^contrat\b/.test(t) && ent) {
      const dates = [...ent[2].matchAll(/\d{2}[/.-]\d{2}[/.-]\d{4}/g)].map((x) => x[0]);
      const client = ent[2].replace(/\b[A-Z]\s+\d{2}[/.-]\d{2}[/.-]\d{4}.*$/, "").replace(/\d{2}[/.-]\d{2}[/.-]\d{4}.*$/, "").replace(/\s+[LMJVSD] \d{1,2}\s*$/, "").trim() || null;
      cur = bloc(ent[1]); cur.client = cur.client || client; if (dates[0]) cur.du = cur.du && cur.du < enDate(dates[0]) ? cur.du : enDate(dates[0]); if (dates[1]) cur.au = cur.au && cur.au > enDate(dates[1]) ? cur.au : enDate(dates[1]);
      continue;
    }
    const n = nombres(l);
    // net à payer final (« N E T A P A Y E R » au-dessus de sa case) : le nombre placé sous ce titre
    if (enteteNet && netAPayer == null && n.length) {
      const sous = cases ? cases.filter((k) => valeurCase(k.s) !== null && k.x2 >= enteteNet.x && k.x <= enteteNet.x2) : [];
      if (sous.length) netAPayer = valeurCase(sous[sous.length - 1].s);
      else if (!cases && i + 1 < P.length && !nombres(P[i + 1].l).length) netAPayer = n[n.length - 1];
      else if (!cases && /^\d/.test(t) && P[i - 2] && P[i - 2].l.replace(/\s/g, "").toLowerCase() === "netapayer") netAPayer = n[n.length - 1];
      if (netAPayer != null) { enteteNet = null; continue; }
    }
    if (!n.length || /cumul/.test(t) && !/^per\b/.test(t)) continue;
    if (/^cum\b/.test(t)) continue;
    // ligne récapitulative du bas de page (« Pér ») : case « Non soumis »
    if (/^per\b/.test(t)) {
      const v = parColonne(cases, colsRecap);
      if (v && v.ns != null) nonSoumisRecap = v.ns; else if (!cases && n.length === 9) nonSoumisRecap = n[4];
      continue;
    }
    if (/(salaire|total) brut|brut total|brut soumis|^brut\b/.test(t) && !/^\d{3,5}\s/.test(l)) { if (zone === "gains") zone = strict ? "nonsoumis" : "apres"; continue; }
    const code = /^(\d{3,5})\s/.exec(l)?.[1] || null;
    const sansCode = l.replace(/^\d{3,5}\s+/, "");
    const coupe = /\s-?\d{1,3}(?:[  .]\d{3})*,\d{2,4}\b|\s\d{2}[/.-]\d{2}[/.-]\d{4}\b/.exec(sansCode);
    const libelle = (coupe ? sansCode.slice(0, coupe.index) : sansCode).replace(/[°~*]+/g, "").replace(/^\./, "").trim();
    const tl = norm(libelle);
    if (zone === "nonsoumis") {
      // entre « Total Brut » et les cotisations : acompte (déjà versé) ou élément non soumis aux cotisations
      if (/acompte/.test(tl)) { acompte += Math.abs(n[n.length - 1]); continue; }
      if (code) {
        const mt = n[n.length - 1];
        const o = { type: "indemnite_ns", libelle, code, base: n.length >= 3 ? n[n.length - 3] : null, taux: n.length >= 3 ? n[n.length - 2] : null, montant: mt };
        const num0 = /\s(\d{4,12})\s*$/.exec(l)?.[1];
        const bl = num0 && blocs.find((x) => x.numero === num0) ? blocs.find((x) => x.numero === num0) : (cur || bloc(null));
        bl.lignes.push(o);
      }
      continue;
    }
    if (zone === "cotisations") {
      if (/^total des cotisations/.test(t)) {
        const v = parColonne(cases, colsCotis);
        totalCotisSalarie = v ? (v.salarie ?? 0) : n[0];
        zone = "apres"; continue;
      }
      // part salarié : par la position de la case ; sans positions, « base taux part [employeur] » (le taux salarial a 3 décimales)
      let part = null;
      const v = parColonne(cases, colsCotis);
      if (v) part = v.salarie ?? null;
      else if (n.length >= 3 && /\d,\d{3}\b/.test(l)) part = n[2];
      if (part === null || part === 0) continue;
      let cat = categorieRetenue(tl || t);
      if (/allegement|exoneration|reduction/.test(tl)) cat = "reduction";
      else if (/\bcsg\b|\bcrds\b/.test(tl)) cat = "csg_crds";
      else if (section && (cat === "inconnue" || cat === "autre" || cat === "mutuelle" || cat === "retraite" && section === "sante")) cat = section;
      if (cat === "inconnue") cat = "autre";
      if (/complementaire sante|mutuelle/.test(tl)) mutuelleC += cts2(part);
      sommeCotisC += cts2(part);
      retenues.push({ libelle, code, base: v ? v.base ?? null : n[0] ?? null, taux: v ? v.taux ?? null : n.length >= 3 ? n[1] : null, montant: -part, categorie: cat });
      continue;
    }
    if (zone === "apres") {
      if (cotisTable) {
        // après le tableau des cotisations : seuls l'impôt prélevé et un acompte sont des retenues ; le reste est informatif
        if (/impot sur le revenu preleve|prelevement a la source/.test(t)) {
          const v = parColonne(cases, colsImpot);
          const mt = v && v.periode != null ? v.periode : n.length >= 3 ? n[n.length - 2] : n[n.length - 1];
          if (mt) retenues.push({ libelle, code, base: null, taux: v?.taux ?? null, montant: -Math.abs(mt), categorie: "impot" });
        } else if (/acompte/.test(t)) acompte += Math.abs(n[n.length - 1]);
        else if (/montant net des heures compl/.test(t)) hsExonere = n[0];
        continue;
      }
      // ancien format (sans tableau à colonnes) : indemnités non soumises rattachées au contrat, et retenues (cotisations, impôt)
      if (code && n.length >= 3 && /indem|panier|trajet|transport|repas|deplacement/.test(tl)) {
        const mt = n[n.length - 1], tx = n[n.length - 2], b = n[n.length - 3];
        const num0 = /\s(\d{4,12})\s*$/.exec(l)?.[1];
        const bl = num0 && blocs.find((x) => x.numero === num0) ? blocs.find((x) => x.numero === num0) : (cur || bloc(null));
        bl.lignes.push({ type: "indemnite_ns", libelle, code, base: b, taux: tx, montant: mt });
        continue;
      }
      if (/acompte/.test(t)) { acompte += Math.abs(n[n.length - 1]); continue; }
      const cat0 = categorieRetenue(tl || t);
      if (cat0 && cat0 !== "inconnue") {
        const last = n[n.length - 1];
        const o = { libelle, code, base: n.length >= 2 ? n[0] : null, taux: n.length >= 3 ? n[n.length - 2] : null, montant: cat0 === "reduction" ? Math.abs(last) : -Math.abs(last), categorie: cat0 };
        if (n.length >= 3) { o.base = n[n.length - 3]; o.taux = n[n.length - 2]; }
        retenues.push(o);
      } else if (cat0 === "inconnue" && n[n.length - 1] < 0) {
        retenues.push({ libelle, code, base: null, taux: null, montant: n[n.length - 1], categorie: "autre" });
      }
      continue;
    }
    // ---- zone des gains (au-dessus du brut)
    if (/^sante$|^retraite$/.test(t)) continue;
    if (/hrs? travaill|heures? travaill/.test(t) && n.length < 3) continue;
    if (/net\s*a\s*payer|net paye|net verse|impot sur le revenu|prelevement a la source|mutuelle|complementaire sante|prevoyance|cotisation/.test(t)) continue;
    // compte épargne-temps : 490 = mise en CET (retenue placée sur le compte), 495 = paiement / déblocage du CET
    if (code === "490" || code === "495") {
      const vv = parColonne(cases, colsGains);
      const enRetenue = vv ? vv.retenues != null : code === "490";
      const mt = vv ? (vv.retenues ?? vv.gains ?? n[n.length - 1]) : n[n.length - 1];
      (cur || (cur = bloc(null))).lignes.push({ type: "cet", libelle: code === "490" ? "Mise en CET (épargne)" : "Paiement / déblocage CET", code, cetRef: P[i].cetRef || null,
        base: n.length >= 2 ? n[0] : null, taux: null, montant: enRetenue ? -Math.abs(mt) : Math.abs(mt) });
      continue;
    }
    let type = typeDeLigne(tl);
    if (code === "390") type = "ifm";
    else if (code === "399" && /conges payes/.test(tl)) type = "iccp";
    // au-dessus de « Total Brut », tout est soumis et compris dans le brut (prime de trajet comprise) : jamais « non soumis »
    if (strict && type === "indemnite_ns") type = null;
    if (!type) {
      // rubrique chiffrée hors types connus (trajet, CET pris…) : gardée pour l'explication, jamais comptée dans la base des 10 %
      const tri = n.length >= 3 ? { b: n[n.length - 3], tx: n[n.length - 2], mt: n[n.length - 1] } : null;
      const coherent = tri && Math.abs(Math.abs(tri.b * tri.tx) - Math.abs(tri.mt)) <= Math.max(0.05, Math.abs(tri.mt) * 0.01);
      if (code && (cur || coherent || strict)) {
        /** @type {any} */ const o = { type: "autre", libelle, code, base: coherent ? tri.b : null, taux: coherent ? tri.tx : null, montant: n[n.length - 1] };
        if (/^prise de conges payes|^conges payes pris/.test(tl)) o.congesPris = true; // congés pris pendant la mission : déduits de l'indemnité de congés payés
        if (/intemperie/.test(tl)) o.intemperies = true; // indemnité intempéries : comptée dans la base des congés payés
        (cur || (cur = bloc(null))).lignes.push(o);
      }
      continue;
    }
    const b = cur || (cur = bloc(null));
    const montant = n[n.length - 1];
    const pct = /%/.test(l);
    /** @type {any} */ const o = { type, libelle, code, base: null, taux: null, montant };
    if (type === "ifm" || type === "iccp") {
      if (n.length >= 3) { o.base = n[n.length - 3]; o.taux = n[n.length - 2]; } else if (n.length === 2) { if (pct || n[0] <= 100 && !/\d,\d{3}/.test(l)) o.taux = n[0]; else o.base = n[0]; }
      if (o.taux != null && (pct || o.taux >= 1)) o.taux = o.taux / 100;
      o.montant = Math.abs(montant);
    } else if (n.length >= 3) { o.base = n[n.length - 3]; o.taux = n[n.length - 2]; }
    else if (n.length === 2) { o.base = n[0]; }
    // « 006 MAJORATION HS » : le taux écrit n'est QUE la majoration (+25 %) ; « 002 HEURES SUP » : le taux écrit est le taux complet (125 %)
    if ((type === "hs25" || type === "hs50") && (code === "006" || code === "007" || /^majoration\b/.test(tl))) o.majorationSeule = true;
    if (type === "absence") o.montant = -Math.abs(montant);
    b.lignes.push(o);
  }
  const garde = blocs.filter((b) => b.lignes.length);
  const flags = {
    cdii: /cdi\s*(?:de chantier\s*)?interimaire|\bcdii\b|\bcdi-i\b|duree indeterminee interimaire/.test(tout),
    saisonnier: /saisonn/.test(tout),
    vacances: /vacances scolaires|vacances universitaires|job d'ete|etudiant/.test(tout),
  };
  const fin = /(?:^|\n)\s*du\s+\d{1,2}[/.-]\d{1,2}[/.-]\d{4}\s+au\s+(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})/.exec(tout)?.[1] || /periode[^\n]*?au\s+(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})/.exec(tout)?.[1] || null;
  const pp = periodePrincipale(touteLesNorm);
  return { blocs: garde, retenues, ...flags, finPeriode: pp?.fin || enDate(fin),
    cotisTable, totalCotisSalarie, sommeCotisSalarie: cotisTable ? sommeCotisC / 100 : null,
    cotisOk: cotisTable && totalCotisSalarie != null ? Math.round(totalCotisSalarie * 100) === sommeCotisC : null,
    mutuelleSalarie: mutuelleC / 100, acompte: acompte ? Math.round(acompte * 100) / 100 : 0, nonSoumisRecap, netAPayer, hsExonere };
}
