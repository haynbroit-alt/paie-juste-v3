// Paie Juste v2 — interface. Aucune requête réseau, aucun stockage : tout vit dans cette page.
import { calculer, comparer, smicHoraire, SOURCES, DERNIER_MOIS_COUVERT, PREMIER_MOIS_COUVERT } from "./engine.js";

const $ = (s, r = document) => r.querySelector(s);
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const fmtEur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const eur = (c) => fmtEur.format(c / 100);
const eurSigned = (c) => (c > 0 ? "+" : "") + eur(c);
const heures = (min) => { const h = Math.floor(min / 60), m = min % 60; return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`; };

/** Crée un élément DOM (texte uniquement : jamais d'HTML injecté). */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v === null || v === undefined) continue;
    if (k === "class") el.className = v; else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}

/** « 1 234,56 » → 1234.56 ; vide → undefined ; invalide → NaN. */
export function parseNum(raw) {
  let s = String(raw ?? "").replace(/[\s\u00a0\u202f€%h]/g, "");
  if (s === "") return undefined;
  if (s.includes(",") && s.includes(".")) s = s.replace(/\./g, "");
  s = s.replace(",", ".");
  if (!/^-?\d+(\.\d+)?$|^-?\.\d+$/.test(s)) return NaN;
  return Number(s);
}

// ---------- éléments ----------
const form = $("#form");
const els = {
  mois: $("#mois"), annee: $("#annee"), mensuel: $("#mensuel"), taux: $("#taux"), hebdo: $("#hebdo"),
  primes: $("#primes"), frais: $("#frais"), avec_fin: $("#avec_fin"), avec_iccp: $("#avec_iccp"), taux_fin: $("#taux_fin"),
  cadre: $("#cadre"), alsace: $("#alsace"), mutuelle: $("#mutuelle"), pas: $("#pas"), hs_exo: $("#hs_exo"), hs_exo_deja: $("#hs_exo_deja"),
  b_brut: $("#b_brut"), b_netav: $("#b_netav"), b_netpaye: $("#b_netpaye"),
};
const radio = (name) => form.querySelector(`input[name="${name}"]:checked`)?.value;
const weeksBox = $("#weeks");
let weeksTouched = false;

// ---------- initialisation ----------
function initPeriode() {
  els.mois.replaceChildren(...MOIS.map((m, i) => h("option", { value: String(i + 1).padStart(2, "0") }, m)));
  const now = new Date();
  let y = now.getFullYear(), m = now.getMonth() + 1;
  let p = `${y}-${String(m).padStart(2, "0")}`;
  if (p > DERNIER_MOIS_COUVERT) p = DERNIER_MOIS_COUVERT;
  if (p < PREMIER_MOIS_COUVERT) p = PREMIER_MOIS_COUVERT;
  els.annee.value = p.slice(0, 4);
  els.mois.value = p.slice(5);
}
function weekRow(i, value) {
  const id = `sem${i}`;
  const input = h("input", { type: "text", id, name: id, inputmode: "decimal", value, "aria-describedby": `e-${id}`, "data-week": "1" });
  const row = h("div", { class: "week" },
    h("div", {}, h("label", { for: id }, `Semaine ${i + 1}`), h("div", { class: "unit", "data-unit": "h" }, input), h("div", { class: "field-err", id: `e-${id}`, role: "alert" })),
    i > 0 ? h("button", { type: "button", class: "btn btn-sm", "data-remove": String(i), "aria-label": `Retirer la semaine ${i + 1}` }, "Retirer") : h("span"));
  return row;
}
function setWeeks(values) {
  weeksBox.replaceChildren(...values.map((v, i) => weekRow(i, v)));
  $("#add-week").hidden = values.length >= 6;
}
const weekValues = () => [...weeksBox.querySelectorAll("input")].map((i) => i.value);

// ---------- lecture du formulaire ----------
function readInput() {
  const type = radio("type"), mode = radio("mode");
  const o = {
    type, mode, periode: `${els.annee.value}-${els.mois.value}`,
    hebdo: parseNum(els.hebdo.value),
    semaines: weekValues().map(parseNum),
    primes: parseNum(els.primes.value) ?? 0, frais: parseNum(els.frais.value) ?? 0,
    cadre: els.cadre.checked, alsace: els.alsace.checked,
    mutuelle: parseNum(els.mutuelle.value) ?? 0, pas: parseNum(els.pas.value) ?? 0,
    hs_exo: els.hs_exo.checked, hs_exo_deja: parseNum(els.hs_exo_deja.value) ?? 0,
  };
  if (mode === "mensuel") o.mensuel = parseNum(els.mensuel.value); else o.taux = parseNum(els.taux.value);
  if (type !== "cdi") {
    o.avec_fin = els.avec_fin.checked;
    o.taux_fin = Number(els.taux_fin.value);
    if (type === "cdd") o.avec_iccp = els.avec_iccp.checked;
  }
  return o;
}

function syncVisibility() {
  const type = radio("type"), mode = radio("mode");
  $("#f-mensuel").hidden = mode !== "mensuel";
  $("#f-taux").hidden = mode !== "horaire";
  $("#fin-block").hidden = type === "cdi";
  $("#iccp-row").hidden = type !== "cdd";
  $("#taux-fin-row").hidden = type === "cdi" || !els.avec_fin.checked;
  $("#fin-hint").textContent = type === "interim" ? "10 % du brut (L1251-32) ; les congés payés de 10 % sont ajoutés (L1251-19)" : "10 % du brut (L1243-8)";
  $("#hs-deja-row").hidden = !els.hs_exo.checked;
}

function showFieldErrors(errs, bul) {
  const map = (k) => (k.startsWith("semaine") ? "sem" + k.slice(7) : k);
  form.querySelectorAll(".field-err").forEach((e) => (e.textContent = ""));
  form.querySelectorAll("[aria-invalid]").forEach((e) => e.removeAttribute("aria-invalid"));
  for (const [k, msg] of Object.entries({ ...errs, ...bul })) {
    const id = map(k);
    const input = document.getElementById(id), box = document.getElementById("e-" + id);
    if (input && box) { box.textContent = msg; input.setAttribute("aria-invalid", "true"); }
  }
}

// ---------- rendu des résultats ----------
let last = null; // dernier calcul valide (pour résumé et lettre)

function render() {
  syncVisibility();
  const input = readInput();
  const out = calculer(input);
  const bul = {};
  const bv = {};
  for (const [k, label] of [["b_brut", "Brut du bulletin"], ["b_netav", "Net avant impôt du bulletin"], ["b_netpaye", "Net à payer du bulletin"]]) {
    const v = parseNum(els[k].value);
    if (Number.isNaN(v)) bul[k] = `${label} : nombre invalide.`;
    else if (v !== undefined && v < 0) bul[k] = `${label} : doit être positif.`;
    else if (v !== undefined && v > 1e7) bul[k] = `${label} : valeur trop élevée.`;
    else bv[k] = v;
  }
  const box = $("#results");
  const sticky = $("#sticky");
  if (!out.ok || Object.keys(bul).length) {
    const errs = out.ok ? {} : out.erreurs;
    showFieldErrors(errs, bul);
    const msgs = Object.values({ ...errs, ...bul });
    box.replaceChildren(h("h2", { id: "t-res" }, "Résultat"), h("div", { class: "verdict bad" }, h("strong", {}, "Corrigez les champs signalés"), h("ul", { class: "errs" }, msgs.map((m) => h("li", {}, m)))));
    sticky.hidden = true; document.body.classList.remove("has-bar");
    last = null;
    return;
  }
  showFieldErrors({}, {});
  const r = out.r;
  const cBrut = comparer(r.brut, bv.b_brut, { seuilC: 100 });
  const cNetAv = comparer(r.netAvantImpot, bv.b_netav, { seuilC: 200, seuilPct: 0.01 });
  const cNetPaye = comparer(r.netVerse, bv.b_netpaye, { seuilC: 200, seuilPct: 0.01 });
  last = { input, r, cBrut, cNetAv, cNetPaye, bv };
  const [annee, mois] = input.periode.split("-");
  const periodeTxt = `${MOIS[Number(mois) - 1]} ${annee}`;

  const kids = [];
  kids.push(h("div", { class: "res-head" }, h("h2", { id: "t-res" }, "Résultat"), h("span", { class: "badge" }, "Estimation à vérifier")));
  kids.push(h("p", { class: "sub" }, `Barèmes officiels de ${periodeTxt}.`));
  kids.push(h("div", {}, h("div", { class: "lbl" }, "Brut attendu"), h("div", { class: "big num", id: "res-brut" }, eur(r.brut))));
  // verdict
  const v = verdict(cBrut, cNetAv, cNetPaye);
  if (v) kids.push(v);
  // SMIC
  if (r.smic !== null && r.sousSmic !== null) {
    kids.push(r.sousSmic
      ? h("div", { class: "verdict bad", id: "smic-alert" }, h("strong", {}, "Taux horaire inférieur au SMIC"), h("p", {}, `Votre taux horaire équivaut à ${r.tauxHoraire.toFixed(2).replace(".", ",")} € brut/h, alors que le SMIC de ${periodeTxt} est de ${String(r.smic.toFixed(2)).replace(".", ",")} €. Sauf apprenti ou moins de 18 ans, l'employeur doit verser au moins le SMIC. `, h("a", { href: SOURCES.smic, rel: "noopener" }, "Source Urssaf")))
      : h("div", { class: "verdict ok", id: "smic-ok" }, h("strong", {}, "Taux horaire conforme au SMIC"), h("p", {}, `${r.tauxHoraire.toFixed(2).replace(".", ",")} € brut/h pour un SMIC de ${String(r.smic.toFixed(2)).replace(".", ",")} € en ${periodeTxt}.`)));
  }
  for (const a of r.alertes) kids.push(h("div", { class: "verdict " + (a.niveau === "attention" ? "warn" : "info") }, h("p", {}, a.texte)));

  // rémunération
  const remu = [];
  const hsMin = r.minutes.hs1 + r.minutes.hs2, hcMin = r.minutes.hc1 + r.minutes.hc2;
  remu.push(["Salaire de base", input.mode === "mensuel" ? "Salaire mensualisé" : `${heures(r.minutesPayees.n)} payées`, r.base]);
  if (r.hc) remu.push(["Heures complémentaires", `${heures(hcMin)} (+10 % / +25 %)`, r.hc]);
  if (r.hs) remu.push(["Heures supplémentaires", `${heures(hsMin)} (+25 % / +50 %)`, r.hs]);
  if (r.primes) remu.push(["Primes soumises", "", r.primes]);
  if (input.type !== "cdi" && input.avec_fin) remu.push([input.type === "interim" ? "Indemnité de fin de mission" : "Prime de précarité", `${input.taux_fin} % du brut`, r.fin]);
  if (r.iccp) remu.push(["Congés payés (ICCP)", "10 % de (brut + indemnité de fin)", r.iccp]);
  kids.push(table("Rémunération brute", ["Ligne", "Montant"], remu.map(([a, b, c]) => [cell(a, b), money(c)]), ["Total brut attendu", eur(r.brut)]));

  // cotisations
  const cotRows = r.lignes.map((l) => [cell(l.label, l.cle === "mut" ? "" : `${l.taux} sur ${eur(l.base)}`), money(l.montant, l.montant < 0)]);
  const det = h("details", { class: "more" }, h("summary", {}, `Cotisations et contributions salariales : ${eur(r.cotisations)}`),
    table("", ["Cotisation", "Montant"], cotRows, ["Total retenu", eur(r.cotisations)]));
  kids.push(det);

  // net
  const netRows = [
    [cell("Net avant impôt sur le revenu", "Brut − cotisations"), money(r.netAvantImpot)],
  ];
  if (r.pas) netRows.push([cell("Prélèvement à la source", `${String(input.pas).replace(".", ",")} % de ${eur(r.netImposable)} (net imposable)`), money(-r.pas, true)]);
  if (r.frais) netRows.push([cell("Remboursements de frais", ""), money(r.frais)]);
  kids.push(table("Net", ["Ligne", "Montant"], netRows, ["Net à payer estimé", eur(r.netVerse)]));
  kids.push(h("p", { class: "sub" }, `Net imposable estimé : ${eur(r.netImposable)}.`));

  // actions
  const actions = h("div", { class: "actions" });
  actions.append(h("button", { type: "button", class: "btn", id: "copy-summary" }, "Copier le résumé"));
  if (cBrut && cBrut.verdict === "inferieur") actions.append(h("button", { type: "button", class: "btn btn-primary", id: "make-letter" }, "Préparer une lettre de réclamation"));
  kids.push(actions);

  // hypothèses
  kids.push(h("details", { class: "more" }, h("summary", {}, "Hypothèses retenues"), h("ul", {},
    h("li", {}, "Minimum légal : aucune convention collective, aucun accord d'entreprise n'est pris en compte."),
    h("li", {}, `Heures réparties par semaine civile ; durée légale de 35 h ; majorations de 25 % puis 50 % à défaut d'accord.`),
    h("li", {}, "Absences, jours fériés, travail de nuit ou de dimanche, avantages en nature détaillés : non gérés."),
    h("li", {}, "Taux de cotisations du secteur privé hors régime spécial ; CSG sur le brut saisi."),
    h("li", {}, h("a", { href: "/methode" }, "Toutes les sources et les limites")))));
  kids.push(h("p", { class: "legal" }, "Estimation à titre indicatif : ce n'est ni un bulletin de paie, ni un conseil juridique. Une convention collective peut prévoir plus favorable."));

  box.replaceChildren(...kids);
  $("#sticky-brut").textContent = eur(r.brut);
  sticky.hidden = false; document.body.classList.add("has-bar");
}

const money = (c, neg = false) => h("td", { class: "r" + (neg ? " neg" : "") }, eur(c));
function cell(a, b) { return h("td", {}, a, b ? h("small", {}, b) : null); }
function table(caption, head, rows, total) {
  return h("div", { class: "table-scroll" }, h("table", {}, caption ? h("caption", {}, caption) : null,
    h("thead", {}, h("tr", {}, h("th", {}, head[0]), h("th", { class: "r" }, head[1]))),
    h("tbody", {}, rows.map((r) => h("tr", {}, r)), h("tr", { class: "total" }, h("td", {}, total[0]), h("td", { class: "r" }, total[1])))));
}

function verdict(cBrut, cNetAv, cNetPaye) {
  if (!cBrut && !cNetAv && !cNetPaye) return null;
  const parts = [];
  let cls = "ok", title = "";
  if (cBrut) {
    if (cBrut.verdict === "inferieur") { cls = "bad"; title = `Il manque environ ${eur(cBrut.ecartC)} brut sur votre bulletin`; parts.push(`Brut attendu ${eur(cBrut.attenduC)}, brut du bulletin ${eur(cBrut.recuC)}. Vérifiez d'abord vos heures, votre taux et votre convention collective.`); }
    else if (cBrut.verdict === "superieur") { cls = "info"; title = `Votre bulletin dépasse l'estimation de ${eur(-cBrut.ecartC)} brut`; parts.push("Normal si votre convention, une prime ou un avantage ne figure pas dans la saisie."); }
    else { title = "Brut conforme à l'estimation"; parts.push(`Écart inférieur à 1 € (${eur(cBrut.attenduC)} attendu).`); }
  }
  for (const [c, nom] of [[cNetAv, "net avant impôt"], [cNetPaye, "net à payer"]]) {
    if (!c) continue;
    if (c.verdict === "conforme") parts.push(`Le ${nom} correspond à l'estimation.`);
    else {
      if (cls === "ok") { cls = "warn"; title = title || `Le ${nom} diffère de l'estimation`; }
      parts.push(`Le ${nom} du bulletin (${eur(c.recuC)}) diffère de l'estimation (${eur(c.attenduC)}) de ${eur(Math.abs(c.ecartC))}. Mutuelle, taux de prélèvement, cotisations particulières ou avantages en nature peuvent l'expliquer.`);
    }
  }
  if (!title) title = "Comparaison avec votre bulletin";
  return h("div", { class: "verdict " + cls, id: "verdict" }, h("strong", {}, title), parts.map((p) => h("p", {}, p)));
}

// ---------- résumé et lettre ----------
function periodeLabel() { const [a, m] = last.input.periode.split("-"); return `${MOIS[Number(m) - 1]} ${a}`; }
function summaryText() {
  const { input, r, cBrut } = last;
  const L = [`Paie Juste — estimation de la fiche de paie de ${periodeLabel()}`, ""];
  L.push(`Contrat : ${input.type.toUpperCase()}, ${input.hebdo} h par semaine, ${input.mode === "mensuel" ? "salaire mensuel " + eur(Math.round(input.mensuel * 100)) : "taux horaire " + String(input.taux).replace(".", ",") + " €"}`);
  L.push(`Heures par semaine : ${input.semaines.map((s) => String(s).replace(".", ",")).join(" / ")}`);
  L.push(`Brut attendu : ${eur(r.brut)} (base ${eur(r.base)}, heures sup ${eur(r.hs)}, heures complémentaires ${eur(r.hc)}, primes ${eur(r.primes)}, indemnité de fin ${eur(r.fin)}, congés payés ${eur(r.iccp)})`);
  L.push(`Cotisations estimées : ${eur(r.cotisations)} — net avant impôt ${eur(r.netAvantImpot)} — net à payer ${eur(r.netVerse)}`);
  if (cBrut) L.push(`Bulletin : brut ${eur(cBrut.recuC)}, écart ${eurSigned(-cBrut.ecartC)}`);
  L.push("", "Estimation d'après les barèmes officiels 2025-2026 (paie-juste.pages.dev/methode). Ni bulletin de paie, ni conseil juridique.");
  return L.join("\n");
}
function letterText() {
  const { input, r, cBrut } = last;
  const per = periodeLabel();
  const lignes = [
    `- salaire de base : ${eur(r.base)}`,
    r.hc ? `- heures complémentaires : ${eur(r.hc)}` : null,
    r.hs ? `- heures supplémentaires majorées (25 % de la 36e à la 43e heure, 50 % ensuite, article L3121-36 du Code du travail) : ${eur(r.hs)}` : null,
    r.primes ? `- primes : ${eur(r.primes)}` : null,
    r.fin ? `- ${input.type === "interim" ? "indemnité de fin de mission" : "indemnité de fin de contrat"} : ${eur(r.fin)}` : null,
    r.iccp ? `- indemnité compensatrice de congés payés : ${eur(r.iccp)}` : null,
  ].filter(Boolean).join("\n");
  return `[Prénom NOM]
[Adresse]

[Employeur / agence d'intérim]
[Adresse de l'employeur]

[Ville], le [date]

Objet : demande de régularisation de ma fiche de paie de ${per}

Madame, Monsieur,

Après vérification de ma fiche de paie de ${per}, je constate un écart entre le salaire brut qui me semble dû et celui qui figure sur mon bulletin :

- brut figurant sur mon bulletin : ${eur(cBrut.recuC)}
- brut que j'estime dû : ${eur(cBrut.attenduC)}
- écart : ${eur(cBrut.ecartC)}

Mon calcul repose sur ${input.mode === "mensuel" ? "un salaire mensuel brut de " + eur(Math.round(input.mensuel * 100)) : "un taux horaire brut de " + String(input.taux).replace(".", ",") + " €"}, une durée contractuelle de ${String(input.hebdo).replace(".", ",")} heures par semaine et les heures effectuées chaque semaine (${input.semaines.map((s) => String(s).replace(".", ",")).join(", ")} heures) :
${lignes}

[Précisez ici la convention collective applicable, si elle prévoit des dispositions plus favorables.]

Je vous demande de bien vouloir vérifier ce calcul et, le cas échéant, de me verser la différence et de me remettre un bulletin rectifié dans un délai de quinze jours.

Je rappelle que l'acceptation d'un bulletin de paie sans protestation ni réserve ne vaut pas renonciation au paiement de tout ou partie du salaire (article L3243-3 du Code du travail), et que l'action en paiement du salaire se prescrit par trois ans (article L3245-1). En cas de litige, il vous appartient de fournir les éléments relatifs aux horaires effectivement réalisés (article L3171-4).

Dans l'attente de votre réponse, je vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations distinguées.

[Signature]

Pièces jointes : copie de la fiche de paie, relevé de mes horaires.`;
}

function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2500);
}
async function copy(text, ok) {
  try { await navigator.clipboard.writeText(text); toast(ok); }
  catch { const ta = h("textarea", { class: "sr-only", "aria-hidden": "true" }); ta.value = text; document.body.append(ta); ta.select(); try { document.execCommand("copy"); toast(ok); } catch { toast("Copie impossible : sélectionnez le texte manuellement."); } ta.remove(); }
}

// ---------- événements ----------
let raf = 0;
const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(render); };
form.addEventListener("input", (e) => { if (e.target.matches("[data-week]")) weeksTouched = true; schedule(); });
form.addEventListener("change", schedule);
els.hebdo.addEventListener("input", () => {
  if (!weeksTouched) { const n = weekValues().length; setWeeks(Array(n).fill(els.hebdo.value)); }
});
$("#add-week").addEventListener("click", () => {
  const v = weekValues(); if (v.length >= 6) return;
  weeksTouched = true; v.push(els.hebdo.value); setWeeks(v); render();
  weeksBox.querySelectorAll("input")[v.length - 1].focus();
});
weeksBox.addEventListener("click", (e) => {
  const b = e.target.closest("[data-remove]"); if (!b) return;
  const v = weekValues(); v.splice(Number(b.dataset.remove), 1); weeksTouched = true; setWeeks(v); render();
});
$("#results").addEventListener("click", (e) => {
  if (e.target.closest("#copy-summary") && last) copy(summaryText(), "Résumé copié");
  if (e.target.closest("#make-letter") && last) { const ta = $("#letter"); ta.value = letterText(); $("#dlg").showModal(); ta.setSelectionRange(0, 0); ta.scrollTop = 0; }
});
$("#copy-letter").addEventListener("click", () => copy($("#letter").value, "Lettre copiée"));
$("#close-dlg").addEventListener("click", () => $("#dlg").close());
form.addEventListener("submit", (e) => e.preventDefault());

initPeriode();
setWeeks(["35", "35", "35", "35"]);
render();
// expose pour les tests navigateur
window.__paieJuste = { parseNum, get last() { return last; }, smicHoraire };
