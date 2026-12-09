// Génère les pages HTML statiques de public/ (en-tête, pied de page et méta communs).
import fs from "node:fs";
import { SOURCES, DATE_SOURCES } from "../public/js/v3/sources.js";
const OUT = new URL("../public/", import.meta.url).pathname;
const ORIGIN = "https://paie-juste.pages.dev";
const LASTMOD = "2026-12-05";
const GSC = "P38kE-yblvXm3qCizNRt3Bi80Dnj6OcdIl3Eo9nukGw";
const REPO = "https://github.com/haynbroit-alt/Paie-juste";

const ICON = {
  logo: `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/></svg>`,
  check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`,
  book: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z"/><path d="M4 21V5"/></svg>`,
  scale: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v18M6 21h12M5 7h14M5 7l-3 7a3 3 0 006 0zM19 7l-3 7a3 3 0 006 0z"/></svg>`,
  file: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>`,
};

const NAV = [
  ["/app", "Mon espace"],
  ["/", "Vérifier"],
  ["/verifier-sa-fiche-de-paie", "Guide"],
  ["/methode", "Méthode et sources"],
];

function head({ title, desc, path, og = "website", extra = "", robots = "index, follow, max-image-preview:large", ld = "", verif = false, css = "/css/style.css" }) {
  const url = ORIGIN + path;
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>
<meta name="description" content="${desc}">
${robots.startsWith("noindex") ? "" : `<link rel="canonical" href="${url}">\n`}<meta name="robots" content="${robots}">
<meta name="theme-color" content="#0b1b3a">
${verif ? `<meta name="google-site-verification" content="${GSC}">\n` : ""}<meta property="og:type" content="${og}">
<meta property="og:locale" content="fr_FR">
<meta property="og:site_name" content="Paie Juste">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${ORIGIN}/icons/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Paie Juste : vérificateur gratuit de fiche de paie, barèmes officiels 2026">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${desc}">
<meta name="twitter:image" content="${ORIGIN}/icons/og-image.png">
<link rel="icon" href="/icons/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icons/icon-192.png">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="stylesheet" href="${css}">
${ld ? `<script type="application/ld+json">\n${ld}\n</script>\n` : ""}${extra}</head>
`;
}

function header(current) {
  return `<body>
<a class="skip" href="#contenu">Aller au contenu</a>
<header class="site-header">
  <div class="wrap">
    <a class="brand" href="/" aria-label="Paie Juste, accueil"><span class="brand-mark">${ICON.logo}</span><span>Paie Juste</span></a>
    <nav class="nav" aria-label="Navigation principale">
${NAV.map(([h, l]) => `      <a href="${h}"${h === current ? ' aria-current="page"' : ""}>${l}</a>`).join("\n")}
    </nav>
  </div>
</header>
`;
}

function footer() {
  return `<footer class="site-footer">
  <div class="wrap">
    <div class="footer-links">
      <a href="/">Vérificateur</a><a href="/verifier-sa-fiche-de-paie">Guide : vérifier sa fiche de paie</a><a href="/methode">Méthode, sources et tests</a><a href="/confidentialite">Confidentialité et mentions légales</a><a href="${REPO}" rel="noopener">Code source (MIT)</a>
    </div>
    <p><strong>Paie Juste</strong> fournit une <strong>estimation</strong> fondée sur les barèmes officiels 2025 et 2026. Ce n'est ni un bulletin de paie, ni un conseil juridique. Une convention collective ou un accord d'entreprise peut prévoir plus favorable.</p>
    <p>Vos saisies restent dans votre navigateur : elles ne sont ni envoyées, ni enregistrées. Édité par NOVARYS (SIRET 132 896 812 00014).</p>
  </div>
</footer>
</body>
</html>
`;
}

const jsonld = (o) => JSON.stringify(o, null, 2);

// ---------------------------------------------------------------- ACCUEIL
const faq = [
  ["Mes données sont-elles envoyées quelque part ?", "Non. Le calcul s'exécute dans votre navigateur. Aucune saisie n'est transmise ni enregistrée (pas de compte, pas de cookie, pas de stockage local). Une politique de sécurité du contenu bloque toute connexion sortante. Vous pouvez le vérifier dans l'onglet réseau de votre navigateur."],
  ["Quels contrats et quelles périodes sont couverts ?", "CDI, CDD et intérim du secteur privé en métropole, pour les mois de janvier 2025 à décembre 2026, en rémunération horaire ou mensualisée, à temps plein ou partiel."],
  ["D'où viennent les taux et les seuils ?", "Du SMIC publié par l'Urssaf et le ministère du Travail (12,51 € brut de l'heure depuis le 1er décembre 2026), du plafond de la Sécurité sociale (4 005 € par mois en 2026), des taux de cotisations salariales de service-public.gouv.fr et de l'Urssaf. Chaque valeur est listée avec sa source sur la page Méthode."],
  ["Le résultat est-il garanti exact ?", "Non : c'est une estimation du minimum légal. Elle ne connaît ni votre convention collective, ni vos éventuels avantages en nature, absences ou taux de cotisation particuliers. Un écart signalé est une raison de poser la question à votre employeur, pas une preuve."],
  ["Que faire si mon bulletin est inférieur à l'estimation ?", "Vérifiez d'abord les hypothèses (heures, taux, convention). Puis demandez des explications à votre employeur par écrit ; l'outil génère un brouillon de lettre. En cas de blocage, l'inspection du travail, un syndicat ou le conseil de prud'hommes peuvent vous aider. Le salaire se prescrit par 3 ans."],
  ["Est-ce vraiment gratuit ?", "Oui : sans compte, sans publicité, sans offre payante. Le code est publié sous licence MIT."],
];

const home = head({
  title: "Vérifier sa fiche de paie gratuitement : brut, net, SMIC | Paie Juste",
  desc: "Calculez le brut et le net attendus de votre fiche de paie avec les barèmes officiels 2025-2026 (SMIC 12,51 €, heures sup, CDD, intérim). Gratuit, sans compte.",
  path: "/", verif: true,
  ld: jsonld({
    "@context": "https://schema.org", "@type": "WebApplication", name: "Paie Juste", url: ORIGIN + "/",
    description: "Vérificateur gratuit de fiche de paie pour salariés du privé en France (CDI, CDD, intérim, temps partiel) : brut, cotisations et net estimés d'après les barèmes officiels 2025-2026, comparaison au bulletin et brouillon de lettre de réclamation. Estimation, pas un conseil juridique.",
    applicationCategory: "FinanceApplication", operatingSystem: "Tout navigateur web", inLanguage: "fr", isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" }, license: "https://opensource.org/licenses/MIT",
    image: ORIGIN + "/icons/og-image.png", publisher: { "@type": "Organization", name: "NOVARYS", url: ORIGIN + "/" },
  }),
}) + header("/") + `<main id="contenu">
<section class="hero">
  <div class="wrap">
    <span class="eyebrow">Gratuit · Sans compte · Barèmes officiels 2025-2026</span>
    <h1>Votre fiche de paie est-elle juste ?</h1>
    <p class="lead">Saisissez votre contrat et vos heures : Paie Juste calcule le brut, les cotisations et le net attendus, puis les compare à votre bulletin. Chaque chiffre cite sa source officielle.</p>
    <div class="hero-cta"><a class="btn btn-on-dark" href="/app">Mon espace : pointer, contrat, 100 fiches</a><a class="btn btn-on-dark-ghost" href="#verificateur">Vérifier une fiche</a><a class="btn btn-on-dark-ghost" href="/facile">Mode facile : photo et voix</a></div>
    <ul class="trust">
      <li>${ICON.lock}Aucune donnée envoyée : calcul dans votre navigateur</li>
      <li>${ICON.check}SMIC 12,51 € au 1er décembre 2026</li>
      <li>${ICON.check}CDI, CDD, intérim, temps partiel</li>
    </ul>
  </div>
</section>

<section class="tool" id="verificateur" aria-labelledby="t-outil">
  <div class="wrap">
    <h2 id="t-outil" class="sr-only">Vérificateur de fiche de paie</h2>
    <noscript><div class="card"><strong>JavaScript est nécessaire</strong> pour le calcul, qui s'exécute entièrement dans votre navigateur. Aucune donnée n'est envoyée. Consultez en attendant le <a href="/verifier-sa-fiche-de-paie">guide pour vérifier sa fiche de paie</a>.</div></noscript>
    <div class="tool-grid">
      <form class="form-col" id="form" novalidate autocomplete="off">
        <div class="card">
          <h2><span class="step-n">1</span>Votre contrat</h2>
          <p class="sub">Ces informations figurent sur votre contrat et votre bulletin. Les valeurs affichées sont un exemple : remplacez-les par les vôtres.</p>
          <fieldset class="row">
            <legend>Type de contrat</legend>
            <div class="seg" role="radiogroup" aria-label="Type de contrat">
              <label><input type="radio" name="type" value="cdi" checked><span>CDI</span></label>
              <label><input type="radio" name="type" value="cdd"><span>CDD</span></label>
              <label><input type="radio" name="type" value="interim"><span>Intérim</span></label>
            </div>
          </fieldset>
          <div class="row two">
            <div><label for="mois">Mois du bulletin</label><select id="mois" name="mois"></select></div>
            <div><label for="annee">Année</label><select id="annee" name="annee"><option>2025</option><option>2026</option></select></div>
          </div>
          <fieldset class="row">
            <legend>Rémunération brute</legend>
            <div class="seg" role="radiogroup" aria-label="Mode de rémunération">
              <label><input type="radio" name="mode" value="mensuel" checked><span>Mensualisée</span></label>
              <label><input type="radio" name="mode" value="horaire"><span>Au taux horaire</span></label>
            </div>
          </fieldset>
          <div class="row two">
            <div id="f-mensuel"><label for="mensuel">Salaire mensuel brut</label><div class="unit" data-unit="€"><input type="text" id="mensuel" name="mensuel" inputmode="decimal" value="1 897,35" aria-describedby="e-mensuel"></div><div class="field-err" id="e-mensuel" role="alert"></div></div>
            <div id="f-taux" hidden><label for="taux">Taux horaire brut</label><div class="unit" data-unit="€/h"><input type="text" id="taux" name="taux" inputmode="decimal" value="12,51" aria-describedby="e-taux"></div><div class="field-err" id="e-taux" role="alert"></div></div>
            <div><label for="hebdo">Durée hebdomadaire du contrat</label><div class="unit" data-unit="h"><input type="text" id="hebdo" name="hebdo" inputmode="decimal" value="35" aria-describedby="e-hebdo"></div><div class="field-err" id="e-hebdo" role="alert"></div></div>
          </div>
        </div>

        <div class="card">
          <h2><span class="step-n">2</span>Vos heures travaillées</h2>
          <p class="sub">Une ligne par semaine (du lundi au dimanche). Les heures supplémentaires se comptent par semaine (Code du travail L3121-29). Exemple : 39 ou 37,5.</p>
          <div class="weeks" id="weeks"></div>
          <div class="actions tight"><button type="button" class="btn btn-sm" id="add-week">Ajouter une semaine</button></div>
          <div class="field-err" id="e-semaines" role="alert"></div>
        </div>

        <div class="card">
          <h2><span class="step-n">3</span>Primes et frais</h2>
          <div class="row two">
            <div><label for="primes">Primes soumises à cotisations<span class="hint">Prime d'ancienneté, 13e mois, avantages en nature… (total du mois)</span></label><div class="unit" data-unit="€"><input type="text" id="primes" name="primes" inputmode="decimal" placeholder="0" aria-describedby="e-primes"></div><div class="field-err" id="e-primes" role="alert"></div></div>
            <div><label for="frais">Remboursements de frais<span class="hint">Panier, transport… non soumis à cotisations</span></label><div class="unit" data-unit="€"><input type="text" id="frais" name="frais" inputmode="decimal" placeholder="0" aria-describedby="e-frais"></div><div class="field-err" id="e-frais" role="alert"></div></div>
          </div>
          <div id="fin-block" hidden>
            <div class="sub-block">
              <label class="check"><input type="checkbox" id="avec_fin" name="avec_fin"><span>Dernier bulletin du contrat : indemnité de fin<small id="fin-hint">10 % du brut (L1243-8 en CDD, L1251-32 en intérim)</small></span></label>
              <div id="taux-fin-row" hidden class="row"><div><label for="taux_fin">Taux de l'indemnité de fin</label><select id="taux_fin" name="taux_fin"><option value="10">10 % (taux légal)</option><option value="6">6 % (si votre convention le prévoit, avec contreparties de formation)</option></select></div></div>
              <label class="check" id="iccp-row" hidden><input type="checkbox" id="avec_iccp" name="avec_iccp"><span>Congés payés non pris à indemniser (ICCP)<small>10 % du brut, indemnité de fin comprise (service-public F24661)</small></span></label>
            </div>
          </div>
        </div>

        <div class="card">
          <h2><span class="step-n">4</span>Votre situation</h2>
          <label class="check"><input type="checkbox" id="cadre" name="cadre"><span>Cadre<small>Ajoute la cotisation APEC (0,024 %)</small></span></label>
          <label class="check"><input type="checkbox" id="alsace" name="alsace"><span>Je travaille en Alsace-Moselle<small>Cotisation maladie supplémentaire de 1,30 %</small></span></label>
          <details class="more"><summary>Options avancées : mutuelle, prélèvement à la source, heures sup exonérées</summary>
            <div class="row two mt12">
              <div><label for="mutuelle">Mutuelle et prévoyance (part salarié)<span class="hint">Montant du mois sur votre bulletin</span></label><div class="unit" data-unit="€"><input type="text" id="mutuelle" name="mutuelle" inputmode="decimal" placeholder="0" aria-describedby="e-mutuelle"></div><div class="field-err" id="e-mutuelle" role="alert"></div></div>
              <div><label for="pas">Taux de prélèvement à la source<span class="hint">Indiqué sur votre bulletin</span></label><div class="unit" data-unit="%"><input type="text" id="pas" name="pas" inputmode="decimal" placeholder="0" aria-describedby="e-pas"></div><div class="field-err" id="e-pas" role="alert"></div></div>
            </div>
            <label class="check"><input type="checkbox" id="hs_exo" name="hs_exo"><span>Exonération d'impôt des heures supplémentaires<small>Plafond de 7 500 € par an (service-public F2391). Calcul approché.</small></span></label>
            <div class="row" id="hs-deja-row" hidden><div><label for="hs_exo_deja">Déjà exonéré depuis janvier</label><div class="unit" data-unit="€"><input type="text" id="hs_exo_deja" name="hs_exo_deja" inputmode="decimal" placeholder="0" aria-describedby="e-hs_exo_deja"></div><div class="field-err" id="e-hs_exo_deja" role="alert"></div></div></div>
          </details>
        </div>

        <div class="card">
          <h2><span class="step-n">5</span>Votre bulletin <span class="badge">facultatif</span></h2>
          <p class="sub">Recopiez les montants de votre fiche de paie pour les comparer à l'estimation.</p>
          <div class="row three">
            <div><label for="b_brut">Salaire brut</label><div class="unit" data-unit="€"><input type="text" id="b_brut" name="b_brut" inputmode="decimal" placeholder="ex. 1 897,35" aria-describedby="e-b_brut"></div><div class="field-err" id="e-b_brut" role="alert"></div></div>
            <div><label for="b_netav">Net avant impôt</label><div class="unit" data-unit="€"><input type="text" id="b_netav" name="b_netav" inputmode="decimal" placeholder="ex. 1 501,93" aria-describedby="e-b_netav"></div><div class="field-err" id="e-b_netav" role="alert"></div></div>
            <div><label for="b_netpaye">Net à payer</label><div class="unit" data-unit="€"><input type="text" id="b_netpaye" name="b_netpaye" inputmode="decimal" placeholder="ex. 1 501,93" aria-describedby="e-b_netpaye"></div><div class="field-err" id="e-b_netpaye" role="alert"></div></div>
          </div>
        </div>
      </form>

      <section class="results-col" id="resultats" aria-labelledby="t-res" tabindex="-1">
        <div class="card" id="results" aria-live="polite">
          <h2 id="t-res">Résultat</h2>
          <p class="empty">Renseignez le formulaire : le calcul s'affiche ici, en direct.</p>
        </div>
      </section>
    </div>
  </div>
</section>
<a class="sticky-bar" id="sticky" href="#resultats" hidden><span>Brut attendu <b class="num" id="sticky-brut">—</b></span><span>Voir le détail ↓</span></a>

<section class="section">
  <div class="wrap">
    <h2>Comment ça marche</h2>
    <p class="lead">Trois étapes, deux minutes, sans inscription.</p>
    <div class="cols c3">
      <div class="tile"><div class="ico">${ICON.file}</div><h3>1. Décrivez votre contrat</h3><p>Type de contrat, mois, salaire ou taux horaire, durée hebdomadaire et heures travaillées semaine par semaine.</p></div>
      <div class="tile"><div class="ico">${ICON.scale}</div><h3>2. Obtenez le calcul détaillé</h3><p>Brut, majorations des heures supplémentaires, indemnités de fin de contrat, cotisations ligne par ligne, CSG, CRDS et net estimé.</p></div>
      <div class="tile"><div class="ico">${ICON.check}</div><h3>3. Comparez à votre bulletin</h3><p>Chaque écart est chiffré. S'il en manque, un brouillon de lettre cite les articles du Code du travail.</p></div>
    </div>
  </div>
</section>

<section class="section">
  <div class="wrap">
    <h2>Nouveau : Mon espace, sur votre téléphone</h2>
    <p class="lead">Tout votre dossier de paie au même endroit. Rien n'est envoyé à nos serveurs : tout reste dans votre téléphone.</p>
    <div class="cols c3">
      <div class="tile"><div class="ico">${ICON.check}</div><h3>100 fiches d'un coup</h3><p>Un PDF de 100 pages, plusieurs PDF ou un ZIP de photos. Le résultat : ce qui manque peut-être, mois par mois, le plus important d'abord, avec la loi derrière chaque point.</p></div>
      <div class="tile"><div class="ico">${ICON.lock}</div><h3>Pointer chaque jour, en un geste</h3><p>« Je commence », « J'arrête », ou « Comme d'habitude ». Chaque journée est scellée : votre relevé d'heures montre s'il a été modifié.</p></div>
      <div class="tile"><div class="ico">${ICON.book}</div><h3>Votre contrat compte</h3><p>Taux horaire et heures du contrat, depuis une photo, un PDF ou quatre questions. Chaque fiche est comparée au contrat et à la loi.</p></div>
    </div>
    <p class="mt20"><a class="btn" href="/app">Ouvrir Mon espace</a></p>
  </div>
</section>
<section class="section alt">
  <div class="wrap">
    <h2>Une estimation que vous pouvez vérifier</h2>
    <p class="lead">Un outil de paie ne vaut que par ses preuves. Voici les nôtres.</p>
    <div class="cols c3">
      <div class="tile"><div class="ico">${ICON.book}</div><h3>Sources officielles citées</h3><p>SMIC (Service Public, vérifié le 1er décembre 2026), plafond de la Sécurité sociale, taux de service-public.gouv.fr, articles du Code du travail. Tout est listé sur la <a href="/methode">page Méthode</a>.</p></div>
      <div class="tile"><div class="ico">${ICON.check}</div><h3>Testé contre une référence indépendante</h3><p>Plus de 1 500 cas calculés séparément en Python, comparés au centime, plus les montants publiés par le ministère du Travail (SMIC net : 1 477,93 €).</p></div>
      <div class="tile"><div class="ico">${ICON.lock}</div><h3>Vos données restent chez vous</h3><p>Aucun envoi, aucun compte, aucun traceur, aucun stockage. La politique de sécurité du site interdit toute connexion sortante.</p></div>
    </div>
  </div>
</section>

<section class="section">
  <div class="wrap faq">
    <h2>Questions fréquentes</h2>
${faq.map(([q, a]) => `    <details><summary>${q}</summary><p>${a}</p></details>`).join("\n")}
    <p class="mt20"><a href="/verifier-sa-fiche-de-paie">Lire le guide complet : comment vérifier sa fiche de paie</a></p>
  </div>
</section>
</main>
<div id="toast" class="toast" role="status" hidden></div>
<dialog id="dlg" aria-labelledby="dlg-t"><div class="dlg-in">
  <h2 id="dlg-t">Brouillon de lettre de réclamation</h2>
  <p class="sub">Relisez, complétez les crochets, puis envoyez-la vous-même (de préférence en recommandé avec accusé de réception). Rien n'a été envoyé.</p>
  <label for="letter" class="sr-only">Texte de la lettre</label>
  <textarea id="letter" rows="16" spellcheck="true"></textarea>
  <div class="actions"><button type="button" class="btn btn-primary" id="copy-letter">Copier la lettre</button><button type="button" class="btn" id="close-dlg">Fermer</button></div>
</div></dialog>
<script type="module" src="/js/app.js"></script>
` + footer();

// ---------------------------------------------------------------- GUIDE
const guideFaq = [
  ["Comment savoir si mon salaire respecte le SMIC ?", "Divisez votre salaire brut mensuel par le nombre d'heures payées (151,67 h pour 35 h par semaine). Le résultat doit être au moins égal au SMIC horaire brut : 12,02 € de janvier à mai 2026, 12,31 € de juin à novembre 2026, 12,51 € depuis le 1er décembre 2026."],
  ["Mes heures supplémentaires sont-elles bien majorées ?", "À défaut d'accord collectif, les 8 premières heures supplémentaires de la semaine (de la 36e à la 43e) sont majorées de 25 % et les suivantes de 50 %."],
  ["Quel est le montant de la prime de précarité ?", "Elle est égale à 10 % de la rémunération brute totale versée pendant le CDD, ou 6 % si un accord le prévoit avec des contreparties de formation. En intérim, l'indemnité de fin de mission est de 10 %."],
  ["Comment l'indemnité de congés payés est-elle calculée en fin de CDD ?", "Elle est égale au dixième de la rémunération brute totale, indemnité de fin de contrat comprise. Pour 18 300 € de salaires et 1 830 € de prime de précarité, elle est de 2 013 €."],
  ["Combien de temps ai-je pour réclamer un salaire non payé ?", "Trois ans à compter du jour où le salarié a connu ou aurait dû connaître les faits (Code du travail L3245-1)."],
];
const guide = head({
  title: "Vérifier sa fiche de paie : guide 2026 (brut, SMIC, cotisations, net)",
  desc: "Guide pour vérifier sa fiche de paie en 2026 : SMIC 12,51 €, heures supplémentaires, cotisations salariales, CSG, CDD, intérim et que faire en cas d'erreur.",
  path: "/verifier-sa-fiche-de-paie", og: "article",
  ld: jsonld({
    "@context": "https://schema.org", "@graph": [
      { "@type": "Article", headline: "Vérifier sa fiche de paie : guide 2026", inLanguage: "fr", dateModified: LASTMOD, datePublished: "2026-11-16",
        mainEntityOfPage: ORIGIN + "/verifier-sa-fiche-de-paie", author: { "@type": "Organization", name: "NOVARYS" }, publisher: { "@type": "Organization", name: "NOVARYS" }, image: ORIGIN + "/icons/og-image.png" },
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Paie Juste", item: ORIGIN + "/" },
        { "@type": "ListItem", position: 2, name: "Vérifier sa fiche de paie", item: ORIGIN + "/verifier-sa-fiche-de-paie" } ] },
      { "@type": "FAQPage", mainEntity: guideFaq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
    ] }),
}) + header("/verifier-sa-fiche-de-paie") + `<main id="contenu"><div class="wrap"><article class="prose">
<p class="crumbs"><a href="/">Paie Juste</a> › Vérifier sa fiche de paie</p>
<h1>Vérifier sa fiche de paie : le guide 2026</h1>
<p class="meta">Mis à jour le 5 décembre 2026 · Salariés du privé (CDI, CDD, intérim) · Sources officielles citées</p>
<p>Une heure supplémentaire oubliée, un taux de cotisation erroné, une prime de précarité mal calculée : sur un bulletin, l'erreur ne saute pas aux yeux. Ce guide explique, dans l'ordre, ce qu'il faut contrôler. Vous pouvez aussi <a href="/#verificateur">lancer le calcul automatique</a>.</p>

<h2>1. Les trois montants à repérer</h2>
<ul>
<li><strong>Le salaire brut</strong> : le salaire de base, les majorations d'heures supplémentaires, les primes et, en fin de contrat, les indemnités.</li>
<li><strong>Le net avant impôt</strong> : le brut moins les cotisations salariales et la CSG/CRDS.</li>
<li><strong>Le net à payer</strong> : le net avant impôt moins le prélèvement à la source, plus les remboursements de frais.</li>
</ul>

<h2>2. Vérifier le brut</h2>
<h3>Le taux horaire doit respecter le SMIC</h3>
<table><caption>SMIC horaire brut en métropole</caption><thead><tr><th>Période</th><th class="r">SMIC horaire</th><th class="r">Mensuel (35 h)</th></tr></thead><tbody>
<tr><td>Janvier à décembre 2025</td><td class="r">11,88 €</td><td class="r">1 801,80 €</td></tr>
<tr><td>1er janvier au 31 mai 2026</td><td class="r">12,02 €</td><td class="r">1 823,03 €</td></tr>
<tr><td>1er juin au 30 novembre 2026</td><td class="r">12,31 €</td><td class="r">1 867,02 €</td></tr>
<tr><td>Depuis le 1er décembre 2026</td><td class="r">12,51 €</td><td class="r">1 897,35 €</td></tr></tbody></table>
<p>Source : <a href="https://www.urssaf.fr/accueil/outils-documentation/taux-baremes/montant-smic.html" rel="noopener">Urssaf, montant du Smic</a> et arrêté du 22 mai 2026. Un apprenti, un salarié de moins de 18 ans sans six mois de pratique ou un salarié de Mayotte relèvent d'autres montants.</p>
<h3>Les heures supplémentaires sont majorées</h3>
<p>La durée légale est de 35 heures par semaine. À défaut d'accord, chaque heure de la 36e à la 43e est payée +25 %, et à partir de la 44e +50 % (<a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F2391" rel="noopener">service-public.gouv.fr, F2391</a>). Elles se comptent semaine par semaine, pas sur le mois. À temps partiel, les heures complémentaires sont majorées de 10 % jusqu'au dixième de la durée du contrat, puis de 25 % (L3123-29).</p>

<h2>3. Vérifier les cotisations salariales 2026</h2>
<table><caption>Taux salariaux du secteur privé, 2026</caption><thead><tr><th>Cotisation</th><th>Assiette mensuelle</th><th class="r">Taux</th></tr></thead><tbody>
<tr><td>Vieillesse plafonnée</td><td>Jusqu'à 4 005 €</td><td class="r">6,90 %</td></tr>
<tr><td>Vieillesse déplafonnée</td><td>Tout le salaire</td><td class="r">0,40 %</td></tr>
<tr><td>Agirc-Arrco tranche 1</td><td>Jusqu'à 4 005 €</td><td class="r">3,15 %</td></tr>
<tr><td>CEG tranche 1</td><td>Jusqu'à 4 005 €</td><td class="r">0,86 %</td></tr>
<tr><td>CSG déductible / non déductible</td><td>98,25 % du brut (jusqu'à 16 020 €)</td><td class="r">6,80 % / 2,40 %</td></tr>
<tr><td>CRDS</td><td>98,25 % du brut (jusqu'à 16 020 €)</td><td class="r">0,50 %</td></tr></tbody></table>
<p>Sources : <a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F2302" rel="noopener">service-public.gouv.fr, F2302</a> et <a href="https://www.urssaf.fr/accueil/outils-documentation/taux-baremes/taux-cotisations-secteur-prive.html" rel="noopener">Urssaf, taux de cotisations</a>. Au-delà de 4 005 € bruts, s'ajoutent la tranche 2 Agirc-Arrco (8,64 %) et la CEG (1,08 %). Pour un salarié au SMIC (1 867,02 € brut), le net avant impôt est d'environ 1 477,93 € (<a href="https://travail-emploi.gouv.fr/revalorisation-du-smic-au-1er-juin-2026" rel="noopener">ministère du Travail</a>).</p>

<h2>4. CDD et intérim : les indemnités de fin</h2>
<ul>
<li><strong>Prime de précarité (CDD) ou indemnité de fin de mission (intérim)</strong> : 10 % de la rémunération brute totale, sauf CDI à l'issue du contrat, faute grave, rupture à l'initiative du salarié ou refus d'un CDI.</li>
<li><strong>Congés payés non pris</strong> : un dixième de la rémunération brute, indemnité de fin comprise. Exemple officiel : 18 300 € de salaires, 1 830 € de prime, soit 2 013 € de congés payés (<a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F24661" rel="noopener">F24661</a>).</li>
</ul>

<h2>5. Que faire en cas d'erreur ?</h2>
<ol>
<li>Recalculez avec vos vraies heures et vos vraies données (convention collective, absences, primes).</li>
<li>Demandez des explications à votre employeur ou au service paie, par écrit.</li>
<li>Sans réponse, adressez une lettre recommandée. L'acceptation d'un bulletin sans protestation ne vaut pas renonciation au salaire dû (L3243-3).</li>
<li>Contactez l'inspection du travail, un syndicat, ou saisissez le conseil de prud'hommes. L'action en paiement du salaire se prescrit par trois ans (L3245-1).</li>
</ol>
<div class="note"><strong>Estimation, pas un conseil juridique.</strong> Une convention collective peut prévoir mieux que la loi. En cas de doute, demandez l'avis d'un professionnel.</div>

<div class="cta-band"><h2>Calculez votre bulletin en deux minutes</h2><p>Gratuit, sans compte, aucune donnée envoyée.</p><a class="btn btn-on-dark" href="/#verificateur">Vérifier ma fiche de paie</a></div>

<h2>Questions fréquentes</h2>
${guideFaq.map(([q, a]) => `<h3>${q}</h3>\n<p>${a}</p>`).join("\n")}
</article></div></main>
` + footer();

// ---------------------------------------------------------------- MÉTHODE
const rows = [
  ["SMIC horaire brut 2026", "12,02 € (1er janv.), 12,31 € (1er juin), 12,51 € (1er déc.)", "Urssaf, montant du Smic ; arrêté du 22 mai 2026 ; décret n° 2026-1082 du 25 novembre 2026", "https://www.urssaf.fr/accueil/outils-documentation/taux-baremes/montant-smic.html"],
  ["SMIC horaire brut 2025", "11,88 €", "Urssaf ; BOSS, table des paramètres", "https://boss.gouv.fr/portail/accueil/table-des-parametres/donnees-generales.html"],
  ["Plafond mensuel de la Sécurité sociale", "4 005 € (2026) ; 3 925 € (2025)", "Urssaf, plafonds de la Sécurité sociale", "https://www.urssaf.fr/accueil/outils-documentation/taux-baremes/plafonds-securite-sociale.html"],
  ["Vieillesse plafonnée / déplafonnée", "6,90 % jusqu'au plafond / 0,40 % sur tout le salaire", "service-public.gouv.fr F2302 ; Urssaf", "https://www.service-public.gouv.fr/particuliers/vosdroits/F2302"],
  ["Agirc-Arrco, CEG, CET", "T1 3,15 % + 0,86 % ; T2 (jusqu'à 8 plafonds) 8,64 % + 1,08 % ; CET 0,14 % au-delà du plafond", "service-public.gouv.fr F2302", "https://www.service-public.gouv.fr/particuliers/vosdroits/F2302"],
  ["CSG et CRDS", "9,2 % (dont 2,4 % non déductible) et 0,5 % sur 98,25 % du brut jusqu'à 4 plafonds, 100 % au-delà", "service-public.gouv.fr F2302 ; Urssaf", "https://www.urssaf.fr/accueil/outils-documentation/taux-baremes/taux-cotisations-secteur-prive.html"],
  ["APEC (cadres)", "0,024 % jusqu'à 4 plafonds", "service-public.gouv.fr F2302", "https://www.service-public.gouv.fr/particuliers/vosdroits/F2302"],
  ["Alsace-Moselle", "1,30 % sur tout le salaire", "Urssaf ; Régime local d'assurance maladie", "https://www.urssaf.fr/accueil/employeur/cotisations/liste-cotisations/maladie-maternite-invalidite.html"],
  ["Heures supplémentaires", "+25 % de la 36e à la 43e heure, +50 % ensuite (à défaut d'accord)", "Code du travail L3121-36 ; service-public.gouv.fr F2391", "https://www.service-public.gouv.fr/particuliers/vosdroits/F2391"],
  ["Réduction de cotisations sur heures sup", "11,31 % de la rémunération des heures supplémentaires", "service-public.gouv.fr F2391", "https://www.service-public.gouv.fr/particuliers/vosdroits/F2391"],
  ["Heures complémentaires", "+10 % jusqu'à 1/10 du contrat, +25 % au-delà (jusqu'à 1/3 si accord de branche étendu)", "Code du travail L3123-29 ; F2391", "https://www.service-public.gouv.fr/particuliers/vosdroits/F2391"],
  ["Indemnité de fin de CDD", "10 % du brut total (6 % possible par accord)", "L1243-8 ; service-public.gouv.fr F40", "https://www.service-public.gouv.fr/particuliers/vosdroits/F40"],
  ["Indemnité de fin de mission d'intérim", "10 % du brut total", "L1251-32 ; service-public.gouv.fr F11215", "https://www.service-public.gouv.fr/particuliers/vosdroits/F11215"],
  ["Congés payés en fin de CDD / mission", "10 % de (brut + indemnité de fin)", "service-public.gouv.fr F24661 ; L1251-19", "https://www.service-public.gouv.fr/particuliers/vosdroits/F24661"],
];
const methode = head({
  title: "Méthode, sources officielles et tests du calcul de paie | Paie Juste",
  desc: "Les règles de calcul de Paie Juste avec leur source officielle (Urssaf, service-public.gouv.fr, Code du travail), leurs limites et la méthode de test.",
  path: "/methode",
  ld: jsonld({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: "Paie Juste", item: ORIGIN + "/" },
    { "@type": "ListItem", position: 2, name: "Méthode et sources", item: ORIGIN + "/methode" } ] }),
}) + header("/methode") + `<main id="contenu"><div class="wrap"><article class="prose">
<p class="crumbs"><a href="/">Paie Juste</a> › Méthode et sources</p>
<h1>Méthode, sources officielles et tests</h1>
<p class="meta">Barèmes vérifiés sur les sites officiels le 5 décembre 2026 · Période couverte : janvier 2025 à décembre 2026 · Version 2.0</p>
<p>Paie Juste calcule un <strong>minimum légal estimé</strong>. Cette page liste chaque règle codée, sa source, ce qui n'est pas géré et la façon dont le calcul est testé.</p>

<h2>Règles codées et sources</h2>
<div class="table-scroll"><table><thead><tr><th>Règle</th><th>Valeur retenue</th><th>Source</th></tr></thead><tbody>
${rows.map(([a, b, c, u]) => `<tr><td>${a}</td><td>${b}</td><td><a href="${u}" rel="noopener">${c}</a></td></tr>`).join("\n")}
</tbody></table></div>

<h2>Intérim : calcul mission par mission (Mon espace)</h2>
<p>Dans « Mon espace », chaque ligne de vos fiches est lue sur le téléphone (aucune IA pour les PDF avec texte) et regroupée par <strong>mission</strong> (numéro de contrat, agence, client). Une mission qui s'étend sur plusieurs fiches ou plusieurs mois est additionnée ; deux missions le même mois restent séparées.</p>
<ul>
<li><strong>Chaque ligne</strong> : heures × taux écrit sur la ligne. Le taux peut différer d'une mission à l'autre et changer en cours de mission : ce n'est jamais une anomalie en soi, aucune moyenne n'est utilisée.</li>
<li><strong>Heures supplémentaires</strong> : comparées au taux normal de la même mission, +25 % ou +50 % (<a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F2391" rel="noopener">L3121-36</a>) ; en dessous de +10 % c'est sûr, entre +10 % et +25 % c'est « à vérifier » (un accord de branche peut prévoir moins, L3121-33). Nuit, dimanche et jour férié : seul le calcul heures × taux est refait, la majoration dépend de la convention.</li>
<li><strong>Indemnité de fin de mission</strong> : 10 % de la rémunération totale brute de la mission (<a href="https://code.travail.gouv.fr/code-du-travail/l1251-32" rel="noopener">L1251-32</a>), sauf exceptions (<a href="https://code.travail.gouv.fr/code-du-travail/l1251-33" rel="noopener">L1251-33</a> : CDI à la suite, rupture à l'initiative du salarié, faute grave, force majeure, saisonnier si un accord le prévoit, contrat de vacances scolaires). Absente et sans exception visible sur la fiche : 🟠 avec la question « la mission est-elle terminée ? » ; payée trop bas : 🔴 si le calcul est sûr.</li>
<li><strong>Congés payés</strong> : 10 % de la rémunération totale brute, indemnité de fin de mission comprise (<a href="https://code.travail.gouv.fr/code-du-travail/l1251-19" rel="noopener">L1251-19</a>). CDI intérimaire : ni l'une ni l'autre (<a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F34803" rel="noopener">L1251-58-4</a>).</li>
<li><strong>🔴 / 🟠</strong> : un écart n'est 🔴 que s'il est sûr et supérieur à 3 € (tolérance d'arrondi) ; sinon 🟠 avec l'information qui manque. Le montant en tête de page ne compte que les 🔴.</li>
<li><strong>Ticket de caisse</strong> : chaque fiche est aussi montrée comme un ticket (une ligne par rubrique, en mots simples : quantité × prix = montant, puis « ce qu'on vous retire », puis le net à payer). Les totaux sont ceux imprimés sur la fiche. Une puce ✓, 🟠 ou 🔴 indique si le recalcul (heures × taux, 10 % de fin de mission, 10 % de congés payés) colle. Aucune IA.</li>
</ul>

<h2>Méthode de calcul</h2>
<ol>
<li>Les heures de chaque semaine civile sont réparties en tranches : normales, heures complémentaires (+10 % puis +25 %) si le contrat est inférieur à 35 h, heures supplémentaires (+25 % jusqu'à 43 h, puis +50 %).</li>
<li>Pour un salaire mensualisé, le taux horaire est déduit du salaire : mensuel ÷ (heures contractuelles pondérées par leurs majorations × 52 ÷ 12). Les heures au-delà du contrat sont payées en plus.</li>
<li>Brut = base + heures complémentaires + heures supplémentaires + primes soumises. En CDD et en intérim, l'indemnité de fin s'ajoute (10 % du brut), puis les congés payés (10 % de brut + indemnité de fin).</li>
<li>Chaque cotisation est calculée sur son assiette (plafonds de 1, 4 et 8 fois le plafond mensuel) et arrondie au centime (demi supérieur), ligne par ligne.</li>
<li>Net avant impôt = brut − cotisations. Net à payer = net avant impôt − prélèvement à la source + frais.</li>
</ol>

<h2>Tests automatisés</h2>
<ul>
<li><strong>Référence indépendante</strong> : un second programme, écrit en Python à partir des textes officiels (fractions exactes), calcule 1 512 cas, dont des cas limites (zéro heure, très hauts salaires, temps partiel, CDD, intérim, Alsace-Moselle). Le moteur du site doit retrouver chaque montant <strong>au centime</strong>.</li>
<li><strong>Valeurs publiées par les autorités</strong> : SMIC net de 1 477,93 € (ministère du Travail), exemple officiel de congés payés de CDD de 2 013 € (service-public.gouv.fr F24661), SMIC horaire de chaque période.</li>
<li><strong>Navigateur</strong> : parcours complet dans un vrai navigateur (ordinateur et mobile), saisies invalides, absence de toute requête sortante, en-têtes de sécurité, liens.</li>
</ul>

<h2 id="espace">Mon espace : les règles contrôlées et leurs sources</h2>
<p>Liens ouverts et relus le ${DATE_SOURCES}. « À vérifier » signale une règle qui dépend d'un accord, d'une convention ou de votre contrat : l'outil la signale sans l'ajouter au total sûr.</p>
<ul>
${Object.values(SOURCES).map((x) => `<li>${x.t} <a href="${x.url}" rel="noopener">Source</a></li>`).join("\n")}
</ul>
<p>Hypothèses : la semaine va du lundi au dimanche ; une semaine compte dans le mois où elle se termine ; le compteur d'heures sup suppose 35 h par semaine (ou les heures de votre contrat).</p>
<h2>Ce que le calculateur ne fait pas</h2>
<ul>
<li>Il ne connaît pas votre <strong>convention collective</strong> ni vos accords d'entreprise, qui peuvent prévoir des taux, des primes ou des seuils différents.</li>
<li>Pas de forfait jours, apprentis, salariés de moins de 18 ans, Mayotte, régimes spéciaux, taux de cotisation réduits, avantages en nature détaillés, jours fériés, travail de nuit, de dimanche, absences et maladie (la mensualisation est supposée complète).</li>
<li>La CSG est calculée sur le seul salaire brut saisi : les contributions patronales de prévoyance et de mutuelle, qui entrent dans l'assiette réelle, ne sont pas connues.</li>
<li>L'exonération d'impôt des heures supplémentaires est une <strong>approximation</strong> ; l'employeur l'applique réellement via la déclaration sociale nominative.</li>
<li>Les barèmes 2025 reprennent les taux salariaux 2026 (inchangés) avec le plafond et le SMIC de 2025. Les barèmes de 2027 ne sont pas inclus.</li>
</ul>

<h2>Signaler une erreur</h2>
<p>Une valeur vous semble fausse ? Ouvrez un signalement sur le <a href="${REPO}/issues" rel="noopener">dépôt public du projet</a> en citant la source officielle. Les taux changent chaque 1er janvier, parfois en cours d'année (le SMIC a changé deux fois en 2026) : l'outil refuse les mois non couverts plutôt que d'afficher un montant faux.</p>
<p class="note"><strong>Avertissement.</strong> Résultat indicatif, sans valeur de bulletin de paie ni de conseil juridique.</p>
</article></div></main>
` + footer();

// ---------------------------------------------------------------- CONFIDENTIALITÉ
const conf = head({
  title: "Confidentialité et mentions légales | Paie Juste",
  desc: "Vos données de paie restent dans votre téléphone. Photos lues par IA sans conservation. Mentions légales de Paie Juste.",
  path: "/confidentialite",
}) + header("") + `<main id="contenu"><div class="wrap"><article class="prose">
<p class="crumbs"><a href="/">Paie Juste</a> › Confidentialité et mentions légales</p>
<h1>Confidentialité et mentions légales</h1>
<p class="meta">Dernière mise à jour : 5 décembre 2026</p>
<h2>Vos données de paie</h2>
<p>Dans le vérificateur, les informations saisies (salaire, heures, montants du bulletin) sont traitées <strong>uniquement dans votre navigateur</strong>. Elles ne sont ni transmises à un serveur, ni enregistrées (ni cookie, ni stockage local, ni IndexedDB). Fermer ou actualiser l'onglet les efface. Le bouton « Copier » ne copie que dans le presse-papier de votre appareil.</p>
<p>Le site n'utilise aucun outil de mesure d'audience, aucune publicité et aucun service tiers (pas de police, de script ou d'image externes). Une politique de sécurité du contenu (<code>connect-src 'none'</code>) interdit à la page d'émettre une requête réseau.</p>
<h2 id="facile">Mode facile (photo de la fiche)</h2>
<p>Le <a href="/facile">mode facile</a> est le seul endroit où une donnée quitte votre appareil, et seulement si vous prenez ou choisissez une photo. La photo est réduite et ré-encodée dans votre navigateur (ce qui retire ses métadonnées : lieu, appareil), puis envoyée à notre service de lecture hébergé chez Cloudflare, qui la fait lire par un modèle d'IA de Cloudflare (Workers AI) pour en lire les nombres ; le calcul a lieu sur les serveurs de Cloudflare, qui peuvent se trouver hors de l'Union européenne. Le service ne conserve ni la photo ni son contenu, et ne les écrit dans aucun journal : il renvoie seulement les nombres utiles au calcul. Selon sa politique, Cloudflare ne conserve pas les photos ni les réponses de l'IA une fois la lecture rendue et ne s'en sert pas pour entraîner des modèles (<a href="https://developers.cloudflare.com/workers-ai/platform/data-usage/" rel="noopener">politique de Cloudflare</a>). Vous pouvez cacher votre nom et votre numéro de sécurité sociale avant la photo : ils ne servent pas au calcul.</p>
<p>Pour limiter les abus, le service compte les demandes par adresse IP. L'adresse n'est pas enregistrée en clair : seule une empreinte chiffrée (HMAC), effacée après 48 heures, et des compteurs anonymes (nombre de demandes et de jetons consommés par jour) sont conservés. Les questions, le calcul, le résultat et la lettre restent dans votre navigateur. Si vous utilisez la dictée vocale, le son est traité par le service vocal de votre téléphone (Google ou Apple), selon leurs conditions. Le mode complet du vérificateur, lui, n'envoie rien.</p>
<h2 id="app">Mon espace (pointage, contrat, lot de fiches)</h2>
<p>Dans <a href="/app">Mon espace</a>, vos pointages, votre contrat et les résultats de vos fiches sont enregistrés <strong>dans votre téléphone uniquement</strong> (stockage local du navigateur), pour les retrouver le lendemain. Ils ne sont jamais envoyés à nos serveurs. Le bouton « Sauvegarder (fichier) » crée un fichier que vous gardez ; « Restaurer » le relit et vérifie qu'il n'a pas été modifié ; « Tout effacer de ce téléphone » supprime tout.</p>
<h2 id="compte">Compte chiffré (facultatif)</h2>
<p>Si vous créez un compte dans Mon espace, les chiffres de vos fiches et leurs résultats sont <strong>chiffrés sur votre téléphone</strong> (AES-GCM 256) avant d'être envoyés à notre service hébergé chez Cloudflare. La clé de chiffrement est tirée d'une clé de récupération créée sur votre téléphone : elle ne nous est jamais transmise. Nous ne gardons qu'un identifiant opaque, l'empreinte de votre clé de connexion et un texte chiffré illisible : ni nom, ni adresse e-mail, ni montant, ni matricule. Personne, nous compris, ne peut relire vos données.</p>
<p>Conséquence : si vous perdez votre clé de récupération et changez d'appareil, vos données en ligne ne peuvent pas être récupérées. Vous pouvez supprimer votre compte et toutes ses données en ligne à tout moment depuis Mon espace (suppression immédiate de la base). Le contenu des données n'est jamais écrit dans un journal ; le nombre de tentatives de connexion est limité. Sans compte, rien n'est envoyé.</p>
<p>Les fiches en PDF qui contiennent du texte sont lues <strong>dans votre téléphone</strong>, sans réseau. Seules les photos et les PDF scannés sont envoyés, un par un, au service de lecture décrit ci-dessous, qui ne les conserve pas et n'écrit pas leur contenu dans ses journaux. Il compte seulement le nombre de lectures du jour, pour rester dans la limite gratuite ; quand elle est atteinte, les pages attendent le lendemain dans votre téléphone.</p>
<h2>Données techniques de l'hébergeur</h2>
<p>Comme tout site web, l'hébergeur reçoit l'adresse IP et les informations techniques de votre navigateur pour servir les pages, et peut les conserver dans ses journaux selon sa propre politique (<a href="https://www.cloudflare.com/privacypolicy/" rel="noopener">Cloudflare</a>). L'éditeur n'a pas accès à vos saisies et n'exploite pas ces journaux.</p>
<h2>Vos droits</h2>
<p>Aucune donnée personnelle n'étant collectée par l'éditeur, il n'y a rien à consulter, rectifier ou effacer côté Paie Juste. Pour toute question, ouvrez un signalement sur le <a href="${REPO}/issues" rel="noopener">dépôt public</a>. Vous pouvez saisir la <a href="https://www.cnil.fr/fr/plaintes" rel="noopener">CNIL</a> pour toute réclamation.</p>
<h2>Mentions légales</h2>
<p><strong>Éditeur :</strong> NOVARYS, SIRET 132 896 812 00014.<br>
<strong>Contact :</strong> via le <a href="${REPO}/issues" rel="noopener">dépôt public du projet</a>.<br>
<strong>Hébergeur :</strong> Cloudflare, Inc., 101 Townsend Street, San Francisco, CA 94107, États-Unis (Cloudflare Pages).<br>
<strong>Licence du code :</strong> MIT. Les textes et barèmes cités appartiennent à leurs sources officielles.</p>
<h2>Limite de responsabilité</h2>
<p>Paie Juste fournit une estimation à titre indicatif d'après des barèmes publics. Elle ne remplace ni un bulletin de paie, ni un professionnel de la paie, ni un avis juridique, et ne tient pas compte de votre convention collective. Les montants affichés n'engagent pas l'éditeur.</p>
</article></div></main>
` + footer();

// ---------------------------------------------------------------- 404
const notfound = head({
  title: "Page introuvable | Paie Juste", desc: "Cette page n'existe pas.", path: "/404", robots: "noindex, follow",
}) + header("") + `<main id="contenu"><div class="wrap"><article class="prose">
<h1>Page introuvable</h1>
<p>Cette adresse n'existe pas ou a changé. Retournez au <a href="/">vérificateur de fiche de paie</a> ou lisez le <a href="/verifier-sa-fiche-de-paie">guide</a>.</p>
</article></div></main>
` + footer();

// ---------------------------------------------------------------- mode facile (photo + voix)
const facile = head({
  title: "Paie Juste facile : vérifier sa fiche de paie avec une photo et la voix",
  desc: "Prenez votre fiche de paie en photo : Paie Juste la lit, pose des questions Oui/Non à voix haute et dit si votre paie semble juste. Gros boutons, 4 langues.",
  path: "/facile", css: "/css/facile.css",
}) + `<body>
<header class="haut">
  <a class="logo" href="/facile" aria-label="Paie Juste facile, recommencer"><svg viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="10" fill="#0a3d91"/><path d="M10 21l7 7 13-15" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Paie Juste</span></a>
  <a class="complet" href="/">Mode complet</a>
</header>
<main id="contenu">
<div id="app" aria-live="off">
<noscript><p class="valeur">Cette page a besoin de JavaScript. Utilisez le <a href="/verifier-sa-fiche-de-paie">guide</a>.</p></noscript>
</div>
<p id="annonce" class="sr-only" aria-live="polite"></p>
<footer class="pied">
  <p>Photo : lue par une IA de Cloudflare (Workers AI), via notre serveur, puis oubliée. Paie Juste n'enregistre ni la photo ni les chiffres. Cloudflare ne conserve pas la photo après la lecture et ne s'en sert pas pour entraîner ses modèles.</p>
  <p>Les questions, le calcul, le résultat et la lettre restent sur votre téléphone. La dictée vocale utilise le service de votre téléphone (Google ou Apple).</p>
  <p><a href="/confidentialite#facile">Confidentialité</a> · <a href="/methode">Méthode et sources</a> · <a href="/">Mode complet</a></p>
  <p>Estimation d'après les barèmes officiels 2025-2026, pas un conseil juridique. Édité par NOVARYS.</p>
</footer>
</main>
<nav class="barre" aria-label="Aide">
  <button class="btn ecouter" id="ecouter" type="button" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 010 7M19 5a10 10 0 010 14"/></svg><span>Réécouter</span></button>
  <button class="btn btn-blanc" id="retour" type="button" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg><span>Retour</span></button>
</nav>
<script type="module" src="/js/facile.js"></script>
</body>
</html>
`;

const pages = { "index.html": home, "verifier-sa-fiche-de-paie.html": guide, "methode.html": methode, "confidentialite.html": conf, "404.html": notfound, "facile.html": facile };
for (const [f, html] of Object.entries(pages)) fs.writeFileSync(OUT + f, html);

const urls = [["/", "1.0"], ["/facile", "0.9"], ["/verifier-sa-fiche-de-paie", "0.9"], ["/methode", "0.6"], ["/confidentialite", "0.3"]];
fs.writeFileSync(OUT + "sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, p]) => `  <url>\n    <loc>${ORIGIN}${u}</loc>\n    <lastmod>${LASTMOD}</lastmod>\n    <priority>${p}</priority>\n  </url>`).join("\n")}\n</urlset>\n`);
fs.writeFileSync(OUT + "robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);
console.log("pages générées :", Object.keys(pages).join(", "));
