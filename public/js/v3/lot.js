// @ts-check
/**
 * Paie Juste v3 — lecture d'un LOT (1 à des centaines de fiches) : un PDF de plusieurs pages, plusieurs PDF, des photos ou un ZIP.
 * PDF avec texte : lu DANS le navigateur (pdf.js + règles locales), aucun envoi, aucun quota.
 * Photos et pages scannées : envoyées une par une au service de lecture (Workers AI), sous un budget de neurones ;
 * quand le quota du jour est atteint, les pages restantes « attendent demain » au lieu d'échouer.
 */
import { lignesEtCellules } from "./pdfpage.js";
import { lireTexteFiche } from "./bulletin.js";
import { lireZip } from "./zip.js";

export const API = "https://paie-juste-lecture.lasto.workers.dev/lire";
const PDFJS = "/vendor/pdfjs/pdf.min.mjs";

/** Empreinte SHA-256 (sert à reconnaître une page déjà lue ; rien n'est envoyé). @param {Uint8Array|string} x */
export async function empreinte(x) {
  const b = typeof x === "string" ? new TextEncoder().encode(x) : x;
  const d = await crypto.subtle.digest("SHA-256", b);
  return [...new Uint8Array(d)].map((v) => v.toString(16).padStart(2, "0")).join("").slice(0, 32);
}
const estPdf = (nom, t) => t === "application/pdf" || /\.pdf$/i.test(nom);
const estImage = (nom, t) => /^image\//.test(t || "") || /\.(jpe?g|png|webp|heic)$/i.test(nom);
const estZip = (nom, t) => /zip/.test(t || "") || /\.zip$/i.test(nom);

/** Réduit une image (Blob) en JPEG ≤ 1600 px, sans métadonnées. @param {Blob} blob */
export async function jpegReduit(blob, max = 1600) {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height); bmp.close?.();
  const out = await new Promise((ok) => cv.toBlob(ok, "image/jpeg", 0.82));
  return /** @type {Blob} */ (out);
}
const b64 = async (blob) => { const u = new Uint8Array(await blob.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

/**
 * Découpe les fichiers en « pages » à lire. Chaque page : {nom, empreinte, texte?, image?: () => Promise<Blob>}
 * @param {File[]|Array<{name:string,type:string,arrayBuffer:()=>Promise<ArrayBuffer>}>} fichiers
 * @param {(m:{etape:string, fait:number, total:number})=>void} [prog]
 */
export async function decouper(fichiers, prog = () => {}) {
  /** @type {any[]} */ const pages = [];
  /** @type {Array<{name:string, type:string, data:Uint8Array}>} */ const file = [];
  for (const f of fichiers) file.push({ name: f.name, type: f.type, data: new Uint8Array(await f.arrayBuffer()) });
  let pdfjs = null;
  for (let i = 0; i < file.length; i++) {
    const f = file[i];
    prog({ etape: "ouvrir", fait: i, total: file.length });
    if (estZip(f.name, f.type)) {
      for (const e of await lireZip(f.data.buffer.slice(f.data.byteOffset, f.data.byteOffset + f.data.byteLength))) file.push({ name: e.nom, type: "", data: e.donnees });
    } else if (estPdf(f.name, f.type)) {
      pdfjs = pdfjs || (await import(PDFJS));
      pdfjs.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.mjs";
      const doc = await pdfjs.getDocument({ data: f.data.slice(), isEvalSupported: false }).promise;
      for (let n = 1; n <= doc.numPages; n++) {
        const pg = await doc.getPage(n);
        const lc = lignesEtCellules((await pg.getTextContent()).items);
        const texte = lc.lignes.join("\n");
        const rendre = async () => { const vp = pg.getViewport({ scale: 2 }); const cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height;
          await pg.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise; return /** @type {Blob} */ (await new Promise((ok) => cv.toBlob(ok, "image/jpeg", 0.85))); };
        const aTexte = texte.replace(/\s/g, "").length >= 60;
        pages.push({ nom: `${f.name} · page ${n}`, fichier: f.name, page: n, texte: aTexte ? texte : null, cellules: aTexte ? lc.cellules : null, image: rendre, empreinte: await empreinte(aTexte ? texte : f.name + "#" + n + "#" + f.data.length) });
        if (n % 10 === 0) prog({ etape: "ouvrir", fait: i, total: file.length });
      }
    } else if (estImage(f.name, f.type)) {
      const data = f.data;
      pages.push({ nom: f.name, fichier: f.name, page: 1, texte: null, image: async () => new Blob([data]), empreinte: await empreinte(data) });
    }
  }
  return pages;
}

/**
 * Une fiche peut tenir sur 2 pages (rubriques puis cotisations/net, en-tête répété). Une page « suite » = la page d'avant a un brut mais pas de net à payer,
 * et celle-ci n'a pas de brut. On les lit ENSEMBLE, sinon la seconde page serait prise pour une fiche à part (et mal lue).
 * @param {any[]} pages
 */
export async function fusionnerSuites(pages) {
  const out = [];
  for (const p of pages) {
    const prev = out[out.length - 1];
    if (prev && p.texte && prev.texte && prev.fichier === p.fichier && p.page === prev.dernierePage + 1) {
      const ra = lireTexteFiche(prev.texte, prev.cellules), rb = lireTexteFiche(p.texte, p.cellules);
      const a = ra.fiche, b = rb.fiche;
      // plusieurs bulletins dans un même PDF : on ne colle jamais deux pages de numéros de bulletin différents
      const memeBulletin = !ra.numeroBulletin || !rb.numeroBulletin || ra.numeroBulletin === rb.numeroBulletin;
      if (memeBulletin && a.est_fiche_de_paie && b.est_fiche_de_paie && a.brut !== null && a.net_paye === null && a.net_avant_impot === null && b.brut === null) {
        prev.texte = prev.texte + "\n" + p.texte; prev.dernierePage = p.page; prev.nom = `${prev.fichier} · pages ${prev.page}-${p.page}`;
        prev.cellules = prev.cellules && p.cellules ? [...prev.cellules, ...p.cellules] : null;
        prev.empreinte = await empreinte(prev.texte); continue;
      }
    }
    out.push({ ...p, dernierePage: p.page });
  }
  return out;
}

/** Contrôles de cohérence (mêmes règles que le service photo) : champs douteux. */
export function douteux(o) {
  const d = []; const v = (k) => o[k] ?? 0;
  if (!o.est_fiche_de_paie || !o.lisible) return ["image"];
  if (!o.brut) d.push("brut"); if (o.salaire_base === null) d.push("salaire_base"); if (!o.net_avant_impot) d.push("net_avant_impot");
  if (o.mois === null || o.annee === null) d.push("periode");
  if (o.brut) {
    const s = v("salaire_base") + v("hs25_montant") + v("hs50_montant") + v("hc10_montant") + v("hc25_montant") + v("primes") + v("autres_lignes") + v("indemnite_fin") + v("indemnite_conges") - v("absences") - v("cet_mis");
    if (Math.abs(s - o.brut) > Math.max(1, o.brut * 0.002)) d.push("lignes_brut");
  }
  if (o.heures_base && o.taux_horaire && o.salaire_base && Math.abs(o.heures_base * o.taux_horaire - o.salaire_base) > Math.max(2, o.salaire_base * 0.01)) d.push("salaire_base");
  return [...new Set(d)];
}

/**
 * Lit toutes les pages. `deja` : empreintes déjà lues (on ne les relit pas). Retourne {fiches, attente, ignorees, neurones}.
 * @param {any[]} pages
 * @param {{deja?: Set<string>, prog?: Function, envoyer?: (corps:any)=>Promise<{status:number, data:any}>, pause?: (ms:number)=>Promise<void>}} o
 */
export async function lireLot(pages, o = {}) {
  const prog = o.prog || (() => {}), deja = o.deja || new Set();
  const envoyer = o.envoyer || (async (corps) => { const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) }); let data = null; try { data = await r.json(); } catch {} return { status: r.status, data }; });
  const pause = o.pause || ((ms) => new Promise((ok) => setTimeout(ok, ms)));
  const fiches = [], attente = [], ignorees = [], erreurs = [];
  let neurones = 0, quotaAtteint = false, quota = null, lusTexte = 0, lusIA = 0;
  const aLireIA = [];
  pages = await fusionnerSuites(pages);
  // 1) pages avec texte : sur l'appareil, tout de suite
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    if (deja.has(p.empreinte)) { ignorees.push({ nom: p.nom, raison: "deja_lue" }); continue; }
    if (!p.texte) { aLireIA.push(p); continue; }
    const r = lireTexteFiche(p.texte, p.cellules);
    if (!r.fiche.est_fiche_de_paie) { ignorees.push({ nom: p.nom, raison: "pas_une_fiche" }); continue; }
    const d = douteux(r.fiche);
    // texte vraiment illisible (ni période ni brut) : on tente la photo de la page. Sinon on GARDE la lecture du texte et on signale les doutes (« à relire »).
    if (r.fiche.mois === null || r.fiche.annee === null || !r.fiche.brut) { aLireIA.push(p); continue; }
    fiches.push({ id: p.empreinte, nom: p.nom, fichier: p.fichier, ref: r.ref || r.numeroBulletin, salarie: r.salarie, debut: r.debut, employeur: r.employeur, fiche: r.fiche, lu: "appareil", doutes: d });
    lusTexte++;
    if (i % 5 === 0) prog({ etape: "texte", fait: i + 1, total: pages.length, lusTexte, lusIA, attente: 0 });
  }
  prog({ etape: "texte", fait: pages.length, total: pages.length, lusTexte, lusIA, attente: aLireIA.length });
  // 2) photos et scans : service de lecture, une par une, jusqu'au quota
  for (let k = 0; k < aLireIA.length; k++) {
    const p = aLireIA[k];
    if (quotaAtteint) { attente.push({ nom: p.nom, empreinte: p.empreinte }); continue; }
    prog({ etape: "ia", fait: k, total: aLireIA.length, lusTexte, lusIA, attente: attente.length, nom: p.nom });
    let blob;
    try { blob = await jpegReduit(await p.image()); } catch { erreurs.push({ nom: p.nom, raison: "image_illisible" }); continue; }
    const corps = { type: "image/jpeg", image: await b64(blob) };
    let rep = null;
    for (let essai = 0; essai < 4; essai++) {
      try { rep = await envoyer(corps); } catch { rep = { status: 0, data: null }; }
      if (rep.status === 429 && rep.data?.erreur === "trop_vite") { prog({ etape: "pause", fait: k, total: aLireIA.length, lusTexte, lusIA, attente: attente.length }); await pause(20000); continue; }
      break;
    }
    if (rep.status === 429 || rep.status === 503) { quotaAtteint = true; attente.push({ nom: p.nom, empreinte: p.empreinte }); continue; }
    if (rep.status !== 200 || !rep.data?.ok) { erreurs.push({ nom: p.nom, raison: rep.data?.erreur || "reseau" }); continue; }
    neurones += (rep.data.appels || []).reduce((s, a) => s + (a.neurones || 0), 0);
    quota = rep.data.quota || quota;
    const f = rep.data.fiche;
    if (!f.est_fiche_de_paie) { ignorees.push({ nom: p.nom, raison: "pas_une_fiche" }); continue; }
    fiches.push({ id: p.empreinte, nom: p.nom, fichier: p.fichier, ref: null, salarie: null, employeur: null, fiche: f, lu: "ia", modele: rep.data.modele, doutes: rep.data.doutes || [] });
    lusIA++;
    if (quota && quota.photos_restantes <= 0) quotaAtteint = true;
  }
  prog({ etape: "fini", fait: pages.length, total: pages.length, lusTexte, lusIA, attente: attente.length });
  return { fiches, attente, ignorees, erreurs, neurones, quota, lusTexte, lusIA };
}
