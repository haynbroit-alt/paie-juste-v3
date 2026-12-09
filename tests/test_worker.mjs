// Tests du Worker de lecture avec KV, limiteur et API Anthropic simulés (aucun appel réel).
import W, { nettoyer, douteux, MODELE_DEFAUT, MODELE_SECOURS, MODELE_IA, MODELE_IA_SECOURS } from "../worker/lecture.js";
let ok = 0, ko = 0; const t = (c, m) => (c ? ok++ : (ko++, console.log("ÉCHEC", m)));
const kv = () => { const m = new Map(); return { m, get: async (k) => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); } }; };
const bonne = { est_fiche_de_paie: true, lisible: true, mois: 10, annee: 2026, heures_base: 151.67, taux_horaire: 14, salaire_base: 2123.38, hs25_heures: 6, hs25_montant: 92.4, brut: 2215.78, net_avant_impot: 1730.2, nom: "Camille", nir: "1 99" };
let appels = [], reponses = [];
globalThis.fetch = async (url, init) => { const b = JSON.parse(init.body); appels.push({ url, model: b.model, key: init.headers["x-api-key"], body: b }); const r = reponses.shift() ?? bonne;
  return new Response(JSON.stringify({ content: [{ type: "tool_use", name: "fiche_de_paie", input: r }], usage: { input_tokens: 1500, output_tokens: 300 } }), { status: 200 }); };
const env = (extra = {}) => ({ ANTHROPIC_API_KEY: "test-cle", SEL: "s", QUOTAS: kv(), RL: { limit: async () => ({ success: true }) }, ...extra });
const req = (corps, { origin = "https://v2.paie-juste.pages.dev", ip = "1.2.3.4", methode = "POST", chemin = "/lire" } = {}) =>
  new Request("https://paie-juste-lecture.lasto.workers.dev" + chemin, { method: methode, headers: { Origin: origin, "CF-Connecting-IP": ip, "Content-Type": "application/json" }, body: methode === "POST" ? JSON.stringify(corps) : undefined });
const img = { type: "image/jpeg", image: "QUJD".repeat(100) };

// lecture cohérente : un seul appel, Haiku 5.5, clé envoyée seulement à Anthropic, données personnelles filtrées
{ const e = env(); appels = []; const r = await W.fetch(req(img), e); const d = await r.json();
  t(r.status === 200 && d.ok, "lecture OK " + r.status);
  t(appels.length === 1 && appels[0].model === MODELE_DEFAUT && appels[0].url === "https://api.anthropic.com/v1/messages" && appels[0].key === "test-cle", "1 appel Haiku 5.5");
  t(!("temperature" in appels[0].body), "pas de temperature pour Haiku 5.5");
  t(!("nom" in d.fiche) && !("nir" in d.fiche), "champs personnels filtrés");
  t(r.headers.get("Access-Control-Allow-Origin") === "https://v2.paie-juste.pages.dev" && r.headers.get("Cache-Control") === "no-store", "CORS + no-store");
  t(!JSON.stringify([...e.QUOTAS.m]).includes("1.2.3.4"), "IP jamais stockée en clair");
  t([...e.QUOTAS.m.keys()].every((k) => /^(ip:|jour:|total|jetons:|neurones:)/.test(k)), "KV : seulement des compteurs");
  t(!JSON.stringify([...e.QUOTAS.m.values()]).includes("2123"), "KV : aucun contenu de fiche");
  const j = JSON.parse(e.QUOTAS.m.get(`jetons:${new Date().toISOString().slice(0, 10)}`)); t(j[MODELE_DEFAUT].in === 1500 && j[MODELE_DEFAUT].n === 1, "compteur de jetons"); }
// lecture incohérente → relance Haiku 4.5
{ const e = env(); appels = []; reponses = [{ ...bonne, hs25_montant: 193.38 }, bonne]; const d = await (await W.fetch(req(img), e)).json();
  t(appels.length === 2 && appels[1].model === MODELE_SECOURS && appels[1].body.temperature === 0, "relance Haiku 4.5 si incohérent");
  t(d.modele === MODELE_SECOURS && d.doutes.length === 0, "garde la lecture cohérente"); }
// image illisible : pas de relance
{ appels = []; reponses = [{ est_fiche_de_paie: true, lisible: false }]; const d = await (await W.fetch(req(img), env())).json(); t(appels.length === 1 && d.doutes.includes("image"), "illisible : pas de relance"); }
// origines et méthodes
t((await W.fetch(req(img, { origin: "https://evil.example" }), env())).status === 403, "origine inconnue refusée");
t((await W.fetch(req(img, { origin: "http://localhost:8080" }), env())).status === 200, "localhost accepté (tests)");
t((await W.fetch(req(null, { methode: "GET", chemin: "/lire" }), env())).status === 404, "GET /lire refusé");
t((await W.fetch(new Request("https://x/lire", { method: "OPTIONS", headers: { Origin: "https://v2.paie-juste.pages.dev" } }), env())).status === 204, "pré-vol CORS");
// formats
t((await W.fetch(req({ type: "application/pdf", image: "QUJD" }), env())).status === 400, "type refusé");
t((await W.fetch(req({ type: "image/jpeg", image: "<script>" }), env())).status === 400, "base64 invalide refusé");
{ const st = (await W.fetch(req({ type: "image/jpeg", image: "A".repeat(4_000_001) }), env())).status; t(st === 400 || st === 413, "image trop lourde refusée " + st); }
// limites
{ const e = env(); appels = []; for (let i = 0; i < 30; i++) await W.fetch(req(img), e); const r = await W.fetch(req(img), e); t(r.status === 429 && (await r.json()).erreur === "quota_ip", "31e demande d'une même IP refusée");
  const r2 = await W.fetch(req(img, { ip: "5.6.7.8" }), e); t(r2.status === 200, "autre IP acceptée"); }
{ const e = env(); e.QUOTAS.m.set(`jour:${new Date().toISOString().slice(0, 10)}`, "55"); t((await W.fetch(req(img), e)).status === 429, "plafond global journalier"); }
{ const e = env(); e.QUOTAS.m.set("total", "1500"); t((await W.fetch(req(img), e)).status === 429, "plafond global total"); }
{ const e = env({ RL: { limit: async () => ({ success: false }) } }); appels = []; t((await W.fetch(req(img), e)).status === 429 && appels.length === 0, "limite par minute, sans appel IA"); }
{ const e = env({ ANTHROPIC_API_KEY: undefined }); appels = []; const r = await W.fetch(req(img), e); t(r.status === 503 && appels.length === 0 && e.QUOTAS.m.size === 0, "sans clé : 503, aucun quota consommé"); }
// nettoyage et cohérence
t(nettoyer({ est_fiche_de_paie: true, brut: -5, mois: 13, net_avant_impot: "1000" }).brut === null, "négatif rejeté");
t(nettoyer({ mois: 13 }).mois === null, "mois 13 rejeté");
t(douteux({ ...nettoyer(bonne) }).length === 0, "fiche cohérente sans doute");
t(douteux(nettoyer({ ...bonne, net_avant_impot: 2200 })).includes("net_avant_impot"), "net > 90 % du brut douteux");
t(douteux(nettoyer({ ...bonne, mutuelle: 533.91 })).includes("mutuelle"), "mutuelle aberrante douteuse");

// ── Lecture par Cloudflare Workers AI (binding env.AI, sans clé) ──
const jour = new Date().toISOString().slice(0, 10);
const ia = (comportement) => { const o = { appels: [], run: async (modele, corps) => { o.appels.push({ modele, corps }); return comportement(modele, corps, o.appels.length); } }; return o; };
const repIA = (x, n = 150) => ({ choices: [{ message: { content: JSON.stringify(x) } }], usage: { neurons: n } });
{ const a = ia(() => repIA(bonne)); const e = env({ ANTHROPIC_API_KEY: undefined, AI: a }); appels = [];
  const r = await W.fetch(req(img), e); const d = await r.json();
  t(r.status === 200 && d.ok && d.modele === MODELE_IA && a.appels.length === 1 && appels.length === 0, "IA : un appel Qwen, aucun appel externe");
  t(a.appels[0].corps.chat_template_kwargs?.enable_thinking === false && a.appels[0].corps.response_format.json_schema.schema.required.length === 27, "IA : sans raisonnement, schéma strict");
  t(a.appels[0].corps.messages[1].content[0].image_url.url.startsWith("data:image/jpeg;base64,"), "IA : image en data URL");
  t(!("nom" in d.fiche) && !("nir" in d.fiche) && d.doutes.length === 0, "IA : champs personnels filtrés");
  t(e.QUOTAS.m.get(`neurones:${jour}`) === "150" && [...e.QUOTAS.m.keys()].every((k) => /^(ip:|jour:|total|neurones:)/.test(k)), "IA : compteur de neurones uniquement");
  t(!JSON.stringify([...e.QUOTAS.m.values()]).includes("2123"), "IA : aucun contenu stocké");
  const s = await (await W.fetch(req(null, { methode: "GET", chemin: "/sante" }), e)).json(); t(s.configure && s.ia_cloudflare && !s.secours_anthropic, "IA : /sante"); }
// Qwen en panne → Mistral
{ const a = ia((m) => { if (m === MODELE_IA) throw new Error("boom"); return repIA(bonne, 67); }); const e = env({ ANTHROPIC_API_KEY: undefined, AI: a });
  const d = await (await W.fetch(req(img), e)).json(); t(d.ok && d.modele === MODELE_IA_SECOURS && a.appels.length === 2, "IA : repli Mistral si Qwen échoue"); }
// budget de neurones presque épuisé → Mistral directement ; épuisé → 429 quota_ia sans appel
{ const a = ia(() => repIA(bonne, 67)); const e = env({ ANTHROPIC_API_KEY: undefined, AI: a }); e.QUOTAS.m.set(`neurones:${jour}`, "8900");
  const d = await (await W.fetch(req(img), e)).json(); t(d.ok && a.appels.length === 1 && a.appels[0].modele === MODELE_IA_SECOURS, "IA : budget serré → Mistral"); }
{ const a = ia(() => repIA(bonne)); const e = env({ ANTHROPIC_API_KEY: undefined, AI: a }); e.QUOTAS.m.set(`neurones:${jour}`, "9600");
  const r = await W.fetch(req(img), e); t(r.status === 429 && (await r.json()).erreur === "quota_ia" && a.appels.length === 0, "IA : budget épuisé → 429 quota_ia, aucun appel"); }
// quota gratuit refusé par Cloudflare → 429 quota_ia
{ const a = ia(() => { throw new Error("4006: you have used up your daily free allocation of 10,000 neurons"); }); const e = env({ ANTHROPIC_API_KEY: undefined, AI: a });
  const r = await W.fetch(req(img), e); t(r.status === 429 && (await r.json()).erreur === "quota_ia" && a.appels.length === 1, "IA : allocation gratuite épuisée → 429 quota_ia"); }
// sortie inutilisable des deux modèles → 502
{ const a = ia(() => ({ choices: [{ message: { content: "n'importe quoi" } }] })); const e = env({ ANTHROPIC_API_KEY: undefined, AI: a });
  t((await W.fetch(req(img), e)).status === 502, "IA : sortie illisible → 502 lecture_impossible"); }
// lecture douteuse + secret Anthropic présent → seconde lecture Claude ; sans secret → pas d'appel externe
{ const a = ia(() => repIA({ ...bonne, hs25_montant: 193.38 })); const e = env({ AI: a }); appels = []; reponses = [bonne];
  const d = await (await W.fetch(req(img), e)).json(); t(appels.length === 1 && appels[0].model === MODELE_DEFAUT && d.modele === MODELE_DEFAUT && d.doutes.length === 0, "IA douteuse + secret : Claude en seconde lecture"); }
{ const a = ia(() => repIA({ ...bonne, hs25_montant: 193.38 })); const e = env({ ANTHROPIC_API_KEY: undefined, AI: a }); appels = [];
  const d = await (await W.fetch(req(img), e)).json(); t(appels.length === 0 && d.ok && d.doutes.includes("lignes_brut"), "IA douteuse sans secret : doute signalé, pas d'appel externe"); }
{ const a = ia(() => repIA(bonne)); const e = env({ AI: a }); appels = []; await W.fetch(req(img), e); t(appels.length === 0, "IA cohérente : Claude non appelé"); }
// lecture d'un contrat (Workers AI) : champs filtrés, quota renvoyé
{ const a = ia(() => repIA({ est_contrat: true, type_contrat: "cdi", taux_horaire: 13.8, salaire_mensuel: null, heures_hebdo: 35, date_debut: "2026-01-05", date_fin: null, convention: "IDCC 1234", nom: "Camille" }, 140));
  const e = env({ ANTHROPIC_API_KEY: undefined, AI: a }); const r = await W.fetch(req({ ...img, document: "contrat" }), e); const d = await r.json();
  t(r.status === 200 && d.contrat.taux_horaire === 13.8 && d.contrat.heures_hebdo === 35 && !("nom" in d.contrat) && a.appels[0].corps.response_format.json_schema.name === "contrat", "contrat : lecture IA, champs filtrés");
  t(d.quota && d.quota.photos_restantes >= 0 && e.QUOTAS.m.get(`neurones:${jour}`) === "140", "contrat : neurones comptés, quota renvoyé"); }
{ const a = ia(() => repIA(bonne)); const e = env({ ANTHROPIC_API_KEY: undefined, AI: a }); const d = await (await W.fetch(req(img), e)).json();
  t(d.quota.budget_neurones === 9000 && d.quota.photos_restantes === 54 - 1 + 0 || d.quota.photos_restantes > 0, "fiche : quota restant renvoyé " + JSON.stringify(d.quota));
  const s = await (await W.fetch(req(null, { methode: "GET", chemin: "/sante" }), e)).json(); t(s.quota && s.quota.neurones_jour === 150, "/sante : neurones du jour"); }
console.log(`${ok} réussis, ${ko} échoués`); process.exit(ko ? 1 : 0);
