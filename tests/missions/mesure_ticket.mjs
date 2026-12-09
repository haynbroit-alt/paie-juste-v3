// Mesure du ticket de caisse : sur les PDF fictifs (missions + lot texte), les totaux du ticket = brut et net de la fiche, au centime.
// Usage : node mesure_ticket.mjs   (BASE_URL=… pour l'aperçu en ligne). Aucune vraie fiche. 0 envoi IA.
import { createRequire } from "module";
import fs from "fs";
import { startServer } from "../server.mjs";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");
const dirM = new URL("./", import.meta.url).pathname;
const dirL = new URL("../lot/fichiers/", import.meta.url).pathname;
const srv = process.env.BASE_URL ? null : await startServer(0);
const BASE = process.env.BASE_URL || `http://127.0.0.1:${srv.address().port}`;
const pdfs = (dir, names) => names.filter((n) => n.endsWith(".pdf") && n !== "contrat.pdf").map((n) => ({ name: n, b64: fs.readFileSync(dir + n).toString("base64") }));
const missions = pdfs(dirM + "fichiers/", fs.readdirSync(dirM + "fichiers/"));
const lot = pdfs(dirL, fs.readdirSync(dirL));
const b = await chromium.launch(); const p = await b.newPage();
let envois = 0; p.on("request", (r) => { if (/workers\.dev/.test(r.url())) envois++; });
p.on("pageerror", (e) => console.log("pageerror", e.message));
await p.goto(BASE + "/404", { waitUntil: "domcontentloaded" });
const res = await p.evaluate(async ({ fichiers }) => {
  const lot = await import("/js/v3/lot.js"), ctl = await import("/js/v3/controles.js"), tk = await import("/js/v3/ticket.js");
  const files = fichiers.map((f) => ({ name: f.name, type: "application/pdf", arrayBuffer: async () => Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0)).buffer }));
  const pages = await lot.decouper(files);
  const r = await lot.lireLot(pages, { envoyer: async () => ({ status: 503, data: {} }) });
  const s = ctl.synthese(r.fiches, { aujourdhui: "2026-12" });
  const tickets = r.fiches.map((f) => {
    const t = tk.faireTicket(f, s.missions);
    const brutF = f.fiche.brut != null ? Math.round(f.fiche.brut * 100) : null;
    const netF = f.fiche.net_paye != null ? Math.round(f.fiche.net_paye * 100) : (f.fiche.net_avant_impot != null ? Math.round(f.fiche.net_avant_impot * 100) : null);
    return {
      id: f.id, nom: f.nom, source: f.nom, salarie: f.salarie, per: f.fiche.annee ? `${f.fiche.annee}-${String(f.fiche.mois).padStart(2, "0")}` : null,
      brutF, netF, brutT: t.brutC, netT: t.netC, brutOk: t.brutC === brutF, netOk: t.netC === netF,
      articlesSomme: t.articlesSommeC, brutEtat: t.brutEtat, netEtat: t.netEtat, residuel: t.residuelCotis,
      nbMissions: t.missions.length, nbRetenues: t.retenues.length, cats: t.retenues.map((x) => x.cat),
    };
  });
  return { pages: pages.length, lusTexte: r.lusTexte, attente: r.attente.length, nbFiches: r.fiches.length, tickets };
}, { fichiers: [...missions.map((f) => ({ ...f, name: "missions/" + f.name })), ...lot] });
await b.close(); srv?.close();

const T = res.tickets;
const avecTotaux = T.filter((x) => x.brutF != null && x.netF != null);
const okBrut = avecTotaux.filter((x) => x.brutOk);
const okNet = avecTotaux.filter((x) => x.netOk);
const okLesDeux = avecTotaux.filter((x) => x.brutOk && x.netOk);
const sansReliquat = okLesDeux.filter((x) => x.residuel === 0 && x.articlesSomme === x.brutT);
const ko = avecTotaux.filter((x) => !x.brutOk || !x.netOk);
const sortie = {
  pages: res.pages, fiches_lues: res.nbFiches, lus_texte: res.lusTexte, attente: res.attente, requetes_ia: envois,
  fiches_avec_brut_et_net: avecTotaux.length,
  totaux_egaux_au_centime: `${okLesDeux.length}/${avecTotaux.length}`,
  brut_ok: `${okBrut.length}/${avecTotaux.length}`,
  net_ok: `${okNet.length}/${avecTotaux.length}`,
  reconstruction_complete_sans_reliquat: `${sansReliquat.length}/${avecTotaux.length}`,
  ecarts: ko.slice(0, 20).map((x) => `${x.nom || x.id} brut ${x.brutT}/${x.brutF} net ${x.netT}/${x.netF}`),
};
console.log(JSON.stringify(sortie, null, 1));
const ok = envois === 0 && res.attente === 0 && ko.length === 0 && okLesDeux.length === avecTotaux.length && avecTotaux.length > 0;
console.log(ok ? `PROUVÉ : ${okLesDeux.length}/${avecTotaux.length} fiches fictives, totaux du ticket = brut et net de la fiche au centime, 0 échec, 0 requête IA`
  : `ÉCHEC : ${okLesDeux.length}/${avecTotaux.length} au centime, ${ko.length} écart(s)`);
fs.writeFileSync(new URL("./mesure-ticket.json", import.meta.url).pathname, JSON.stringify(sortie, null, 1));
if (!ok) process.exit(1);
