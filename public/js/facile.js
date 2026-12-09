// Paie Juste — mode facile. Une action par écran, voix + couleur + forme + icône. Le calcul est fait par le moteur testé.
import { analyserFiche } from "./fiche.js";
import { T, LANGUES, AIDANT_FR } from "./facile-textes.js";

const API = "https://paie-juste-lecture.lasto.workers.dev/lire";
const $app = document.getElementById("app");
const $ecouter = document.getElementById("ecouter");
const $retour = document.getElementById("retour");
const $annonce = document.getElementById("annonce");

const ICO = {
  photo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8a2 2 0 012-2h2l2-2h6l2 2h2a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><circle cx="12" cy="13" r="4"/></svg>',
  image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>',
  question: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.5-4.5"/></svg>',
  oui: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5"/></svg>',
  non: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  attention: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>',
  stop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2h8l6 6v8l-6 6H8l-6-6V8z"/><path d="M12 7v6M12 16.5v.5"/></svg>',
  rond: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M7 12.5l3.5 3.5L17 9"/></svg>',
  lettre: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
  micro: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v4"/></svg>',
  haut: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 010 7M19 5a10 10 0 010 14"/></svg>',
  partager: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>',
  copier: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 012-2h10"/></svg>',
  imprimer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
  cadenas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/></svg>',
  personne: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="7" r="4"/><path d="M2 21v-2a5 5 0 015-5h4a5 5 0 015 5v2M16 3.1a4 4 0 010 7.8M22 21v-2a5 5 0 00-3-4.6"/></svg>',
};

// ---------------- état ----------------
const S = { lang: "fr", aidant: false, fiche: {}, doutes: [], rep: {}, photoUrl: null, file: [], i: 0, pile: [], voixActive: false, res: null, mode: "photo" };
const t = () => (S.aidant && S.lang === "fr" ? { ...T.fr, ...AIDANT_FR } : T[S.lang]);
const L = () => LANGUES[S.lang];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const eur = (v) => new Intl.NumberFormat(L().loc, { style: "currency", currency: "EUR", minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(v);
const eurC = (c) => eur(Math.round(c) / 100);
const nb = (v) => new Intl.NumberFormat(L().loc, { maximumFractionDigits: 2 }).format(v);
const moisNom = (a, m) => new Intl.DateTimeFormat(L().loc, { month: "long", year: "numeric" }).format(new Date(a, m - 1, 15));
const rtl = () => L().dir === "rtl";

// ---------------- voix (synthèse) ----------------
let texteVoix = "";
const synth = window.speechSynthesis;
function voixPour(lang) {
  if (!synth) return null;
  const vs = synth.getVoices();
  return vs.find((v) => v.lang.replace("_", "-").toLowerCase() === lang.toLowerCase()) || vs.find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2))) || null;
}
function dire(texte, { force = false } = {}) {
  texteVoix = texte;
  $annonce.textContent = texte;
  if (!synth || (!S.voixActive && !force)) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(texte);
  u.lang = L().voix; u.rate = 0.85; u.pitch = 1;
  const v = voixPour(L().voix); if (v) u.voice = v;
  u.onstart = () => $ecouter.setAttribute("aria-pressed", "true");
  u.onend = u.onerror = () => $ecouter.setAttribute("aria-pressed", "false");
  synth.speak(u);
}
$ecouter.addEventListener("click", () => {
  if (synth && synth.speaking) { synth.cancel(); $ecouter.setAttribute("aria-pressed", "false"); return; }
  S.voixActive = true; dire(texteVoix, { force: true });
});
$retour.addEventListener("click", () => { const f = S.pile.pop(); if (f) f(true); else accueil(); });

// ---------------- sons et vibrations (jamais seuls : toujours avec texte, icône et voix) ----------------
function signal(niveau) {
  try {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const ctx = new A(); const notes = { vert: [523, 659, 784], orange: [587, 440], rouge: [220, 220, 220] }[niveau]; const d = niveau === "rouge" ? 0.22 : 0.18;
    notes.forEach((f, k) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = niveau === "vert" ? "sine" : "triangle"; o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      const t0 = ctx.currentTime + k * (d + 0.08); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d); o.start(t0); o.stop(t0 + d + 0.02); });
  } catch {}
  if (navigator.vibrate) navigator.vibrate({ vert: [90], orange: [160, 100, 160], rouge: [300, 120, 300, 120, 300] }[niveau]);
}

// ---------------- reconnaissance vocale (si le téléphone la propose) ----------------
const Reco = window.SpeechRecognition || window.webkitSpeechRecognition;
function ecouter(surTexte) {
  if (!Reco) { dire(t().micIndispo, { force: true }); return; }
  const r = new Reco(); r.lang = L().voix; r.interimResults = false; r.maxAlternatives = 3;
  $annonce.textContent = t().ecoute;
  r.onresult = (e) => surTexte([...e.results[0]].map((a) => a.transcript));
  r.onerror = () => dire(t().micIndispo, { force: true });
  try { r.start(); } catch {}
}
export function lireNombre(txt) {
  let s = String(txt).toLowerCase().replace(/\s*(virgule|coma|comma|point|فاصلة)\s*/g, ",").replace(/[€$]|euros?|heures?|horas?|hours?/g, "");
  s = s.replace(/(\d)[\s\u202f\u00a0](?=\d{3}\b)/g, "$1").replace(/\s+/g, "");
  const m = s.match(/\d+(?:[.,]\d+)?/); if (!m) return null;
  const v = Number(m[0].replace(",", ".")); return Number.isFinite(v) ? v : null;
}
export function lireOuiNon(alts) {
  const s = alts.join(" ").toLowerCase();
  const mot = (liste) => new RegExp(`(^|[^\\p{L}])(${liste})(?=[^\\p{L}]|$)`, "u").test(s);
  if (mot("non|no|nope|لا")) return false;
  if (mot("oui|ouais|yes|yeah|si|sí|vale|نعم|ايه|إيه")) return true;
  return null;
}

// ---------------- rendu ----------------
function etape(n, couleur, icone, titre) {
  return `<div class="etape ${couleur}"><span class="forme">${ICO[icone]}</span><span class="txt"><b>${esc(t().etape(n))}</b>${esc(titre)}</span></div>`;
}
function afficher(html, voix, { focus = "h1" } = {}) {
  if (synth) synth.cancel();
  $app.innerHTML = html;
  $retour.hidden = S.pile.length === 0;
  const h = $app.querySelector(focus); if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
  window.scrollTo(0, 0);
  dire(voix);
}
function appliquerLangue() {
  document.documentElement.lang = S.lang; document.documentElement.dir = L().dir;
  $ecouter.querySelector("span").textContent = t().reecouter; $retour.querySelector("span").textContent = t().retour;
}

// 1) accueil
function accueil() {
  S.pile = []; S.fiche = {}; S.doutes = []; S.rep = {}; S.res = null; S.mode = "photo";
  if (S.photoUrl) { URL.revokeObjectURL(S.photoUrl); S.photoUrl = null; }
  appliquerLangue();
  const x = t();
  afficher(`<section class="ecran" aria-labelledby="t1">
  ${etape(1, "bleu", "photo", x.e1)}
  <h1 id="t1">${esc(x.titre)}</h1>
  ${S.aidant ? `<p class="aidant">${esc(x.aidantBandeau)}</p>` : ""}
  <label class="btn btn-bleu btn-geant" for="f-photo">${ICO.photo}<span>${esc(x.photo)}</span></label>
  <input id="f-photo" class="sr-only" type="file" accept="image/*" capture="environment">
  <label class="btn btn-blanc" for="f-galerie">${ICO.image}<span>${esc(x.galerie)}</span></label>
  <input id="f-galerie" class="sr-only" type="file" accept="image/*">
  <p class="prive">${ICO.cadenas}<span>${esc(x.prive)} <a href="/confidentialite#facile">${S.lang === "fr" ? "En savoir plus" : "Info"}</a></span></p>
  <button class="btn btn-blanc" id="b-sans" type="button">${ICO.question}<span>${esc(x.sansPhoto)}</span></button>
  <div class="langues" role="group" aria-label="Langue / Language / اللغة / Idioma">
    ${Object.entries(LANGUES).map(([k, v]) => `<button type="button" data-lang="${k}" lang="${k}" aria-pressed="${k === S.lang}">${esc(v.nom)}</button>`).join("")}
  </div>
  <button class="bascule" type="button" id="b-aidant" aria-pressed="${S.aidant}"><span class="case" aria-hidden="true"></span>${ICO.personne}<span>${esc(x.aidant)}</span></button>
</section>`, x.voixAccueil);
  $app.querySelector("#f-photo").addEventListener("change", (e) => photoChoisie(e.target.files[0]));
  $app.querySelector("#f-galerie").addEventListener("change", (e) => photoChoisie(e.target.files[0]));
  $app.querySelector("#b-sans").addEventListener("click", () => { S.voixActive = true; S.mode = "questions"; S.pile.push(accueil); questionsManuelles(); });
  $app.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", () => { S.lang = b.dataset.lang; S.voixActive = true; accueil(); }));
  $app.querySelector("#b-aidant").addEventListener("click", () => { S.aidant = !S.aidant; S.voixActive = true; accueil(); });
}

// 2) photo → compression locale → lecture
async function compresser(file) {
  const MAX = 1600;
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch {
    src = await new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok(im); im.onerror = ko; im.src = URL.createObjectURL(file); });
  }
  const w = src.width, h = src.height, k = Math.min(1, MAX / Math.max(w, h));
  const cv = document.createElement("canvas"); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
  cv.getContext("2d").drawImage(src, 0, 0, cv.width, cv.height);
  const blob = await new Promise((ok) => cv.toBlob(ok, "image/jpeg", 0.82));
  const b64 = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.readAsDataURL(blob); });
  return { b64, blob };
}
async function photoChoisie(file) {
  if (!file) return;
  S.voixActive = true;
  S.pile = [accueil];
  const x = t();
  afficher(`<section class="ecran attente" aria-labelledby="t2" aria-busy="true">${etape(2, "jaune", "question", x.e2)}<div class="roue" aria-hidden="true"></div><h1 id="t2">${esc(x.attente)}</h1></section>`, x.attente);
  let donnees;
  try {
    const { b64, blob } = await compresser(file);
    S.photoUrl = URL.createObjectURL(blob);
    const ctl = new AbortController(); const minuteur = setTimeout(() => ctl.abort(), 60000);
    const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "image/jpeg", image: b64 }), signal: ctl.signal });
    clearTimeout(minuteur);
    donnees = await r.json().catch(() => ({}));
    if (r.status === 429) return erreur(x.eQuota);
    if (r.status === 503) return erreur(x.eIndispo, false);
    if (!r.ok || !donnees.ok) return erreur(x.eReseau);
  } catch { return erreur(x.eReseau); }
  const f = donnees.fiche;
  if (!f.est_fiche_de_paie) return erreur(x.ePasFiche);
  if (!f.lisible || (f.brut === null && f.salaire_base === null)) return erreur(x.eFlou);
  S.fiche = f; S.doutes = donnees.doutes || [];
  if (f.annee && f.mois && (`${f.annee}-${String(f.mois).padStart(2, "0")}` < "2025-01" || `${f.annee}-${String(f.mois).padStart(2, "0")}` > "2026-12")) return erreur(x.ePeriode, false);
  construireQuestions(); suivante();
}
function erreur(msg, photo = true) {
  const x = t();
  afficher(`<section class="ecran" aria-labelledby="te">
  <div class="doute">${ICO.attention}<span><span class="sr-only">!</span></span></div>
  <h1 id="te">${esc(msg)}</h1>
  ${photo ? `<label class="btn btn-bleu btn-geant" for="f-photo2">${ICO.photo}<span>${esc(x.reessayer)}</span></label><input id="f-photo2" class="sr-only" type="file" accept="image/*" capture="environment">` : ""}
  <button class="btn btn-blanc" id="b-q" type="button">${ICO.question}<span>${esc(x.sansPhoto)}</span></button>
</section>`, msg + " " + (photo ? x.voixErreur : ""));
  const i = $app.querySelector("#f-photo2"); if (i) i.addEventListener("change", (e) => photoChoisie(e.target.files[0]));
  $app.querySelector("#b-q").addEventListener("click", () => { S.mode = "questions"; S.fiche = {}; S.doutes = []; questionsManuelles(); });
}

// 3) questions Oui / Non, une par écran
function construireQuestions() {
  const f = S.fiche, x = t(), d = new Set(S.doutes);
  const q = [];
  q.push({ id: "periode", texte: () => (f.annee && f.mois ? x.qPeriode(moisNom(f.annee, f.mois)) : null), champs: ["mois", "annee"], doute: d.has("periode") });
  q.push({ id: "type" });
  q.push({ id: "taux", texte: () => (S.fiche.taux_horaire != null ? x.qTaux(eur(S.fiche.taux_horaire)) : null), champs: ["taux_horaire"], doute: d.has("salaire_base") });
  q.push({ id: "heures", texte: () => (S.fiche.heures_base != null ? x.qHeures(x.heures(nb(S.fiche.heures_base))) : null), champs: ["heures_base"], doute: d.has("salaire_base") });
  q.push({ id: "base", texte: () => (S.fiche.salaire_base != null ? x.qBase(eur(S.fiche.salaire_base)) : null), champs: ["salaire_base"], doute: d.has("salaire_base") || d.has("lignes_brut") });
  const paires = [["hs25", x.qHs25], ["hs50", x.qHs50], ["hc10", x.qHc10], ["hc25", x.qHc25]];
  for (const [k, fn] of paires) if (f[k + "_heures"] || f[k + "_montant"]) q.push({ id: k, texte: () => fn(x.heures(nb(S.fiche[k + "_heures"] ?? 0)), eur(S.fiche[k + "_montant"] ?? 0)), champs: [k + "_heures", k + "_montant"], doute: d.has("lignes_brut") });
  if (f.primes) q.push({ id: "primes", texte: () => x.qPrimes(eur(S.fiche.primes)), champs: ["primes"], doute: d.has("lignes_brut") });
  if (f.indemnite_fin) q.push({ id: "fin", texte: () => x.qFin(eur(S.fiche.indemnite_fin)), champs: ["indemnite_fin"], doute: d.has("lignes_brut") });
  if (f.indemnite_conges) q.push({ id: "conges", texte: () => x.qConges(eur(S.fiche.indemnite_conges)), champs: ["indemnite_conges"], doute: d.has("lignes_brut") });
  q.push({ id: "brut", texte: () => (S.fiche.brut != null ? x.qBrut(eur(S.fiche.brut)) : null), champs: ["brut"], doute: d.has("brut") || d.has("lignes_brut") });
  q.push({ id: "net", texte: () => (S.fiche.net_avant_impot != null ? x.qNet(eur(S.fiche.net_avant_impot)) : null), champs: ["net_avant_impot"], doute: d.has("net_avant_impot") });
  if (f.mutuelle) q.push({ id: "mutuelle", texte: () => x.qMutuelle(eur(S.fiche.mutuelle)), champs: ["mutuelle"], doute: d.has("mutuelle") });
  q.push({ id: "enplus" });
  S.file = q; S.i = 0;
}
function questionsManuelles() {
  S.fiche = { est_fiche_de_paie: true, lisible: true }; S.doutes = [];
  const x = t();
  S.file = [
    { id: "periode", texte: () => null, champs: ["mois", "annee"] }, { id: "type" },
    { id: "heures", texte: () => null, champs: ["heures_base"] }, { id: "taux", texte: () => null, champs: ["taux_horaire"] },
    { id: "base", texte: () => null, champs: ["salaire_base"] }, { id: "brut", texte: () => null, champs: ["brut"] },
    { id: "net", texte: () => null, champs: ["net_avant_impot"] }, { id: "enplus" },
  ];
  S.i = 0; void x; suivante();
}
function suivante(retour = false) {
  if (S.i >= S.file.length) return resultat();
  const q = S.file[S.i];
  const avancer = () => { S.pile.push(() => { S.i = Math.max(0, S.i - 1); suivante(true); }); S.i++; suivante(); };
  if (q.id === "type") return questionType(avancer);
  if (q.id === "enplus") return questionEnPlus(avancer);
  const txt = q.texte();
  if (txt === null) return saisie(q, 0, avancer); // valeur inconnue : on la demande directement
  questionOuiNon(q, txt, avancer, () => saisie(q, 0, avancer));
  void retour;
}
function compteur() { return `<p class="compteur">${S.i + 1} / ${S.file.length}</p>`; }
function questionOuiNon(q, txt, oui, non) {
  const x = t();
  const voix = (q.doute ? x.doute + " " : "") + txt + " " + x.voixOuiNon(rtl()) + (Reco ? " " + x.voixMicOuiNon : "");
  afficher(`<section class="ecran" aria-labelledby="tq">
  ${etape(2, "jaune", "question", x.e2)} ${compteur()}
  ${q.doute ? `<p class="doute">${ICO.attention}<span>${esc(x.doute)}</span></p>` : ""}
  <h1 id="tq" class="valeur">${esc(txt)}</h1>
  ${S.photoUrl ? `<img class="photo-mini" src="${S.photoUrl}" alt="">` : ""}
  <div class="ouinon">
    <button class="btn btn-vert" type="button" id="b-oui">${ICO.oui}<span>${esc(x.oui)}</span></button>
    <button class="btn btn-rouge" type="button" id="b-non">${ICO.non}<span>${esc(x.non)}</span></button>
  </div>
  ${Reco ? `<button class="btn btn-blanc" type="button" id="b-mic">${ICO.micro}<span>${esc(x.micOuiNon)}</span></button>` : ""}
</section>`, voix);
  $app.querySelector("#b-oui").addEventListener("click", oui);
  $app.querySelector("#b-non").addEventListener("click", non);
  const m = $app.querySelector("#b-mic"); if (m) m.addEventListener("click", () => ecouter((alts) => { const r = lireOuiNon(alts); if (r === true) oui(); else if (r === false) non(); else dire(x.voixOuiNon(rtl()), { force: true }); }));
}
function questionType(suite) {
  const x = t();
  afficher(`<section class="ecran" aria-labelledby="tt">
  ${etape(2, "jaune", "question", x.e2)} ${compteur()}
  <h1 id="tt">${esc(x.qType)}</h1>
  <div class="choix">
    ${["cdi", "cdd", "interim"].map((k) => `<button class="btn btn-jaune" type="button" data-type="${k}"${(S.rep.type || S.fiche.type_contrat) === k ? ' aria-describedby="lu"' : ""}>${esc(x[k])}</button>`).join("")}
    <button class="btn btn-blanc" type="button" data-type="cdi" id="b-jsp">${esc(x.jsp)}</button>
  </div>
</section>`, x.voixType);
  $app.querySelectorAll("[data-type]").forEach((b) => b.addEventListener("click", () => { S.rep.type = b.dataset.type; suite(); }));
}
function questionEnPlus(suite) {
  const x = t();
  questionOuiNon({ doute: false }, x.qEnPlus, () => { S.pile.push(() => questionEnPlus(suite)); combien(suite); }, () => { S.rep.heuresEnPlus = 0; suite(); });
  // ici OUI = il y a des heures non payées : on garde les mêmes formes (vert rond = oui, rouge carré = non)
}
function combien(suite) {
  const x = t(); let n = S.rep.heuresEnPlus || 1;
  afficher(`<section class="ecran" aria-labelledby="tc">
  ${etape(2, "jaune", "question", x.e2)}
  <h1 id="tc">${esc(x.qCombien)}</h1>
  <div class="stepper"><button type="button" id="moins" aria-label="−1">−</button><output id="n" aria-live="polite">${n}</output><button type="button" id="plus" aria-label="+1">+</button></div>
  ${Reco ? `<button class="btn btn-blanc" type="button" id="b-mic">${ICO.micro}<span>${esc(x.dicter)}</span></button>` : ""}
  <button class="btn btn-vert" type="button" id="b-ok">${ICO.oui}<span>${esc(x.ok)}</span></button>
</section>`, x.qCombien + " " + x.voixCombien);
  const out = $app.querySelector("#n");
  const maj = (v) => { n = Math.max(0, Math.min(200, v)); out.textContent = String(n); };
  $app.querySelector("#moins").addEventListener("click", () => maj(n - 1));
  $app.querySelector("#plus").addEventListener("click", () => maj(n + 1));
  const m = $app.querySelector("#b-mic"); if (m) m.addEventListener("click", () => ecouter((alts) => { const v = lireNombre(alts[0]); if (v !== null) maj(Math.round(v)); }));
  $app.querySelector("#b-ok").addEventListener("click", () => { S.rep.heuresEnPlus = n; suite(); });
}
function saisie(q, k, suite) {
  const x = t(); const champ = q.champs[k];
  if (champ === undefined) return suite();
  const lab = x.lab[champ] || champ;
  const val = S.fiche[champ];
  const estMois = champ === "mois", estAnnee = champ === "annee";
  const controle = estMois
    ? `<select id="v" class="saisie">${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}"${val === i + 1 ? " selected" : ""}>${esc(new Intl.DateTimeFormat(L().loc, { month: "long" }).format(new Date(2026, i, 15)))}</option>`).join("")}</select>`
    : estAnnee ? `<select id="v" class="saisie"><option${val === 2026 || !val ? " selected" : ""}>2026</option><option${val === 2025 ? " selected" : ""}>2025</option></select>`
    : `<input id="v" class="saisie" inputmode="decimal" autocomplete="off" value="${val != null ? esc(String(val).replace(".", ",")) : ""}">`;
  afficher(`<section class="ecran" aria-labelledby="ts">
  ${etape(2, "jaune", "question", x.e2)}
  <h1 id="ts">${esc(x.saisir(lab))}</h1>
  <label class="saisie-lab" for="v">${esc(lab)}</label>
  ${controle}
  ${Reco && !estMois && !estAnnee ? `<button class="btn btn-blanc" type="button" id="b-mic">${ICO.micro}<span>${esc(x.dicter)}</span></button>` : ""}
  <button class="btn btn-vert" type="button" id="b-ok">${ICO.oui}<span>${esc(x.ok)}</span></button>
</section>`, x.saisir(lab) + " " + x.voixSaisie, { focus: "#v" });
  const inp = $app.querySelector("#v");
  const m = $app.querySelector("#b-mic"); if (m) m.addEventListener("click", () => ecouter((alts) => { const v = lireNombre(alts[0]); if (v !== null) inp.value = String(v).replace(".", ","); }));
  const valider = () => {
    const v = estMois || estAnnee ? Number(inp.value) : lireNombre(inp.value);
    if (v === null && !estMois && !estAnnee) { inp.focus(); return; }
    S.fiche[champ] = v; S.pile.push(() => saisie(q, k, suite)); saisie(q, k + 1, suite);
  };
  $app.querySelector("#b-ok").addEventListener("click", valider);
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") valider(); });
}

// 4) résultat plein écran
function resultat() {
  const x = t();
  const a = analyserFiche(S.fiche, S.rep); S.res = a;
  if (!a.ok) return erreur(a.raison === "periode" ? x.ePeriode : x.eIncomplet, S.mode === "photo");
  const niv = a.niveau;
  const titre = niv === "vert" ? x.resVert : a.manqueBrut >= 100 ? x.resManque(eurC(a.manqueNet)) : x.resRetenues;
  const icone = niv === "vert" ? "rond" : niv === "orange" ? "attention" : "stop";
  const phr = (r) => ({ smic: () => x.rSmic(eur(r.taux), eur(r.smic)), base: () => x.rBase(eurC(r.montant)), heures_sup: () => x.rHs(eurC(r.montant)), heures_comp: () => x.rHc(eurC(r.montant)),
    heures_en_plus: () => x.rEnPlus(nb(r.heures), eurC(r.montant)), fin: () => x.rFin(eurC(r.montant)), conges: () => x.rConges(eurC(r.montant)), retenues: () => x.rRetenues(eurC(r.montant)) })[r.code]();
  const raisons = a.raisons.map((r) => ({ txt: phr(r), cls: r.code === "retenues" ? "info" : "manque" }));
  if (!raisons.length) raisons.push({ txt: x.rOk, cls: "ok" });
  const lignes = a.lignes.filter((l) => l.attendu || l.paye).map((l) => ({ lib: x.lignes[l.cle], cls: l.etat === "manque" ? "manque" : "ok", val: l.etat === "manque" ? x.lManque(eurC(l.ecart)) : x.lJuste }));
  if (a.retenues) lignes.push({ lib: x.lignes.cotisations, cls: a.retenues.etat === "eleve" ? "info" : "ok", val: a.retenues.etat === "eleve" ? x.lInfo(eurC(a.retenues.ecart)) : x.lJuste });
  const on = (n) => (n === niv ? " on" : "");
  const sous = a.manqueBrut >= 100 ? x.resSous(eurC(a.manqueNet), eurC(a.manqueBrut)) : "";
  const voix = [titre + ".", sous, niv === "rouge" ? x.resRouge : "", ...raisons.map((r) => r.txt), S.aidant ? x.aidantRes : "", a.manqueBrut >= 100 ? x.voixSuiteManque : x.voixSuiteVert].filter(Boolean).join(" ");
  const detail = `<details class="details"${S.aidant ? " open" : ""}><summary>${esc(x.detail)}</summary><table>
    <tr><td>SMIC ${esc(a.periode)}</td><td>${eur(a.smic)}</td></tr><tr><td>Taux retenu</td><td>${eur(a.tauxRef)}</td></tr>
    ${a.lignes.map((l) => `<tr><td>${esc(x.lignes[l.cle])} : attendu / payé</td><td>${eurC(l.attendu)} / ${eurC(l.paye)}</td></tr>`).join("")}
    <tr><td>Brut attendu (moteur Paie Juste)</td><td>${eurC(a.attendu.brut)}</td></tr>
    ${a.retenues ? `<tr><td>Net avant impôt estimé / fiche</td><td>${eurC(a.retenues.netEstime)} / ${eurC(a.retenues.netFiche)}</td></tr>` : ""}
  </table><p><a href="/methode">Méthode et sources officielles</a></p></details>`;
  afficher(`<section class="ecran" aria-labelledby="tr">
  <div class="resultat ${niv}" role="status">
    <span class="sr-only">${esc(x.etape(3))} — ${esc(x.e3)}</span>
    <span class="grand-icone">${ICO[icone]}</span>
    <h1 id="tr">${esc(titre)}</h1>
    ${sous ? `<p class="sous">${esc(sous)}</p>` : ""}
    ${niv === "rouge" ? `<p class="sous"><strong>${esc(x.resRouge)}</strong></p>` : ""}
    <div class="feu" role="img" aria-label="${esc(x.feu[niv === "vert" ? 0 : niv === "orange" ? 1 : 2])}">
      <div class="lampe l-vert${on("vert")}"><i aria-hidden="true">✓</i>${esc(x.feu[0])}</div>
      <div class="lampe l-orange${on("orange")}"><i aria-hidden="true">!</i>${esc(x.feu[1])}</div>
      <div class="lampe l-rouge${on("rouge")}"><i aria-hidden="true">!!</i>${esc(x.feu[2])}</div>
    </div>
  </div>
  ${S.aidant ? `<p class="aidant">${esc(x.aidantRes)}</p>` : ""}
  <ul class="raisons">${raisons.map((r) => `<li class="${r.cls}">${ICO[r.cls === "ok" ? "rond" : r.cls === "info" ? "attention" : "non"]}<span>${esc(r.txt)}</span></li>`).join("")}</ul>
  ${a.manqueBrut >= 100 ? `<button class="btn btn-jaune btn-geant" type="button" id="b-lettre">${ICO.lettre}<span>${esc(x.lettreBtn)}</span></button>` : ""}
  <div class="fiche-dessin"><h2>${esc(x.ficheDessin)}</h2>${lignes.map((l) => `<div class="l ${l.cls}">${ICO[l.cls === "ok" ? "rond" : l.cls === "info" ? "attention" : "non"]}<span>${esc(l.lib)}</span><b>${esc(l.val)}</b></div>`).join("")}</div>
  ${S.photoUrl ? `<img class="photo-mini" src="${S.photoUrl}" alt="">` : ""}
  ${detail}
  <p class="aide">${esc(x.estimation)}</p>
  <button class="btn btn-bleu" type="button" id="b-autre">${ICO.photo}<span>${esc(x.autre)}</span></button>
</section>`, voix);
  signal(niv);
  const bl = $app.querySelector("#b-lettre"); if (bl) bl.addEventListener("click", () => { S.pile.push(resultat); lettre(); });
  $app.querySelector("#b-autre").addEventListener("click", accueil);
}

// 5) lettre (toujours en français : destinée à l'employeur)
export function texteLettre(a, f) {
  const mois = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(new Date(Number(a.periode.slice(0, 4)), Number(a.periode.slice(5)) - 1, 15));
  const e = (c) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(c / 100);
  const lignes = a.raisons.filter((r) => r.code !== "retenues").map((r) => ({
    smic: `- Taux horaire de ${String(r.taux).replace(".", ",")} € inférieur au SMIC applicable (${String(r.smic).replace(".", ",")} € brut de l'heure, article L3231-2 du Code du travail).`,
    base: `- Salaire de base inférieur de ${e(r.montant)} au produit des heures payées par le taux horaire.`,
    heures_sup: `- Heures supplémentaires insuffisamment majorées : ${e(r.montant)} (majoration de 25 % puis 50 %, article L3121-36).`,
    heures_comp: `- Heures complémentaires insuffisamment majorées : ${e(r.montant)} (articles L3123-21 et L3123-29).`,
    heures_en_plus: `- ${String(r.heures).replace(".", ",")} heure(s) travaillée(s) non payée(s), estimées à ${e(r.montant)} brut avec les majorations légales.`,
    fin: `- Indemnité de fin de contrat inférieure de ${e(r.montant)} au montant légal (10 % de la rémunération brute, article L1243-8 ; L1251-32 pour l'intérim).`,
    conges: `- Indemnité compensatrice de congés payés inférieure de ${e(r.montant)} : elle doit être calculée sur la rémunération brute y compris l'indemnité de fin de contrat (articles L1242-16 et L1251-19).`,
  })[r.code]);
  return `Objet : demande de vérification et de régularisation de mon salaire de ${mois}

Madame, Monsieur,

Après vérification de mon bulletin de paie de ${mois}, il me semble qu'il manque environ ${e(a.manqueBrut)} brut :
${lignes.join("\n")}

Je vous remercie de bien vouloir vérifier ces éléments et, si vous constatez l'erreur, de procéder à la régularisation sur mon prochain bulletin de paie (article L3242-1 du Code du travail). Je reste disponible pour en parler.

Je vous prie d'agréer, Madame, Monsieur, mes salutations distinguées.

Nom et prénom : ............................
Date : ${new Intl.DateTimeFormat("fr-FR").format(new Date())}
Signature :

(Estimation calculée avec Paie Juste, d'après les barèmes officiels. Brut indiqué sur le bulletin : ${f.brut != null ? e(Math.round(f.brut * 100)) : "non renseigné"}.)`;
}
function lettre() {
  const x = t(); const txt = texteLettre(S.res, S.fiche);
  afficher(`<section class="ecran" aria-labelledby="tl">
  <h1 id="tl">${esc(x.lettreTitre)}</h1>
  <p class="aide">${esc(x.lettreNote)}</p>
  <label class="sr-only" for="lettre">${esc(x.lettreTitre)}</label>
  <textarea id="lettre" class="lettre" lang="fr" dir="ltr">${esc(txt)}</textarea>
  ${navigator.share ? `<button class="btn btn-vert" type="button" id="b-part">${ICO.partager}<span>${esc(x.partager)}</span></button>` : ""}
  <button class="btn btn-blanc" type="button" id="b-copie">${ICO.copier}<span>${esc(x.copier)}</span></button>
  <button class="btn btn-blanc" type="button" id="b-impr">${ICO.imprimer}<span>${esc(x.imprimer)}</span></button>
</section>`, x.voixLettre);
  const ta = $app.querySelector("#lettre");
  // « Réécouter » lit la lettre elle-même, en français
  const lireLettre = () => { const lg = S.lang; S.lang = "fr"; dire(ta.value, { force: true }); S.lang = lg; texteVoix = x.voixLettre; };
  const bP = $app.querySelector("#b-part"); if (bP) bP.addEventListener("click", () => navigator.share({ title: x.lettreTitre, text: ta.value }).catch(() => {}));
  $app.querySelector("#b-copie").addEventListener("click", async () => { try { await navigator.clipboard.writeText(ta.value); } catch { ta.select(); document.execCommand("copy"); } $annonce.textContent = x.copie; dire(x.copie, { force: true }); });
  $app.querySelector("#b-impr").addEventListener("click", () => window.print());
  const bl = document.createElement("button"); bl.type = "button"; bl.className = "btn btn-blanc"; bl.id = "b-lire"; bl.innerHTML = `${ICO.haut}<span>${esc(S.lang === "fr" ? "Écouter la lettre" : x.reecouter + " (FR)")}</span>`;
  bl.addEventListener("click", lireLettre); $app.querySelector(".ecran").insertBefore(bl, ta);
}

// démarrage
if ("speechSynthesis" in window) speechSynthesis.onvoiceschanged = () => {};
const pl = (navigator.language || "fr").slice(0, 2);
if (LANGUES[pl] && pl !== "fr" && new URLSearchParams(location.search).get("lang") === null) S.lang = pl;
const ql = new URLSearchParams(location.search).get("lang"); if (ql && LANGUES[ql]) S.lang = ql;
accueil();
window.__pj = { S, analyserFiche, lireNombre, lireOuiNon };
