// @ts-check
/**
 * Paie Juste v3 — pointage du jour (fonctions pures). Les heures restent sur l'appareil.
 * Semaine civile du lundi au dimanche (Code du travail L3121-35, sauf accord d'entreprise).
 * Heures sup : +25 % les 8 premières au-delà de 35 h, +50 % ensuite (L3121-36).
 * Heures complémentaires (temps partiel) : +10 % jusqu'au 1/10 de la durée du contrat, +25 % au-delà (L3123-29, sauf accord : L3123-21).
 * Travail de nuit : 21 h – 6 h (L3122-2). Dimanche : repos dominical (L3132-3) ; la majoration dépend de la convention : à vérifier.
 */

/** "HH:MM" → minutes @param {string} h */
export const hm = (h) => { const [a, b] = h.split(":").map(Number); return a * 60 + b; };
/** minutes → "7 h 30" @param {number} m */
export const fmtH = (m) => { const s = m < 0 ? "-" : ""; m = Math.abs(Math.round(m)); const h = Math.floor(m / 60), r = m % 60; return h === 0 && r ? `${s}${r} min` : `${s}${h} h${r ? " " + String(r).padStart(2, "0") : ""}`; };
/** « 07:30 » → « 7 h 30 » */
export const fmtHeure = (t) => { const [a, b] = String(t).split(":"); return `${Number(a)} h${b && b !== "00" ? " " + b : ""}`; };
/** @param {string} jour AAAA-MM-JJ */
const dateUTC = (jour) => new Date(jour + "T12:00:00Z");
/** @param {Date} d */
const iso = (d) => d.toISOString().slice(0, 10);
/** Lundi de la semaine du jour @param {string} jour */
export function lundi(jour) { const d = dateUTC(jour); const k = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - k); return iso(d); }
/** @param {string} jour */
export const estDimanche = (jour) => dateUTC(jour).getUTCDay() === 0;

/** Minutes de nuit (21 h – 6 h) entre debut et fin (minutes depuis 0 h du jour ; fin peut dépasser 24 h). */
export function minutesNuit(debut, fin) {
  let n = 0;
  for (let t = debut; t < fin; t++) { const h = ((t % 1440) + 1440) % 1440; if (h >= 21 * 60 || h < 6 * 60) n++; }
  return n;
}

/**
 * Une journée pointée.
 * @param {{jour:string, debut?:string|null, fin?:string|null, pauseMin?:number, minutes?:number}} e
 */
export function journee(e) {
  const pause = Math.max(0, e.pauseMin || 0);
  if (e.debut && e.fin) {
    const d = hm(e.debut); let f = hm(e.fin); if (f <= d) f += 1440; // nuit à cheval sur minuit
    const brut = f - d;
    return { jour: e.jour, debut: e.debut, fin: e.fin, pauseMin: pause, minutes: Math.max(0, brut - pause), nuitMin: Math.max(0, minutesNuit(d, f) - 0), dimanche: estDimanche(e.jour) };
  }
  return { jour: e.jour, debut: null, fin: null, pauseMin: 0, minutes: Math.max(0, Math.round(e.minutes || 0)), nuitMin: 0, dimanche: estDimanche(e.jour) };
}

/**
 * Journées effectives à partir du journal scellé : la dernière saisie d'un jour remplace les précédentes ;
 * une suppression (motif obligatoire) vide le jour. Rien n'est effacé du journal.
 * @param {Array<Record<string, any>>} journal
 */
export function journeesEffectives(journal) {
  /** @type {Map<string, any>} */
  const parJour = new Map();
  for (const r of journal) {
    if (r.type === "suppression") parJour.delete(r.jour);
    else if (r.type === "journee") parJour.set(r.jour, journee(r));
  }
  return [...parJour.values()].sort((a, b) => (a.jour < b.jour ? -1 : 1));
}

/**
 * Bilan par semaine (lundi → dimanche).
 * @param {ReturnType<typeof journee>[]} jours @param {number} [hebdoContrat] heures par semaine du contrat (35 par défaut)
 */
export function semaines(jours, hebdoContrat = 35) {
  /** @type {Map<string, any>} */
  const S = new Map();
  for (const j of jours) {
    const l = lundi(j.jour);
    const s = S.get(l) || { lundi: l, dimanche: iso(new Date(dateUTC(l).getTime() + 6 * 864e5)), minutes: 0, nuitMin: 0, dimancheMin: 0, jours: 0 };
    s.minutes += j.minutes; s.nuitMin += j.nuitMin; if (j.dimanche) s.dimancheMin += j.minutes; s.jours++;
    S.set(l, s);
  }
  const legal = 35 * 60, contrat = Math.round(hebdoContrat * 60);
  return [...S.values()].sort((a, b) => (a.lundi < b.lundi ? -1 : 1)).map((s) => {
    const hs = Math.max(0, s.minutes - legal);
    const hs25 = Math.min(hs, 8 * 60), hs50 = hs - hs25;
    let hc10 = 0, hc25 = 0;
    if (contrat < legal) { const hc = Math.max(0, Math.min(s.minutes, legal) - contrat); hc10 = Math.min(hc, Math.round(contrat / 10)); hc25 = hc - hc10; }
    // mois de rattachement : celui où la semaine se termine [hypothèse : pratique courante, à vérifier avec l'employeur]
    return { ...s, mois: s.dimanche.slice(0, 7), hs25, hs50, hc10, hc25 };
  });
}

/** Bilan d'un mois « AAAA-MM » : totaux des semaines rattachées. */
export function bilanMois(jours, mois, hebdoContrat = 35, { entieres = false } = {}) {
  const ws = semaines(jours, hebdoContrat).filter((s) => s.mois === mois && (!entieres || s.lundi.slice(0, 7) === mois));
  const t = { mois, semaines: ws.length, minutes: 0, hs25: 0, hs50: 0, hc10: 0, hc25: 0, nuitMin: 0, dimancheMin: 0, jours: 0 };
  for (const s of ws) for (const k of ["minutes", "hs25", "hs50", "hc10", "hc25", "nuitMin", "dimancheMin", "jours"]) t[k] += s[k];
  return t;
}

/** Estimation en euros (brut) des heures en plus d'un bilan, au taux horaire donné. */
export function eurosEnPlus(b, taux) {
  const e = (min, mult) => Math.round((min / 60) * taux * mult * 100);
  return e(b.hs25, 1.25) + e(b.hs50, 1.5) + e(b.hc10, 1.1) + e(b.hc25, 1.25);
}
