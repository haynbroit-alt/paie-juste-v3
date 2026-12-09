// Paie Juste — Worker « lecture de fiche de paie » (aperçu).
// Reçoit UNE image (JPEG/PNG/WebP, en mémoire), la fait lire par un modèle de vision de Cloudflare Workers AI (binding env.AI,
// aucune clé, quota gratuit quotidien) et renvoie uniquement des nombres utiles au calcul.
// Option : si un jour le secret ANTHROPIC_API_KEY existe, Claude sert de seconde lecture quand la 1re est douteuse.
// Aucun stockage de l'image ni du contenu, aucun journal du contenu.
// Seuls des compteurs anonymes sont gardés (appels par jour, IP hachée avec un sel secret, neurones / jetons consommés).

export const MODELE_IA = "@cf/qwen/qwen3.8-27b"; // lecture principale (mesuré : 161/161 champs, 7/7 verdicts, ≈150 neurones / photo)
export const MODELE_IA_SECOURS = "@cf/mistralai/mistral-small-3.1-24b-instruct"; // si le principal échoue ou si le budget de neurones se resserre (≈67 neurones)
const NEURONES_QWEN = 150, NEURONES_MISTRAL = 70; // estimation si l'API ne renvoie pas le coût
const BUDGET_NEURONES_JOUR = 9000; // marge sous les 10 000 neurones gratuits par jour (remise à zéro à 00:00 UTC)
export const MODELE_DEFAUT = "claude-haiku-5-5"; // 0,10 $ / 0,50 $ par million de jetons
export const MODELE_SECOURS = "claude-haiku-4-5-20251001"; // relance seulement si la 1re lecture est incohérente
const MAX_OCTETS = 4_000_000; // image encodée en base64
const LIMITE_IP_JOUR = 30; // un lot de photos par personne et par jour
const LIMITE_GLOBALE_JOUR = 55; // ≈ 55 × 150 neurones = 8 250 < 10 000
const LIMITE_GLOBALE_TOTALE = 1500;
const ORIGINES = [/^https:\/\/([a-z0-9-]+\.)?paie-juste\.pages\.dev$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

const CHAMPS_NUM = ["mois", "annee", "heures_base", "taux_horaire", "salaire_base", "hs25_heures", "hs25_montant", "hs50_heures", "hs50_montant",
  "hc10_heures", "hc10_montant", "hc25_heures", "hc25_montant", "primes", "absences", "indemnite_fin", "indemnite_conges", "brut",
  "mutuelle", "net_avant_impot", "taux_pas", "net_paye"];

export const OUTIL = {
  name: "fiche_de_paie",
  description: "Valeurs lues sur la fiche de paie française. Montants en euros (nombres, point décimal). null si absent ou illisible.",
  input_schema: {
    type: "object",
    properties: {
      est_fiche_de_paie: { type: "boolean", description: "true si l'image est bien un bulletin de salaire" },
      lisible: { type: "boolean", description: "false si trop floue, coupée ou sombre pour lire les montants" },
      mois: { type: ["integer", "null"], description: "mois de la période de paie, 1 à 12" },
      annee: { type: ["integer", "null"] },
      type_contrat: { type: ["string", "null"], enum: ["cdi", "cdd", "interim", null], description: "si écrit sur la fiche (intérim : agence d'emploi, indemnité de fin de mission)" },
      cadre: { type: ["boolean", "null"], description: "statut cadre (ligne APEC ou mention cadre)" },
      alsace_moselle: { type: ["boolean", "null"], description: "ligne maladie supplémentaire Alsace-Moselle 1,30 %" },
      heures_base: { type: ["number", "null"], description: "heures de la ligne salaire de base (ex. 151.67)" },
      taux_horaire: { type: ["number", "null"], description: "taux horaire brut de base" },
      salaire_base: { type: ["number", "null"], description: "montant de la ligne salaire de base" },
      hs25_heures: { type: ["number", "null"] }, hs25_montant: { type: ["number", "null"], description: "heures supplémentaires majorées à 25 %" },
      hs50_heures: { type: ["number", "null"] }, hs50_montant: { type: ["number", "null"], description: "heures supplémentaires majorées à 50 %" },
      hc10_heures: { type: ["number", "null"] }, hc10_montant: { type: ["number", "null"], description: "heures complémentaires majorées à 10 % (temps partiel)" },
      hc25_heures: { type: ["number", "null"] }, hc25_montant: { type: ["number", "null"], description: "heures complémentaires majorées à 25 %" },
      primes: { type: ["number", "null"], description: "somme des primes soumises à cotisations (hors indemnités de fin et de congés)" },
      absences: { type: ["number", "null"], description: "total des retenues pour absence, en nombre POSITIF" },
      indemnite_fin: { type: ["number", "null"], description: "indemnité de fin de contrat (précarité) ou de fin de mission" },
      indemnite_conges: { type: ["number", "null"], description: "indemnité compensatrice de congés payés" },
      brut: { type: ["number", "null"], description: "salaire brut total" },
      mutuelle: { type: ["number", "null"], description: "part salariale complémentaire santé / mutuelle / prévoyance (somme)" },
      net_avant_impot: { type: ["number", "null"], description: "net à payer avant impôt sur le revenu" },
      taux_pas: { type: ["number", "null"], description: "taux du prélèvement à la source en %" },
      net_paye: { type: ["number", "null"], description: "net payé / net versé au salarié" },
    },
    required: ["est_fiche_de_paie", "lisible", "mois", "annee", "salaire_base", "brut", "net_avant_impot"],
  },
};

export const CONSIGNE = `Tu lis une photo de fiche de paie française pour un outil de vérification.
Recopie les nombres exactement comme imprimés (virgule française -> point). N'invente rien : null si une valeur est absente ou illisible.
Ne recopie AUCUNE donnée personnelle (nom, adresse, numéro de sécurité sociale, IBAN, employeur) : seuls les nombres demandés.
Heures supplémentaires et complémentaires : distingue bien 25 % / 50 % (heures sup) et 10 % / 25 % (heures complémentaires, temps partiel).
Ligne « Salaire de base » : colonne Base = nombre d'heures (heures_base), colonne Taux = taux horaire (taux_horaire), colonne Montant = salaire_base. Fais pareil pour chaque ligne d'heures supplémentaires ou complémentaires (heures, montant).
Mutuelle : seulement une ligne dont le libellé contient mutuelle, santé ou prévoyance ; sinon null. N'additionne jamais les cotisations de retraite, de sécurité sociale ou de CSG.
Primes : seulement les primes ordinaires (ancienneté, objectifs, panier...). Ne mets JAMAIS dans primes l'indemnité de fin de contrat, de précarité, de fin de mission ou de congés payés : elles ont leurs propres champs. Les cotisations ne sont pas des primes.
Remplis TOUS les champs de l'outil : null seulement si la valeur n'est vraiment pas sur la fiche.
La photo peut être inclinée : suis chaque ligne horizontalement de son libellé jusqu'à SON montant (ne décale pas d'une ligne).
Si plusieurs lignes mutuelle / santé / prévoyance existent, additionne-les.
Réponds avec le schéma fiche_de_paie.`;

export const SCHEMA_CONTRAT = {
  type: "object", additionalProperties: false,
  properties: {
    est_contrat: { type: "boolean", description: "true si l'image est un contrat de travail ou de mission" },
    type_contrat: { type: ["string", "null"], enum: ["cdi", "cdd", "interim", null] },
    taux_horaire: { type: ["number", "null"], description: "taux horaire brut en euros" },
    salaire_mensuel: { type: ["number", "null"], description: "salaire mensuel brut en euros" },
    heures_hebdo: { type: ["number", "null"], description: "durée du travail par semaine, en heures" },
    date_debut: { type: ["string", "null"], description: "date de début AAAA-MM-JJ" },
    date_fin: { type: ["string", "null"], description: "date de fin AAAA-MM-JJ si écrite" },
    convention: { type: ["string", "null"], description: "nom de la convention collective ou IDCC, si écrit" },
  },
  required: ["est_contrat", "type_contrat", "taux_horaire", "salaire_mensuel", "heures_hebdo", "date_debut", "date_fin", "convention"],
};
export const CONSIGNE_CONTRAT = `Tu lis une photo de contrat de travail français pour un outil de vérification.
Recopie seulement ces valeurs, exactement comme écrites (virgule -> point, dates en AAAA-MM-JJ). null si absent.
Ne recopie AUCUNE donnée personnelle (nom, adresse, numéro de sécurité sociale, signature).`;
/** Nettoie une lecture de contrat : seuls les champs attendus. */
export function nettoyerContrat(x) {
  const n = (v, max) => (typeof v === "number" && Number.isFinite(v) && v > 0 && v < max ? Math.round(v * 10000) / 10000 : null);
  const d = (v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  return { est_contrat: x?.est_contrat === true, type_contrat: ["cdi", "cdd", "interim"].includes(x?.type_contrat) ? x.type_contrat : null,
    taux_horaire: n(x?.taux_horaire, 1000), salaire_mensuel: n(x?.salaire_mensuel, 1e6), heures_hebdo: n(x?.heures_hebdo, 60),
    date_debut: d(x?.date_debut), date_fin: d(x?.date_fin), convention: typeof x?.convention === "string" ? x.convention.slice(0, 120) : null };
}

/** Nettoie la réponse du modèle : seuls les champs attendus, nombres finis et bornés. */
export function nettoyer(x) {
  const o = { est_fiche_de_paie: x?.est_fiche_de_paie === true, lisible: x?.lisible !== false };
  for (const k of CHAMPS_NUM) {
    const v = x?.[k];
    o[k] = typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 1e7 ? Math.round(v * 10000) / 10000 : null;
  }
  if (o.mois !== null && (o.mois < 1 || o.mois > 12 || !Number.isInteger(o.mois))) o.mois = null;
  if (o.annee !== null && (o.annee < 2000 || o.annee > 2100)) o.annee = null;
  o.type_contrat = ["cdi", "cdd", "interim"].includes(x?.type_contrat) ? x.type_contrat : null;
  o.cadre = typeof x?.cadre === "boolean" ? x.cadre : null;
  o.alsace_moselle = typeof x?.alsace_moselle === "boolean" ? x.alsace_moselle : null;
  return o;
}

/** Contrôles de cohérence d'une lecture : renvoie la liste des champs douteux (vide = cohérent). */
export function douteux(o) {
  const d = [];
  const v = (k) => o[k] ?? 0;
  if (!o.est_fiche_de_paie || !o.lisible) return ["image"];
  if (o.brut === null || o.brut <= 0) d.push("brut");
  if (o.salaire_base === null) d.push("salaire_base");
  if (o.net_avant_impot === null || o.net_avant_impot <= 0) d.push("net_avant_impot");
  if (o.mois === null || o.annee === null) d.push("periode");
  if (o.brut) {
    const somme = v("salaire_base") + v("hs25_montant") + v("hs50_montant") + v("hc10_montant") + v("hc25_montant") + v("primes") + v("indemnite_fin") + v("indemnite_conges") - v("absences");
    if (Math.abs(somme - o.brut) > Math.max(1, o.brut * 0.002)) d.push("lignes_brut");
    if (o.net_avant_impot && (o.net_avant_impot > o.brut * 0.9 || o.net_avant_impot < o.brut * 0.55)) d.push("net_avant_impot");
    if (o.mutuelle && o.mutuelle > Math.min(250, o.brut * 0.05)) d.push("mutuelle");
  }
  if (o.heures_base && o.taux_horaire && o.salaire_base && Math.abs(o.heures_base * o.taux_horaire - o.salaire_base) > Math.max(2, o.salaire_base * 0.01)) d.push("salaire_base");
  return [...new Set(d)];
}

/** Ce qui reste aujourd'hui (aucune donnée personnelle) : sert à dire « ces pages attendent le quota de demain ». */
const infoQuota = (neurones, photos) => ({ neurones_jour: Math.round(neurones), budget_neurones: BUDGET_NEURONES_JOUR,
  photos_restantes: Math.max(0, Math.min(LIMITE_GLOBALE_JOUR - photos, Math.floor((BUDGET_NEURONES_JOUR - neurones) / NEURONES_QWEN))), remise_a_zero: "00:00 UTC" });
const json = (obj, status, cors) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors } });

async function hacher(texte, sel) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(sel), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(texte));
  return [...new Uint8Array(s)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const okOrigin = ORIGINES.some((r) => r.test(origin));
    const cors = okOrigin ? { "Access-Control-Allow-Origin": origin, "Vary": "Origin", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "600" } : {};
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { status: okOrigin ? 204 : 403, headers: cors });
    if (url.pathname === "/sante") {
      const j = new Date().toISOString().slice(0, 10);
      const q = env.QUOTAS ? infoQuota(Number((await env.QUOTAS.get(`neurones:${j}`)) || 0), Number((await env.QUOTAS.get(`jour:${j}`)) || 0)) : null;
      return json({ ok: true, quota: q, modele: env.AI ? MODELE_IA : env.MODELE || MODELE_DEFAUT, ia_cloudflare: !!env.AI, secours_anthropic: !!env.ANTHROPIC_API_KEY, configure: !!(env.AI || env.ANTHROPIC_API_KEY) }, 200, cors);
    }
    if (url.pathname !== "/lire" || req.method !== "POST") return json({ erreur: "introuvable" }, 404, cors);
    if (!okOrigin) return json({ erreur: "origine" }, 403, cors);
    if (!env.AI && !env.ANTHROPIC_API_KEY) return json({ erreur: "service_non_configure" }, 503, cors);
    const ip = req.headers.get("CF-Connecting-IP") || "0";
    // 1) limite courte (binding Rate Limiting : 10 requêtes / minute / IP)
    if (env.RL) { const { success } = await env.RL.limit({ key: ip }); if (!success) return json({ erreur: "trop_vite" }, 429, cors); }
    // 2) quotas journaliers (KV) : par IP hachée, global par jour, global total
    const jour = new Date().toISOString().slice(0, 10);
    const h = await hacher(ip, env.SEL || "sel");
    const kIp = `ip:${jour}:${h}`, kJour = `jour:${jour}`, kTot = "total";
    const [nIp, nJour, nTot] = await Promise.all([kIp, kJour, kTot].map(async (k) => Number((await env.QUOTAS.get(k)) || 0)));
    if (nTot >= Number(env.LIMITE_TOTALE || LIMITE_GLOBALE_TOTALE)) return json({ erreur: "quota_total" }, 429, cors);
    if (nJour >= LIMITE_GLOBALE_JOUR) return json({ erreur: "quota_jour" }, 429, cors);
    if (nIp >= LIMITE_IP_JOUR) return json({ erreur: "quota_ip" }, 429, cors);
    const len = Number(req.headers.get("Content-Length") || 0);
    if (len > MAX_OCTETS + 2000) return json({ erreur: "image_trop_lourde" }, 413, cors);
    let corps;
    try { corps = await req.json(); } catch { return json({ erreur: "format" }, 400, cors); }
    const type = corps?.type, img = corps?.image;
    if (!["image/jpeg", "image/png", "image/webp"].includes(type) || typeof img !== "string" || img.length > MAX_OCTETS || !/^[A-Za-z0-9+/=]+$/.test(img.slice(0, 200)))
      return json({ erreur: "format" }, 400, cors);
    await Promise.all([env.QUOTAS.put(kIp, String(nIp + 1), { expirationTtl: 172800 }), env.QUOTAS.put(kJour, String(nJour + 1), { expirationTtl: 2678400 }), env.QUOTAS.put(kTot, String(nTot + 1))]);
    const lireClaude = async (modele) => {
      let r;
      try {
        r = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
          body: JSON.stringify({
            model: modele, max_tokens: 1200, ...(modele.includes("4-5") ? { temperature: 0 } : {}), system: CONSIGNE,
            tools: [OUTIL], tool_choice: { type: "tool", name: "fiche_de_paie" },
            messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: type, data: img } }, { type: "text", text: "Lis cette fiche de paie." }] }],
          }),
        });
      } catch { return null; }
      if (!r.ok) return null;
      const d = await r.json();
      const outil = (d.content || []).find((c) => c.type === "tool_use");
      const u = d.usage || {};
      return { modele, fiche: outil ? nettoyer(outil.input) : null, entree: u.input_tokens || 0, sortie: u.output_tokens || 0 };
    };
    // Workers AI : Qwen si le budget de neurones du jour le permet, sinon Mistral ; repli sur Mistral si Qwen échoue
    let neuronesJour = Number((await env.QUOTAS.get(`neurones:${jour}`)) || 0), quotaIA = false;
    const contratMode = corps?.document === "contrat";
    const lireIA = async () => {
      const modeles = neuronesJour + NEURONES_QWEN + 10 <= BUDGET_NEURONES_JOUR ? [MODELE_IA, MODELE_IA_SECOURS]
        : neuronesJour + NEURONES_MISTRAL + 10 <= BUDGET_NEURONES_JOUR + 600 ? [MODELE_IA_SECOURS] : [];
      if (!modeles.length) { quotaIA = true; return null; }
      const schema = contratMode ? SCHEMA_CONTRAT : { ...OUTIL.input_schema, required: Object.keys(OUTIL.input_schema.properties), additionalProperties: false };
      for (const modele of modeles) {
        try {
          const r = await env.AI.run(modele, {
            messages: [{ role: "system", content: contratMode ? CONSIGNE_CONTRAT : CONSIGNE }, { role: "user", content: [{ type: "image_url", image_url: { url: `data:${type};base64,${img}` } }, { type: "text", text: contratMode ? "Lis ce contrat et réponds uniquement avec le JSON demandé." : "Lis cette fiche de paie et réponds uniquement avec le JSON demandé." }] }],
            max_tokens: 1800, temperature: 0, response_format: { type: "json_schema", json_schema: { name: contratMode ? "contrat" : "fiche_de_paie", schema } },
            ...(modele === MODELE_IA ? { chat_template_kwargs: { enable_thinking: false } } : {}),
          });
          let x = r?.response ?? r?.choices?.[0]?.message?.content;
          if (typeof x === "string") { const m = x.match(/\{[\s\S]*\}/); try { x = JSON.parse(m ? m[0] : x); } catch { x = null; } }
          const neurones = Number(r?.usage?.neurons) || (modele === MODELE_IA ? NEURONES_QWEN : NEURONES_MISTRAL);
          neuronesJour += neurones;
          if (x && typeof x === "object") return contratMode ? { modele, contrat: nettoyerContrat(x), neurones } : { modele, fiche: nettoyer(x), neurones };
        } catch (e) {
          if (/allocation|neurons|4006|quota|limit/i.test(String(e && e.message))) { quotaIA = true; return null; }
        }
      }
      return null;
    };
    if (contratMode) {
      const rc = env.AI ? await lireIA() : null;
      corps = null;
      if (rc) await env.QUOTAS.put(`neurones:${jour}`, String(Math.round(Number((await env.QUOTAS.get(`neurones:${jour}`)) || 0) + rc.neurones)), { expirationTtl: 172800 });
      if (!rc) return quotaIA ? json({ erreur: "quota_ia" }, 429, cors) : json({ erreur: "lecture_impossible" }, 502, cors);
      return json({ ok: true, contrat: rc.contrat, modele: rc.modele, appels: [{ modele: rc.modele, neurones: Math.round(rc.neurones) }], quota: infoQuota(neuronesJour, nJour + 1) }, 200, cors);
    }
    const etapes = env.AI
      ? [lireIA, ...(env.ANTHROPIC_API_KEY ? [() => lireClaude(env.MODELE || MODELE_DEFAUT)] : [])]
      : [() => lireClaude(env.MODELE || MODELE_DEFAUT), () => lireClaude(MODELE_SECOURS)];
    const essais = [];
    let res = null, doutes = ["lecture"];
    for (let k = 0; k < etapes.length; k++) {
      if (k > 0 && (!doutes.length || doutes.includes("image"))) break;
      const r2 = await etapes[k]();
      if (!r2) continue;
      essais.push(r2);
      const d2 = r2.fiche ? douteux(r2.fiche) : ["lecture"];
      if (!res?.fiche || d2.length <= doutes.length) { res = r2; doutes = d2; }
    }
    corps = null; // l'image n'est plus référencée ; rien n'a été écrit
    // compteur de coût (jetons uniquement, aucun contenu)
    const kTok = `jetons:${jour}`;
    const prev = JSON.parse((await env.QUOTAS.get(kTok)) || "{}");
    for (const e of essais) { if (e.neurones !== undefined) continue; const p = prev[e.modele] || { in: 0, out: 0, n: 0 }; prev[e.modele] = { in: p.in + e.entree, out: p.out + e.sortie, n: p.n + 1 }; }
    const claude = essais.some((e) => e.neurones === undefined);
    if (claude) await env.QUOTAS.put(kTok, JSON.stringify(prev), { expirationTtl: 7776000 });
    const ajoutN = essais.reduce((t, e) => t + (e.neurones || 0), 0);
    if (ajoutN) await env.QUOTAS.put(`neurones:${jour}`, String(Math.round(Number((await env.QUOTAS.get(`neurones:${jour}`)) || 0) + ajoutN)), { expirationTtl: 172800 });
    if (!res?.fiche) return quotaIA ? json({ erreur: "quota_ia" }, 429, cors) : json({ erreur: "lecture_impossible" }, 502, cors);
    return json({ ok: true, quota: infoQuota(neuronesJour, nJour + 1), fiche: res.fiche, doutes, modele: res.modele, appels: essais.map((e) => (e.neurones !== undefined ? { modele: e.modele, neurones: Math.round(e.neurones) } : { modele: e.modele, entree: e.entree, sortie: e.sortie })) }, 200, cors);
  },
};
