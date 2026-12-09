// Paie Juste v3 — interface « Mon espace » : Aujourd'hui (pointer), Mes fiches (1 ou 100), Contrat, Réclamer.
// Tout reste sur l'appareil. Seules les PHOTOS de fiche ou de contrat partent, une par une, vers le service de lecture.
import { charger, enregistrer, sceller, verifier, exporter, importer, toutEffacer } from "./store.js";
import { journeesEffectives, semaines, bilanMois, eurosEnPlus, fmtH, fmtHeure, lundi } from "./pointage.js";
import { decouper, lireLot, API, jpegReduit } from "./lot.js";
import { synthese, CATEGORIES, moisLong } from "./controles.js";
import { parseContrat } from "./contrat-parse.js";
import { SOURCES, DATE_SOURCES } from "./sources.js";
import { nomMission, eur as eurC } from "./missions.js";
import { expliquerMois } from "./explication.js";
import { faireTicket, resumeFiche } from "./ticket.js";
import * as compte from "./comptes.js";

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
/** Crée un élément ; les textes passent par textContent (aucun HTML injecté). */
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) { if (v === null || v === undefined || v === false) continue; if (k === "class") e.className = v; else if (k === "style") e.style.cssText = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? "" : v); }
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) e.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return e;
}
const eur = (c) => (c / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
const pad = (n) => String(n).padStart(2, "0");
const jourLocal = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const heureLocale = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const jourLong = (j) => new Date(j + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const num = (s) => { const v = Number(String(s || "").replace(/\s/g, "").replace(",", ".")); return Number.isFinite(v) ? v : NaN; };

let d = charger();
const jours = () => journeesEffectives(d.journal);

// ---------------------------------------------------------------- onglets
function montrer(v) {
  for (const s of $$(".vue")) s.hidden = s.dataset.vue !== v;
  for (const b of $$(".onglets button")) b.toggleAttribute("aria-current", b.dataset.onglet === v), b.dataset.onglet === v ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current");
  if (location.hash.slice(1) !== v) history.replaceState(null, "", "#" + v);
  if (v === "fiches") { rendreSynthese(); rendreCompte(); } if (v === "reclamer") rendreReclamer(); if (v === "contrat") rendreContrat(); if (v === "jour") rendreJour();
  window.scrollTo(0, 0);
}
for (const b of $$(".onglets button")) b.addEventListener("click", () => montrer(b.dataset.onglet));

// ---------------------------------------------------------------- sceau
let habitude = null;
async function majSceau() { $("#sceau-txt").textContent = d.journal.length ? `Protégé · ${d.journal.length}` : "Protégé"; }
$("#sceau").addEventListener("click", async () => {
  const v = await verifier(d);
  $("#sceau-txt").textContent = v.ok ? `✓ ${d.journal.length} sceaux intacts` : "⚠ journal modifié";
  setTimeout(majSceau, 4000);
});

// ---------------------------------------------------------------- AUJOURD'HUI
const PUCES = [6, 7, 7.5, 8, 9, 10];
$("#puces-h").append(...PUCES.map((x) => h("button", { class: "puce", type: "button", "data-h": x, onclick: () => geste(x) }, fmtH(x * 60))), h("button", { class: "puce", type: "button", onclick: () => { $("#autre-h").hidden = false; $("#i-autre").focus(); } }, "Autre"));
$("#b-autre").addEventListener("click", () => { const x = num($("#i-autre").value); if (!(x > 0 && x <= 24)) { info("#jour-info", "Écrivez un nombre d'heures entre 0 et 24, par exemple 7,5."); return; } geste(x); $("#autre-h").hidden = true; $("#i-autre").value = ""; });
$("#b-habitude").addEventListener("click", async () => { const a = habitude; if (!a) return; const j = jourLocal();
  await sceller(d, a.debut ? { type: "journee", jour: j, debut: a.debut, fin: a.fin, pauseMin: a.pauseMin || 0, mode: "habitude" } : { type: "journee", jour: j, minutes: a.minutes, mode: "habitude" });
  info("#jour-info", `C'est noté comme d'habitude : ${fmtH(a.minutes)} aujourd'hui. Scellé sur ce téléphone. Touchez le jour dans la liste pour corriger.`); rendreJour(); });
async function geste(x) {
  const j = jourLocal();
  await sceller(d, { type: "journee", jour: j, minutes: Math.round(x * 60), mode: "geste" });
  $("#pause").hidden = true;
  info("#jour-info", `C'est noté : ${fmtH(x * 60)} aujourd'hui. Scellé sur ce téléphone.`);
  rendreJour();
}
$("#b-go").addEventListener("click", () => { d.enCours = { jour: jourLocal(), debut: heureLocale(), ts: Date.now() }; enregistrer(d); rendreJour(); info("#jour-info", `Début noté à ${fmtHeure(d.enCours.debut)}.`); });
$("#b-stop").addEventListener("click", async () => {
  const e = d.enCours; if (!e) return;
  const fin = heureLocale(); d.enCours = null;
  const r = await sceller(d, { type: "journee", jour: e.jour, debut: e.debut, fin, pauseMin: 0, mode: "chrono" });
  dernier = r; $("#pause").hidden = false;
  $("#pause-txt").textContent = `Journée notée : ${fmtHeure(e.debut)} → ${fmtHeure(fin)}. Avez-vous pris une pause non payée ?`;
  info("#jour-info", ""); rendreJour();
});
let dernier = null;
for (const b of $$("[data-pause]")) b.addEventListener("click", async () => {
  if (!dernier) return;
  const p = Number(b.dataset.pause);
  if (p) await sceller(d, { type: "journee", jour: dernier.jour, debut: dernier.debut, fin: dernier.fin, pauseMin: p, mode: "chrono" });
  $("#pause").hidden = true; info("#jour-info", p ? `Pause de ${fmtH(p)} enlevée. Scellé.` : "C'est noté. Scellé sur ce téléphone."); dernier = null; rendreJour();
});
let minuteur = null;
function rendreJour() {
  $("#jour-date").textContent = jourLong(jourLocal()).replace(/^./, (c) => c.toUpperCase());
  const e = d.enCours;
  $("#b-go").hidden = !!e; $("#en-cours").hidden = !e;
  { const auj = jourLocal(), tous = jours(), dejaAuj = tous.some((x) => x.jour === auj), avant = [...tous].reverse().find((x) => x.jour < auj); const H = $("#b-habitude");
    H.hidden = !!e || dejaAuj || !avant; if (!H.hidden) { habitude = avant; H.textContent = `↻ Comme d'habitude : ${avant.debut ? `${fmtHeure(avant.debut)} → ${fmtHeure(avant.fin)}${avant.pauseMin ? `, pause ${fmtH(avant.pauseMin)}` : ""}` : fmtH(avant.minutes)}`; } }
  clearInterval(minuteur);
  if (e) { const maj = () => { const m = Math.max(0, Math.round((Date.now() - e.ts) / 60000)); $("#en-cours-txt").textContent = `Commencé à ${fmtHeure(e.debut)} · ${fmtH(m)} en cours`; }; maj(); minuteur = setInterval(maj, 30000); }
  const J = jours(), hebdo = d.contrat?.hebdo || 35;
  const taux = d.contrat?.taux || [...d.fiches].reverse().find((f) => f.fiche?.taux_horaire)?.fiche.taux_horaire || null;
  const sem = semaines(J, hebdo).find((s) => s.lundi === lundi(jourLocal()));
  const mois = jourLocal().slice(0, 7), b = bilanMois(J, mois, hebdo);
  const enPlus = b.hs25 + b.hs50 + b.hc10 + b.hc25;
  const C = $("#compteur"); C.replaceChildren(
    h("h2", {}, "Mon compteur"),
    h("p", { class: "gros" }, `Cette semaine : ${fmtH(sem?.minutes || 0)}`),
    sem && sem.minutes > hebdo * 60 ? h("p", {}, `dont ${fmtH(sem.minutes - Math.min(sem.minutes, hebdo * 60))} au-delà de votre contrat (${hebdo} h)`) : null,
    h("p", {}, `Ce mois-ci : ${fmtH(b.minutes)} sur ${b.semaines} semaine${b.semaines > 1 ? "s" : ""}`),
    enPlus ? h("p", { class: "a-retrouver" }, `${fmtH(enPlus)} en plus`, taux ? ` ≈ ${eur(eurosEnPlus(b, taux))} brut à retrouver sur votre fiche` : " : ajoutez votre taux horaire dans Contrat pour voir les euros") : null,
    b.nuitMin ? h("p", { class: "petit" }, `🌙 ${fmtH(b.nuitMin)} de nuit (21 h – 6 h)`) : null,
    b.dimancheMin ? h("p", { class: "petit" }, `☀️ ${fmtH(b.dimancheMin)} le dimanche`) : null,
  );
  const L = $("#jours"); L.replaceChildren(...J.slice(-14).reverse().map((j) => h("li", {},
    h("button", { type: "button", class: "jour", onclick: () => corriger(j) }, h("span", {}, jourLong(j.jour)), h("b", {}, fmtH(j.minutes)), j.debut ? h("small", {}, `${fmtHeure(j.debut)} → ${fmtHeure(j.fin)}${j.pauseMin ? ` · pause ${fmtH(j.pauseMin)}` : ""}`) : null, j.nuitMin ? h("small", {}, "🌙 nuit") : null, j.dimanche ? h("small", {}, "☀️ dimanche") : null))));
  if (!J.length) L.replaceChildren(h("li", { class: "petit" }, "Rien encore. Touchez « Je commence » ou une durée."));
  majSceau();
}
/** Lien discret vers la page des règles (les textes de loi ne sont jamais sur la page des fiches). */
const lienRegle = () => h("a", { class: "lien-regle", href: "/methode#espace" }, "Voir la règle");
/**
 * Une fiche = une petite carte, comme une facture : mois, brut, net, et surtout ce qui MANQUE et pourquoi (une phrase).
 * Tout le détail ligne par ligne est caché derrière « Voir le détail » (fermé au départ).
 */
function carteFiche(f, s) {
  const r = resumeFiche(f, s);
  const asTout = (s?.anomalies || []).filter((a) => a.ficheId === f.id && a.niveau !== "info");
  // un chiffre « à relire » se corrige d'un geste : visible tout de suite, pas caché dans le détail
  const aRelire = asTout.filter((a) => a.code === "a_relire"), asF = asTout.filter((a) => a.code !== "a_relire");
  const ligneManque = r.etat === "vert"
    ? h("p", { class: "cf-ok" }, h("span", { "aria-hidden": "true" }, "✓ "), "Rien ne manque")
    : h("div", { class: "cf-manque " + r.etat },
      h("p", { class: "cf-montant" }, r.etat === "rouge" ? `Il manque ${eur(r.manqueC)}` : r.aVerifierC ? `À vérifier : ${eur(r.aVerifierC)}` : "À vérifier"),
      h("p", { class: "cf-pourquoi" }, r.pourquoi + "."), r.regle ? lienRegle() : null);
  return h("article", { class: "carte-fiche " + r.etat, "aria-label": `Fiche de ${r.mois}` },
    h("h3", { class: "cf-mois" }, r.mois, r.employeur ? h("small", {}, " · " + r.employeur) : null),
    h("dl", { class: "cf-totaux" }, h("div", {}, h("dt", {}, "Brut"), h("dd", {}, r.brutC != null ? eur(r.brutC) : "?")), h("div", {}, h("dt", {}, "Net"), h("dd", {}, r.netC != null ? eur(r.netC) : "?"))),
    ligneManque,
    aRelire.length ? h("ol", { class: "anos" }, aRelire.map(carteAno)) : null,
    h("details", { class: "cf-detail" }, h("summary", {}, "Voir le détail"),
      carteTicket(r.ticket),
      asF.length ? h("ol", { class: "anos" }, asF.map(carteAno)) : null,
      h("button", { class: "b", type: "button", onclick: () => { if (confirm("Retirer cette fiche de ce téléphone ?")) { d.fiches = d.fiches.filter((x) => x.id !== f.id); enregistrer(d); rendreSynthese(); } } }, "Retirer cette fiche")));
}
/** « Ce que j'ai touché », ligne par ligne, et retirer une fiche. */
function detailFiche(f) {
  return h("div", { class: "detail-fiche" }, carteTicket(faireTicket(f, derniereSynthese?.missions || [])),
    h("button", { class: "b", type: "button", onclick: () => { if (confirm("Retirer cette fiche de ce téléphone ?")) { d.fiches = d.fiches.filter((x) => x.id !== f.id); enregistrer(d); rendreSynthese(); } } }, "Retirer cette fiche"));
}
async function corriger(j) {
  const v = prompt(`Heures travaillées le ${jourLong(j.jour)} (ex. 7,5). Laissez vide pour supprimer ce jour.`, String(Math.round(j.minutes / 6) / 10).replace(".", ","));
  if (v === null) return;
  if (v.trim() === "") { const motif = prompt("Pourquoi supprimer ce jour ? (gardé dans le journal)", "erreur de saisie"); if (motif === null) return; await sceller(d, { type: "suppression", jour: j.jour, motif: motif.slice(0, 120) }); }
  else { const x = num(v); if (!(x >= 0 && x <= 24)) return; await sceller(d, { type: "journee", jour: j.jour, minutes: Math.round(x * 60), mode: "correction" }); }
  rendreJour();
}

// ---------------------------------------------------------------- MES FICHES
$("#f-lot").addEventListener("change", async (ev) => { const fs = [...ev.target.files]; ev.target.value = ""; if (fs.length) await lireFichiers(fs); });
async function lireFichiers(fs) {
  const P = $("#progres"); P.hidden = false; $("#attente").hidden = true;
  const titre = $("#prog-titre"), rempli = $("#prog-rempli"), barre = $("#prog-barre"), comptes = $("#prog-comptes");
  const montrerP = (m) => {
    const pct = m.total ? Math.round((m.fait / m.total) * 100) : 0; rempli.style.width = pct + "%"; barre.setAttribute("aria-valuenow", String(pct));
    titre.textContent = m.etape === "ouvrir" ? "J'ouvre vos fichiers…" : m.etape === "texte" ? `Je lis vos PDF sur le téléphone… ${m.fait} / ${m.total} pages` : m.etape === "ia" ? `Je lis les photos… ${m.fait + 1} / ${m.total}` : m.etape === "pause" ? "Petite pause d'une minute (lecture des photos limitée)…" : "C'est lu.";
    comptes.replaceChildren(h("li", {}, `📱 Lues sur le téléphone : ${m.lusTexte ?? 0}`), h("li", {}, `🤖 Photos lues par l'IA : ${m.lusIA ?? 0}`), ...(m.attente ? [h("li", {}, `⏳ Attendent demain : ${m.attente}`)] : []));
  };
  try {
    montrerP({ etape: "ouvrir", fait: 0, total: fs.length });
    const pages = await decouper(fs, montrerP);
    const deja = new Set(d.fiches.map((f) => f.id));
    const r = await lireLot(pages, { deja, prog: montrerP });
    // un fichier relu avec le lecteur amélioré remplace ses anciennes lectures (et ses pages « en attente »)
    const fichierDe = (x) => x.fichier || String(x.nom || "").split(" · page")[0];
    const refaits = new Set(r.fiches.map(fichierDe)), nouveaux = new Set(r.fiches.map((f) => f.id));
    d.fiches = d.fiches.filter((x) => !(refaits.has(fichierDe(x)) && !nouveaux.has(x.id)));
    d.attente = (d.attente || []).filter((a) => !refaits.has(fichierDe(a)));
    d.fiches.push(...r.fiches.map((f) => ({ id: f.id, nom: f.nom, fichier: f.fichier, ref: f.ref, salarie: f.salarie || null, debut: f.debut || null, employeur: f.employeur, fiche: f.fiche, lu: f.lu, doutes: f.doutes })));
    const vus = new Set(d.fiches.map((f) => f.id));
    d.attente = [...(d.attente || []).filter((a) => !vus.has(a.empreinte) && !r.attente.some((x) => x.empreinte === a.empreinte)), ...r.attente];
    d.lot = { le: new Date().toISOString(), pages: pages.length, lusTexte: r.lusTexte, lusIA: r.lusIA, attente: r.attente.length, ignorees: r.ignorees.length, erreurs: r.erreurs.length, neurones: Math.round(r.neurones), quota: r.quota };
    enregistrer(d);
    titre.textContent = `C'est lu : ${r.fiches.length} fiche${r.fiches.length > 1 ? "s" : ""} ajoutée${r.fiches.length > 1 ? "s" : ""}` + (r.ignorees.filter((x) => x.raison === "deja_lue").length ? ` (${r.ignorees.filter((x) => x.raison === "deja_lue").length} déjà lues avant)` : "") + ".";
    rempli.style.width = "100%";
    rendreSynthese(); const v = document.querySelector(".verdict"); if (v) { v.scrollIntoView({ block: "start" }); v.setAttribute("tabindex", "-1"); v.focus({ preventScroll: true }); }
    return;
  } catch (e) { titre.textContent = "Je n'arrive pas à ouvrir ce fichier. Essayez un PDF, une photo (JPEG, PNG) ou un ZIP."; }
  rendreSynthese();
}
function rendreAttente() {
  const A = $("#attente"); const n = (d.attente || []).length;
  A.hidden = !n; if (!n) return;
  A.replaceChildren(h("h2", {}, `⏳ ${n} page${n > 1 ? "s" : ""} attend${n > 1 ? "ent" : ""} le quota de demain`),
    h("p", {}, "Les photos sont lues gratuitement, avec une limite par jour. Elle revient chaque nuit à 1 h (heure de Paris)."),
    h("p", {}, "Demain, remettez les mêmes fichiers : les pages déjà lues ne seront pas relues."),
    h("details", {}, h("summary", {}, "Voir les pages en attente"), h("ul", {}, d.attente.slice(0, 200).map((a) => h("li", {}, a.nom)))));
}
let derniereSynthese = null;
const COURT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
function rendreSynthese() {
  rendreAttente();
  const S = $("#synthese");
  if (!d.fiches.length) { S.replaceChildren(h("div", { class: "carte vide" }, h("p", {}, "Ajoutez une fiche, un dossier PDF de 100 pages ou un ZIP de photos. Le résultat arrive ici : ce qui manque peut-être, mois par mois, avec la loi derrière chaque contrôle."))); return; }
  const s = synthese(d.fiches, { contrat: d.contrat, jours: jours(), reponses: d.reponses || {} }); derniereSynthese = s;
  const mois = s.frise.map((m) => m.mois); const de = mois[0], a = mois[mois.length - 1];
  // 🔴 sûr (compté) · 🟠 à vérifier ou à relire (jamais compté dans le montant sûr) · 🟢 rien à signaler
  const nbOrange = s.anomalies.filter((x) => x.etat === "orange" || x.etat === "relire").length;
  const niveau = s.anomalies.some((x) => x.etat === "rouge" && x.niveau === "rouge") || s.total.certainC >= 100 ? "rouge" : nbOrange ? "orange" : "vert";
  const nbRelire = s.anomalies.filter((x) => x.code === "a_relire").length;
  const verdict = h("div", { class: "carte verdict " + niveau },
    h("p", { class: "v-icone", "aria-hidden": "true" }, niveau === "vert" ? "✓" : niveau === "orange" ? "!" : "!!"),
    niveau === "vert" ? h("h2", {}, "🟢 Vos fiches semblent justes") : niveau === "orange" ? h("h2", {}, "🟠 Rien de sûr pour l'instant : ", h("span", { class: "montant" }, `${nbOrange} point${nbOrange > 1 ? "s" : ""} à vérifier`)) : h("h2", {}, "🔴 Il vous manque peut-être ", h("span", { class: "montant" }, eur(s.total.certainC)), " brut"),
    h("p", {}, `${s.nbFiches} fiche${s.nbFiches > 1 ? "s" : ""} vérifiée${s.nbFiches > 1 ? "s" : ""}${de ? `, de ${moisLong(de)} à ${moisLong(a)}` : ""}${s.nbDoublons ? ` · ${s.nbDoublons} en double` : ""}.`),
    niveau === "rouge" ? h("p", { class: "petit" }, "🔴 Ce montant ne compte que les écarts sûrs.") : null,
    nbRelire ? h("p", { class: "relire-note" }, `🟠 ${nbRelire} chiffre${nbRelire > 1 ? "s" : ""} lu${nbRelire > 1 ? "s" : ""} par l'IA à relire : je ne les compte pas tant que vous ne les avez pas confirmés.`) : null,
    s.total.aVerifierC ? h("p", { class: "petit" }, `🟠 Et ${eur(s.total.aVerifierC)} à vérifier (dépend d'une information que je n'ai pas), non compté ci-dessus.`) : null,
    h("p", { class: "petit" }, "Estimation d'après la loi, votre contrat et vos pointages. Ce n'est pas un conseil juridique."),
    niveau === "rouge" ? h("button", { class: "b-geant jaune", type: "button", onclick: () => montrer("reclamer") }, "✉️ Préparer ma réclamation") : null);
  const cartesMissions = carteMissions(s);
  const maxCat = Math.max(1, ...Object.values(s.total.parCat));
  const cats = h("div", { class: "carte" }, h("h2", {}, "Par sujet"), Object.keys(s.total.parCat).length ? h("ul", { class: "cats" }, Object.entries(s.total.parCat).sort((x, y) => y[1] - x[1]).map(([k, v]) => h("li", {}, h("span", {}, CATEGORIES[k] || k), h("b", {}, eur(v)), h("span", { class: "jauge", "aria-hidden": "true" }, h("span", { style: `width:${Math.max(4, Math.round(v / maxCat * 100))}%` }))))) : h("p", {}, "Rien à signaler."));
  const maxM = Math.max(1, ...s.frise.map((m) => m.manqueC));
  const frise = h("div", { class: "carte" }, h("h2", {}, "Mois par mois"), h("p", { class: "petit" }, "Touchez un mois pour voir le détail."),
    h("ol", { class: "frise", "aria-label": "Frise des mois" }, s.frise.map((m) => h("li", {}, h("button", { type: "button", class: "mois " + m.niveau, "aria-label": `${COURT[Number(m.mois.slice(5, 7)) - 1]} ${m.mois.slice(2, 4)} : ${moisLong(m.mois)}, ${m.fiches} fiche(s), ${m.manqueC ? "il manque peut-être " + eur(m.manqueC) : m.niveau === "info" || m.niveau === "orange" ? "à vérifier ou à relire" : "rien à signaler"}`, onclick: () => detailMois(m.mois) },
      h("span", { class: "baton", style: `height:${m.manqueC ? Math.max(10, Math.round(m.manqueC / maxM * 100)) : 4}%`, "aria-hidden": "true" }), h("span", { class: "m-nom", "aria-hidden": "true" }, COURT[Number(m.mois.slice(5, 7)) - 1], h("br"), m.mois.slice(2, 4)))))),
    h("div", { id: "detail-mois", "aria-live": "polite" }));
  const liste = h("div", { class: "carte" }, h("h2", {}, "Le plus important d'abord"), s.anomalies.length ? h("ol", { class: "anos" }, s.anomalies.slice(0, 60).map(carteAno)) : h("p", {}, "Rien à signaler."), s.anomalies.length > 60 ? h("p", { class: "petit" }, `… et ${s.anomalies.length - 60} autres points (voir mois par mois).`) : null);
  // les règles et les textes de loi sont sur une autre page (« Méthode et sources ») : ici, seulement un lien
  const conv = h("p", { class: "petit" }, "Les règles vérifiées, ce que je ne vérifie pas (convention collective) et les sources : ", h("a", { href: "/methode#espace" }, "voir la page des règles"), ".");
  const ordre = [...d.fiches].sort((x, y) => ((y.fiche.annee || 0) * 100 + (y.fiche.mois || 0)) - ((x.fiche.annee || 0) * 100 + (x.fiche.mois || 0)));
  const vus = new Set(s.resultats.filter((r) => r.doublon).map((r) => r.id));
  const fichesCartes = h("section", { class: "liste-fiches", "aria-labelledby": "t-liste-fiches" }, h("h2", { id: "t-liste-fiches" }, `Mes fiches (${d.fiches.length - vus.size})`),
    ...ordre.filter((f) => !vus.has(f.id)).slice(0, 400).map((f) => carteFiche(f, s)));
  const plus = h("details", { class: "carte plus" }, h("summary", {}, "Plus de détails (missions, mois par mois)"),
    ...(cartesMissions ? [cartesMissions] : []), cats, frise, liste, conv,
    h("button", { class: "b danger", type: "button", onclick: () => { if (confirm("Enlever toutes les fiches de ce téléphone ? (vos pointages et votre contrat restent)")) { d.fiches = []; d.attente = []; enregistrer(d); rendreSynthese(); } } }, "Enlever toutes les fiches"));
  S.replaceChildren(verdict, fichesCartes, plus);
  const dernierMois = [...s.frise].reverse().find((m) => d.fiches.some((f) => f.fiche.detail?.blocs?.length && f.fiche.annee && `${f.fiche.annee}-${pad(f.fiche.mois)}` === m.mois));
  if (dernierMois) detailMois(dernierMois.mois);
  planifierEnvoi();
}
/** « Vos missions » : une carte par mission (plusieurs fiches = une mission ; plusieurs missions le même mois = séparées). */
function carteMissions(s) {
  const ms = s.missions || []; if (!ms.length) return null;
  const ICON = { rouge: "🔴", orange: "🟠", vert: "🟢" };
  const rep = (cle, v) => { d.reponses = { ...(d.reponses || {}), [cle]: v }; enregistrer(d); rendreSynthese(); };
  return h("div", { class: "carte", id: "missions" }, h("h2", {}, "Vos missions, calculées une par une"),
    h("p", { class: "petit" }, "Pour chaque mission, je refais le calcul avec les heures et le taux écrits sur chaque ligne de vos fiches (aucune IA). Un taux qui change d'une mission à l'autre, ou en cours de mission, est normal."),
    h("ol", { class: "missions" }, ms.map((m) => h("li", { class: "mission " + m.etat },
      h("p", { class: "m-meta" }, `${m.nbFiches ?? m.blocs.length} fiche${m.blocs.length > 1 ? "s" : ""} · ${m.periodes.map(moisLong).join(", ")}${m.tauxDistincts.length > 1 ? " · taux : " + m.tauxDistincts.map((x) => x.toFixed(2).replace(".", ",") + " €").join(" puis ") : ""}`),
      h("p", { class: "m-resume" }, h("span", { "aria-hidden": "true" }, (ICON[m.etat] || "🟢") + " "), m.resume),
      m.verifs.length ? h("ul", { class: "m-verifs" }, m.verifs.map((v) => h("li", { class: v.etat }, h("span", { "aria-hidden": "true" }, v.etat === "rouge" ? "🔴 " : "🟠 "), v.titre, v.montantC ? h("b", {}, ` · ${v.certain ? "" : "à vérifier : "}${eurC(v.montantC)}`) : null,
        v.source ? [" ", lienRegle()] : null))) : null,
      m.questions.length ? h("div", { class: "m-question" }, h("p", {}, h("b", {}, "Il me manque une information pour trancher : "), "la mission est-elle terminée normalement ?"),
        h("button", { class: "b", type: "button", onclick: () => rep(m.cle, "finie") }, "Oui, terminée, sans exception"),
        h("button", { class: "b", type: "button", onclick: () => rep(m.cle, "continue") }, "Elle continue"),
        h("button", { class: "b", type: "button", onclick: () => rep(m.cle, "exception") }, "J'ai quitté, refusé un CDI, faute grave ou saisonnier"),
        h("p", { class: "petit" }, "Votre réponse reste sur ce téléphone.")) : null,
      m.reponse ? h("p", { class: "petit" }, "Votre réponse : " + ({ finie: "mission terminée, sans exception", continue: "la mission continue", exception: "une exception s'applique" }[m.reponse] || ""), " ", h("button", { class: "b", type: "button", onclick: () => rep(m.cle, null) }, "Effacer")) : null,
      h("details", {}, h("summary", {}, "Voir le calcul"), h("table", { class: "lignes" }, h("tbody", {}, m.calcul.map((l) => h("tr", { class: l.niveau || "" }, h("th", { scope: "row" }, l.texte), h("td", {}, l.montantC != null ? eurC(l.montantC) : ""))))), h("p", { class: "petit" }, "Tolérance d'arrondi : 3 €. Le titre en haut ne compte que les 🔴.")),
    ))));
}
function carteExplication(p) {
  const e = expliquerMois(p, d.fiches, derniereSynthese?.missions || [], derniereSynthese?.anomalies || []);
  if (!e) return null;
  return h("div", { class: "explic" }, h("h4", {}, `Ce mois-ci, en clair`),
    h("p", { class: "ex-debut" }, e.intro), h("ul", { class: "ex-missions" }, e.phrasesMissions.map((x) => h("li", {}, x + "."))), ...e.phrases.slice(1).map((t, i) => h("p", { class: "ex-p " + (i === 2 ? "ex-manque" : "") }, t)),
    h("details", {}, h("summary", {}, "Voir le détail"), ...e.detail.map((x) => h("div", { class: "ex-m" }, h("h5", {}, x.titre), h("table", { class: "lignes" }, h("tbody", {}, x.lignes.map((l) => h("tr", {}, h("th", { scope: "row" }, l.texte), h("td", {}, eurC(l.montantC))))))), ),
      h("table", { class: "lignes ex-tot" }, h("tbody", {}, e.totaux.map((l) => h("tr", {}, h("th", { scope: "row" }, l.texte), h("td", {}, eurC(l.montantC))))))));
}
const ICO = { rouge: "🔴", orange: "🟠", relire: "🟠", info: "ℹ️" };
const NOM_CHAMP = { taux_horaire: "Taux horaire (€ par heure)", heures_base: "Heures du mois", salaire_base: "Salaire de base (€)", brut: "Brut (€)" };
/** Correction en un geste : la valeur lue est remplacée (ou confirmée) et tout est recalculé ; la fiche n'est plus « à relire » pour ce champ. */
function corrigerChamp(ficheId, champ, valeur) {
  const f = d.fiches.find((x) => x.id === ficheId); if (!f) return;
  if (valeur !== null) f.fiche[champ] = valeur;
  f.fiche.confirme = [...new Set([...(Array.isArray(f.fiche.confirme) ? f.fiche.confirme : []), champ])];
  f.corrige = [...new Set([...(f.corrige || []), champ])];
  enregistrer(d); rendreSynthese();
}
function formRelire(a) {
  const f = d.fiches.find((x) => x.id === a.ficheId); if (!f || !a.champ) return null;
  const champ = a.champ, id = "rel-" + a.ficheId.slice(0, 8) + "-" + champ;
  const saisie = h("input", { id, type: "text", inputmode: "decimal", autocomplete: "off", value: a.valeur != null ? String(a.valeur).replace(".", ",") : "" });
  return h("form", { class: "relire-f", onsubmit: (ev) => { ev.preventDefault(); const x = num(saisie.value); if (!(x >= 0)) { saisie.setAttribute("aria-invalid", "true"); return; } corrigerChamp(a.ficheId, champ, x); } },
    h("label", { for: id }, "Ce qui est écrit sur la fiche : ", NOM_CHAMP[champ] || champ),
    h("span", { class: "relire-l" }, saisie, h("button", { class: "b", type: "submit" }, "Corriger")),
    h("button", { class: "b", type: "button", onclick: () => corrigerChamp(a.ficheId, champ, null) }, "C'est bien ça"));
}
function carteAno(a) {
  const e = a.etat || a.niveau;
  return h("li", { class: "ano " + a.niveau + (a.etat === "relire" ? " relire" : "") },
    h("p", { class: "ano-t" }, h("span", { class: "ico", "aria-hidden": "true" }, ICO[e] || "ℹ️"), h("span", {}, a.titre)),
    h("p", { class: "ano-m" }, a.mois ? moisLong(a.mois) : "", a.employeur ? ` · ${a.employeur}` : "", a.montantC ? h("b", {}, ` · ${a.certain ? "" : "à vérifier : "}${eur(a.montantC)}`) : null),
    a.code === "a_relire" ? formRelire(a) : null,
    a.source ? h("p", { class: "ano-r" }, lienRegle()) : null);
}
function ligneTicket(l, extraClass = "") {
  const etat = l.etat === "rouge" ? "🔴" : l.etat === "orange" ? "🟠" : "✓";
  const mt = l.montantTexte || (l.montantC != null ? eurC(l.montantC) : "");
  return h("li", { class: "ticket-li" + (extraClass ? " " + extraClass : "") },
    h("button", { type: "button", class: "ticket-l " + (l.etat || "ok"), "aria-expanded": "false",
      "aria-label": `${l.texte || l.nom || ""}, ${mt}, ${l.etat === "rouge" ? "ne colle pas" : l.etat === "orange" ? "à vérifier" : "colle au recalcul"}. Appuyez pour l'explication.`,
      onclick: (ev) => { const b = ev.currentTarget; const o = b.getAttribute("aria-expanded") === "true"; b.setAttribute("aria-expanded", String(!o)); const p = b.parentElement.querySelector(".ticket-expl"); if (p) p.hidden = o; } },
      h("span", { class: "ticket-etat", "aria-hidden": "true" }, etat),
      h("span", { class: "ticket-txt" }, l.nom || l.texte || "", l.detail ? h("small", { class: "ticket-q" }, l.detail) : null),
      h("span", { class: "ticket-mt" }, mt)),
    h("p", { class: "ticket-expl", hidden: true }, l.explication || ""));
}
function carteTicket(t) {
  if (!t) return null;
  const ls = (arr, cls) => h("ul", { class: "ticket-ls" }, arr.map((l) => ligneTicket(l, cls)));
  const parts = [];
  for (const m of t.missions) {
    if (t.missions.length > 1 || m.titre) parts.push(h("p", { class: "ticket-mission" }, m.titre));
    if (m.dates) parts.push(h("p", { class: "ticket-dates" }, m.dates));
    parts.push(ls(m.lignes));
  }
  if (t.brutC != null) parts.push(h("hr", { class: "ticket-sep", "aria-hidden": "true" }), ls([{ texte: "TOTAL BRUT", montantC: t.brutC, etat: t.brutEtat, explication: t.brutExpl }], "ticket-tot"));
  if (t.retenues.length) {
    parts.push(h("p", { class: "ticket-sec" }, "Ce qu'on vous retire"));
    parts.push(ls(t.retenues.map((r) => ({ texte: r.nom, montantC: r.montantC, etat: r.etat, explication: r.explication, montantTexte: (r.cat === "reduction" && r.montantC > 0 ? "+" : "") + eurC(r.montantC) }))));
  }
  if (t.netAvantC != null && t.netAvantAffiche) parts.push(ls([{ texte: "Net avant impôt", montantC: t.netAvantC, etat: "ok", explication: "Net avant impôt, imprimé sur la fiche (brut moins les cotisations)." }], "ticket-tot"));
  if (t.impot) parts.push(ls([t.impot].map((r) => ({ texte: r.nom, montantC: r.montantC, etat: r.etat, explication: r.explication }))));
  if (t.nonSoumis.length) {
    parts.push(h("p", { class: "ticket-sec" }, "En plus, non soumis aux cotisations"));
    parts.push(ls(t.nonSoumis, "ticket-ns"));
  }
  if (t.acompteC) parts.push(ls([{ texte: "Acompte déjà versé", montantC: -t.acompteC, etat: "ok", explication: "Acompte déjà versé : retiré du net de ce mois, comme sur la fiche." }]));
  if (t.netC != null) {
    parts.push(h("hr", { class: "ticket-sep", "aria-hidden": "true" }));
    parts.push(ls([{ texte: "NET À PAYER", montantC: t.netC, etat: t.netEtat, explication: t.netExpl }], "ticket-tot ticket-net"));
  }
  return h("article", { class: "ticket", "aria-label": "Ticket de paie" + (t.periode ? " — " + t.periode : "") },
    h("h3", { class: "ticket-h" }, "Ticket de paie"),
    h("p", { class: "ticket-meta" }, [t.employeur, t.periode, t.ref ? "n° " + t.ref : ""].filter(Boolean).join(" · ") || t.titre),
    h("p", { class: "ticket-meta" }, "Touchez une ligne pour l'explication."),
    ...parts);
}
function ticketsDuMois(p) {
  const items = d.fiches.filter((f) => f.fiche.annee && `${f.fiche.annee}-${pad(f.fiche.mois)}` === p);
  const tickets = items.map((it) => carteTicket(faireTicket(it, derniereSynthese?.missions || []))).filter(Boolean);
  if (!tickets.length) return null;
  return h("div", { class: "tickets" }, ...tickets);
}
function detailMois(p) {
  const s = derniereSynthese; if (!s) return;
  const as = s.anomalies.filter((a) => a.mois === p); const nb = d.fiches.filter((f) => f.fiche.annee && `${f.fiche.annee}-${pad(f.fiche.mois)}` === p).length;
  $("#detail-mois").replaceChildren(h("h3", {}, `${moisLong(p)} · ${nb} fiche${nb > 1 ? "s" : ""}`), ticketsDuMois(p), carteExplication(p), as.length ? h("ol", { class: "anos" }, as.map(carteAno)) : h("p", {}, "Rien à signaler ce mois-là."));
}


// ---------------------------------------------------------------- COMPTE CHIFFRÉ (aperçu)
const ICON_VERDICT = { vert: "🟢", orange: "🟠", rouge: "🔴" };
const NOM_VERDICT = { vert: "rien à signaler", orange: "à vérifier", rouge: "il manque peut-être de l'argent" };
/** Couleur d'une fiche : 🔴 si un écart sûr la touche, 🟠 si un point est à vérifier, sinon 🟢. */
function verdictFiche(s, id) {
  const as = (s?.anomalies || []).filter((a) => a.ficheId === id && a.niveau !== "info");
  return as.some((a) => a.etat === "rouge" || (a.certain && a.montantC)) ? "rouge" : as.length ? "orange" : "vert";
}
const verdicts = () => { const s = derniereSynthese || (d.fiches.length ? synthese(d.fiches, { contrat: d.contrat, jours: jours(), reponses: d.reponses || {} }) : null); return Object.fromEntries(d.fiches.map((f) => [f.id, verdictFiche(s, f.id)])); };
let minuterie = null, envoiEnCours = false, cleMontree = null;
function planifierEnvoi() { if (!compte.connecte()) return; clearTimeout(minuterie); minuterie = setTimeout(envoyerMaintenant, 600); }
async function envoyerMaintenant() {
  if (!compte.connecte() || envoiEnCours) return; envoiEnCours = true;
  try { const r = await compte.envoyer(d, verdicts()); if (r.envoyes || r.retires) infoCompte(`🔒 Enregistré, chiffré : ${r.envoyes} élément${r.envoyes > 1 ? "s" : ""} envoyé${r.envoyes > 1 ? "s" : ""}${r.retires ? `, ${r.retires} retiré${r.retires > 1 ? "s" : ""}` : ""}.`); else if (!messageCompte) infoCompte("🔒 À jour."); }
  catch (e) { infoCompte(e.message === "session" ? "Session expirée : rouvrez votre compte avec votre clé." : "Pas de connexion : vos données restent sur ce téléphone, j'essaierai plus tard."); }
  finally { envoiEnCours = false; rendreCompte(); }
}
let messageCompte = "";
const infoCompte = (t) => { messageCompte = t; const e = $("#compte-info"); if (e) e.textContent = t; };
function telecharger(nom, texte) { const url = URL.createObjectURL(new Blob([texte], { type: "text/plain;charset=utf-8" })); const a = h("a", { href: url, download: nom }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); }
function imprimerTexte(t) { const P = $("#releve-imprime"); P.replaceChildren(h("pre", {}, t)); P.hidden = false; window.print(); setTimeout(() => (P.hidden = true), 500); }
function blocCle(cle) {
  return h("div", { class: "kit" },
    h("p", {}, h("b", {}, "Votre clé de récupération")),
    h("p", { class: "kit-cle", id: "kit-cle" }, cle),
    h("p", {}, "C'est la seule façon de rouvrir votre compte sur un autre téléphone. Elle déchiffre vos fiches : personne d'autre ne l'a, pas même Paie Juste."),
    h("p", { class: "kit-alerte" }, "⚠️ Si vous la perdez et changez de téléphone, vos données en ligne sont perdues pour toujours : personne ne peut les déchiffrer. Gardez-la comme un double de clé."),
    h("div", { class: "ligne" },
      h("button", { class: "b", type: "button", onclick: () => imprimerTexte(compte.kitTexte(cle)) }, "Imprimer le kit"),
      h("button", { class: "b", type: "button", onclick: () => telecharger("paie-juste-kit-de-recuperation.txt", compte.kitTexte(cle)) }, "Enregistrer le kit (fichier)"),
      h("button", { class: "b", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(cle); infoCompte("Clé copiée."); } catch {} } }, "Copier")));
}
function rendreCompte() {
  const C = $("#compte"); if (!C) return;
  const e = compte.etatLocal();
  const pourquoi = h("details", {}, h("summary", {}, "Comment c'est protégé ?"),
    h("p", {}, "Tout est chiffré sur votre téléphone avant de partir, avec une clé que seul votre téléphone connaît. Le serveur ne garde qu'un texte illisible : ni montants, ni noms, ni matricule, pas même la liste de vos mois. Personne ne peut le lire, nous compris."),
    h("p", {}, "Votre clé de récupération rouvre le compte ailleurs. Si vous la perdez, personne ne peut récupérer vos données en ligne (c'est le prix d'une vraie confidentialité). Ce qui est sur ce téléphone, lui, reste là."),
    h("p", {}, "Sans compte, rien ne change : tout reste sur ce téléphone, comme avant."));
  if (!e) {
    const saisie = h("input", { id: "compte-cle", type: "text", autocomplete: "off", autocapitalize: "characters", spellcheck: "false", placeholder: "PJ1-…" });
    C.replaceChildren(h("h2", { id: "t-compte" }, "Mon compte (facultatif)"),
      h("p", {}, "Retrouvez vos fiches et leurs résultats en couleur sur tous vos appareils. Tout est chiffré sur ce téléphone : personne d'autre ne peut les lire."),
      h("button", { class: "b", type: "button", id: "b-creer-compte", onclick: async (ev) => { ev.currentTarget.disabled = true; infoCompte("Création du compte…"); try { cleMontree = await compte.creerCompte(); rendreCompte(); await envoyerMaintenant(); } catch (x) { infoCompte(x.message === "trop_de_demandes" ? "Trop d'essais, réessayez dans une minute." : "Impossible de créer le compte pour l'instant (connexion ?)."); ev.target.disabled = false; } } }, "Créer mon compte chiffré"),
      h("details", { id: "compte-ouvrir" }, h("summary", {}, "J'ai déjà un compte"),
        h("form", { class: "cle-f", onsubmit: async (ev) => { ev.preventDefault(); infoCompte("Ouverture…"); try { await compte.seConnecter(saisie.value); const r = await compte.recuperer(d); enregistrer(d); const msg = `🔒 Compte ouvert : ${r.ajoutees} fiche${r.ajoutees > 1 ? "s" : ""} retrouvée${r.ajoutees > 1 ? "s" : ""}, déchiffrée${r.ajoutees > 1 ? "s" : ""} sur ce téléphone.`; infoCompte(msg); rendreSynthese(); rendreCompte(); await envoyerMaintenant(); infoCompte(msg); } catch (x) { infoCompte(x.message === "cle_mal_recopiee" ? "Cette clé semble mal recopiée (une lettre ou un chiffre)." : x.message === "trop_de_demandes" ? "Trop d'essais, réessayez dans une minute." : "Clé inconnue, ou pas de connexion."); } } },
          h("label", { for: "compte-cle" }, "Votre clé de récupération (PJ1-…)"), h("span", { class: "relire-l" }, saisie, h("button", { class: "b", type: "submit", id: "b-ouvrir-compte" }, "Ouvrir")))),
      pourquoi, h("p", { class: "info", id: "compte-info", role: "status", "aria-live": "polite" }, messageCompte));
    return;
  }
  const n = Object.keys(e.envoyes || {}).filter(Boolean).length;
  C.replaceChildren(...[h("h2", { id: "t-compte" }, "🔒 Mon compte chiffré"),
    h("p", {}, `${d.fiches.length} fiche${d.fiches.length > 1 ? "s" : ""} sur ce téléphone · ${Math.max(0, n - 1)} gardée${n > 2 ? "s" : ""} en ligne, chiffrée${n > 2 ? "s" : ""}, chacune avec son résultat en couleur.`),
    cleMontree ? blocCle(cleMontree) : null,
    cleMontree ? h("button", { class: "b", type: "button", onclick: () => { cleMontree = null; rendreCompte(); } }, "J'ai gardé ma clé") : null,
    h("div", { class: "ligne" },
      h("button", { class: "b", type: "button", id: "b-sync", onclick: async () => { try { await compte.recuperer(d); enregistrer(d); rendreSynthese(); } catch {} await envoyerMaintenant(); } }, "Synchroniser"),
      cleMontree ? null : h("button", { class: "b", type: "button", onclick: () => { cleMontree = e.cle; rendreCompte(); } }, "Revoir ma clé de récupération")),
    pourquoi,
    h("div", { class: "ligne" },
      h("button", { class: "b", type: "button", id: "b-deco", onclick: async () => { await compte.seDeconnecter(); cleMontree = null; rendreCompte(); infoCompte("Déconnecté de ce téléphone. Vos fiches restent ici et dans votre compte."); } }, "Me déconnecter de ce téléphone"),
      h("button", { class: "b danger", type: "button", id: "b-suppr-compte", onclick: async () => { if (!confirm("Supprimer votre compte et TOUTES ses données en ligne ? Ce téléphone garde sa copie locale. Impossible d'annuler.")) return; try { await compte.supprimerCompte(); cleMontree = null; rendreCompte(); infoCompte("Compte supprimé : plus rien n'est gardé en ligne."); } catch { infoCompte("Suppression impossible pour l'instant (connexion ?)."); } } }, "Supprimer mon compte")),
    h("p", { class: "info", id: "compte-info", role: "status", "aria-live": "polite" }, messageCompte)].filter(Boolean));
}

// ---------------------------------------------------------------- CONTRAT
let typeContrat = null;
for (const b of $$("[data-type]")) b.addEventListener("click", () => { typeContrat = b.dataset.type; for (const x of $$("[data-type]")) x.setAttribute("aria-pressed", String(x === b)); });
for (const b of $$("[data-hebdo]")) b.addEventListener("click", () => { const v = b.dataset.hebdo; for (const x of $$("[data-hebdo]")) x.setAttribute("aria-pressed", String(x === b)); $("#c-hebdo").hidden = v !== "autre"; if (v !== "autre") $("#c-hebdo").value = v; else $("#c-hebdo").focus(); });
function remplirContrat(c) {
  if (!c) return;
  if (c.type) { typeContrat = c.type; for (const x of $$("[data-type]")) x.setAttribute("aria-pressed", String(x.dataset.type === c.type)); }
  if (c.taux) $("#c-taux").value = Number(c.taux).toFixed(2).replace(".", ",");
  if (c.hebdo) { $("#c-hebdo").value = String(c.hebdo).replace(".", ","); const p = $$("[data-hebdo]").find((x) => x.dataset.hebdo === String(c.hebdo)); for (const x of $$("[data-hebdo]")) x.setAttribute("aria-pressed", String(x === (p || $('[data-hebdo="autre"]')))); $("#c-hebdo").hidden = !!p; }
  if (c.debut) $("#c-debut").value = c.debut; if (c.fin) $("#c-fin").value = c.fin;
  if (c.convention) $("#c-conv").value = c.convention; if (c.employeur) $("#c-emp").value = c.employeur;
}
function rendreContrat() { remplirContrat(d.contrat); if (d.contrat) info("#contrat-info", `Contrat enregistré sur ce téléphone${d.contrat.taux ? ` : ${Number(d.contrat.taux).toFixed(2).replace(".", ",")} € de l'heure` : ""}${d.contrat.hebdo ? `, ${String(d.contrat.hebdo).replace(".", ",")} h par semaine` : ""}.`); }
$("#form-contrat").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const taux = $("#c-taux").value.trim() ? num($("#c-taux").value) : null, hebdo = $("#c-hebdo").value.trim() ? num($("#c-hebdo").value) : null;
  if (taux !== null && !(taux > 0 && taux < 1000)) { info("#contrat-info", "Le taux horaire doit être un nombre, par exemple 13,80."); $("#c-taux").focus(); return; }
  if (hebdo !== null && !(hebdo > 0 && hebdo <= 48)) { info("#contrat-info", "Les heures par semaine doivent être entre 1 et 48."); return; }
  d.contrat = { type: typeContrat || "cdi", taux, hebdo, debut: $("#c-debut").value || null, fin: $("#c-fin").value || null, convention: $("#c-conv").value.trim().slice(0, 120) || null, employeur: $("#c-emp").value.trim().slice(0, 80) || null };
  enregistrer(d); info("#contrat-info", "✓ Contrat enregistré sur ce téléphone. Vos fiches sont maintenant comparées à la loi ET à votre contrat.");
});
$("#f-contrat").addEventListener("change", async (ev) => {
  const f = ev.target.files[0]; ev.target.value = ""; if (!f) return;
  info("#contrat-info", "Je lis votre contrat…");
  try {
    if (/pdf/.test(f.type) || /\.pdf$/i.test(f.name)) {
      const pages = await decouper([f]); const texte = pages.map((p) => p.texte || "").join("\n");
      if (texte.replace(/\s/g, "").length < 60) { info("#contrat-info", "Ce PDF est une image scannée : prenez-le plutôt en photo, ou répondez aux 5 questions."); return; }
      const o = parseContrat(texte); const v = (k) => o[k]?.value ?? null;
      remplirContrat({ type: v("type"), taux: v("taux"), hebdo: v("hebdo"), debut: v("dateDebut"), fin: v("dateFin"), convention: v("convention"), employeur: (v("employeur") || "").replace(/^\s*(employeur|soci[ée]t[ée])\s*:?\s*/i, "") || null });
    } else {
      const blob = await jpegReduit(f);
      const u = new Uint8Array(await blob.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
      const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "image/jpeg", image: btoa(s), document: "contrat" }) });
      if (r.status === 429) { info("#contrat-info", "La lecture des photos a atteint sa limite du jour. Répondez aux 5 questions, ou réessayez demain."); return; }
      const j = await r.json(); if (!j.ok) throw new Error(j.erreur);
      const c = j.contrat; remplirContrat({ type: c.type_contrat, taux: c.taux_horaire, hebdo: c.heures_hebdo, debut: c.date_debut, fin: c.date_fin, convention: c.convention });
    }
    info("#contrat-info", "J'ai rempli ce que j'ai trouvé. Vérifiez chaque case, puis touchez « Enregistrer mon contrat ».");
  } catch { info("#contrat-info", "Je n'ai pas pu lire ce document. Répondez aux 5 questions ci-dessous."); }
});

// ---------------------------------------------------------------- RÉCLAMER
let lettreChoisie = "polie";
for (const b of $$("[data-l]")) b.addEventListener("click", () => { lettreChoisie = b.dataset.l; rendreReclamer(); });
function rendreReclamer() {
  const s = d.fiches.length ? synthese(d.fiches, { contrat: d.contrat, jours: jours(), reponses: d.reponses || {} }) : null;
  $("#rec-total").replaceChildren(h("p", {}, "À réclamer (estimation)"), h("p", { class: "montant rouge-t" }, eur(s?.total.certainC || 0)), h("p", { class: "petit" }, s ? `${s.anomalies.filter((a) => a.certain && a.montantC).length} points sur ${s.nbFiches} fiches` : "Ajoutez vos fiches dans « Mes fiches »."));
  for (const b of $$("[data-l]")) b.setAttribute("aria-pressed", String(b.dataset.l === lettreChoisie));
  $("#lettre").value = lettre(lettreChoisie, s);
}
function lignesAnos(s) {
  if (!s) return "- (ajoutez vos fiches dans « Mes fiches »)";
  const as = s.anomalies.filter((a) => a.certain && a.montantC && !a.prescrit);
  const parEmp = new Map(); for (const a of as) { const k = a.employeur || "Employeur"; if (!parEmp.has(k)) parEmp.set(k, []); parEmp.get(k).push(a); }
  return [...parEmp.entries()].map(([emp, l]) => `${emp} :\n` + l.sort((x, y) => String(x.mois).localeCompare(String(y.mois))).map((a) => `- ${moisLong(a.mois)} : ${a.titre}, environ ${eur(a.montantC)} brut`).join("\n")).join("\n\n");
}
function lettre(t, s) {
  const date = new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  const tete = `[Prénom NOM]\n[Adresse]\n\n[Nom de l'employeur ou de l'agence]\n[Adresse]\n\n[Ville], le ${date}\n\n`;
  const total = eur(s?.total.certainC || 0);
  if (t === "polie") return tete + `Objet : demande de régularisation de salaire\n\nMadame, Monsieur,\n\nEn vérifiant mes fiches de paie, j'ai relevé les écarts suivants :\n\n${lignesAnos(s)}\n\nTotal estimé : ${total} brut.\n\nPouvez-vous vérifier ces points et régulariser sur ma prochaine paie, ou m'expliquer le calcul si je me trompe ? Je joins mon relevé d'heures.\n\n(Envoyez une lettre par employeur : gardez seulement les lignes qui le concernent.)\n\nJe vous remercie par avance.\n\nCordialement,\n[Signature]`;
  if (t === "ferme") return tete + `Objet : mise en demeure de payer des salaires dus\nLettre recommandée avec accusé de réception\n\nMadame, Monsieur,\n\nMalgré ma demande du [date], les sommes suivantes ne m'ont pas été payées :\n\n${lignesAnos(s)}\n\nTotal estimé : ${total} brut.\n\nJe vous mets en demeure de me les verser sous 15 jours. Sans réponse, je saisirai le conseil de prud'hommes (par requête au greffe). Je rappelle qu'un salaire impayé peut être réclamé pendant 3 ans (Code du travail, article L3245-1).\n\nCordialement,\n[Signature]`;
  if (t === "rgpd") return tete + `Objet : demande d'accès à mes données personnelles (article 15 du RGPD)\n\nMadame, Monsieur,\n\nJe vous demande une copie des données qui me concernent, en particulier :\n- les relevés de mes horaires (badgeuse, plannings, feuilles d'heures) ;\n- mes bulletins de paie et le détail du calcul des heures supplémentaires ;\n- mon contrat et ses avenants.\n\nVous avez un mois pour répondre (article 12 du RGPD).\n\nCordialement,\n[Signature]`;
  return releveTexte();
}
function releveTexte() {
  const J = jours(); if (!J.length) return "Aucun pointage pour l'instant. Pointez vos journées dans « Aujourd'hui » : le relevé se remplit tout seul.";
  const hebdo = d.contrat?.hebdo || 35;
  const S = semaines(J, hebdo);
  const lignes = J.map((j) => `${j.jour}  ${j.debut ? `${j.debut} → ${j.fin}${j.pauseMin ? ` (pause ${fmtH(j.pauseMin)})` : ""}` : "durée notée      "}  ${fmtH(j.minutes)}${j.nuitMin ? `  nuit ${fmtH(j.nuitMin)}` : ""}${j.dimanche ? "  dimanche" : ""}`);
  const sem = S.map((s) => `Semaine du ${s.lundi} : ${fmtH(s.minutes)}${s.hs25 + s.hs50 ? ` — heures sup : ${fmtH(s.hs25)} à +25 %, ${fmtH(s.hs50)} à +50 %` : ""}`);
  const tete = d.journal.length ? d.journal[d.journal.length - 1].hash : "";
  return `RELEVÉ D'HEURES — tenu au jour le jour sur mon téléphone (Paie Juste)\n\n${lignes.join("\n")}\n\n${sem.join("\n")}\n\nScellement : chaque saisie porte l'empreinte SHA-256 de la précédente (${d.journal.length} saisies, corrections comprises).\nEmpreinte finale : ${tete.match(/.{1,8}/g)?.join(" ") || "-"}\nUne modification après coup change l'empreinte : le relevé exporté peut être vérifié dans l'appli.\n\n${SOURCES.preuve.t}`;
}
$("#b-copier").addEventListener("click", async () => { try { await navigator.clipboard.writeText($("#lettre").value); info("#donnees-info", "Courrier copié."); } catch { $("#lettre").select(); } });
$("#b-imprimer").addEventListener("click", () => { const P = $("#releve-imprime"); P.replaceChildren(h("pre", {}, $("#lettre").value)); P.hidden = false; window.print(); setTimeout(() => (P.hidden = true), 500); });
$("#b-export").addEventListener("click", () => { const url = URL.createObjectURL(new Blob([exporter(d)], { type: "application/json" })); const a = h("a", { href: url, download: `paie-juste-sauvegarde-${jourLocal()}.json` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); info("#donnees-info", "Sauvegarde créée. Gardez ce fichier en lieu sûr : il contient vos données."); });
$("#f-import").addEventListener("change", async (ev) => {
  const f = ev.target.files[0]; ev.target.value = ""; if (!f) return;
  try { const { d: n, verification } = await importer(await f.text()); if (!verification.ok && !confirm("Attention : ce fichier a été modifié après coup (scellement rompu). Le restaurer quand même ?")) return; d = n; enregistrer(d); info("#donnees-info", verification.ok ? `✓ Restauré. ${d.journal.length} saisies, scellement intact.` : "Restauré, mais le scellement est rompu."); }
  catch { info("#donnees-info", "Ce fichier n'est pas une sauvegarde Paie Juste."); }
});
$("#b-effacer").addEventListener("click", () => { if (!confirm("Tout effacer de ce téléphone ? Pointages, contrat et fiches. Faites d'abord une sauvegarde si besoin.")) return; toutEffacer(); d = charger(); info("#donnees-info", "Tout est effacé de ce téléphone."); rendreJour(); });

function info(sel, t) { $(sel).textContent = t; }

// ---------------------------------------------------------------- démarrage
window.PJ3 = { etat: () => d, synthese: () => synthese(d.fiches, { contrat: d.contrat, jours: jours(), reponses: d.reponses || {} }), recharger: () => { d = charger(); }, ticket: (f) => faireTicket(f, synthese(d.fiches, { contrat: d.contrat, jours: jours(), reponses: d.reponses || {} }).missions) };
const depart = ["jour", "fiches", "contrat", "reclamer"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "jour";
montrer(depart);
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("/sw.js").catch(() => {});
