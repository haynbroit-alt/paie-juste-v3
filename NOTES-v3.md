# Paie Juste v3 — état au 5 décembre 2026, 11 h 15 (heure de Paris)

- Aperçu : https://v3.paie-juste.pages.dev/app (déploiement 0a4c575f). La production https://paie-juste.pages.dev sert toujours la v1 (même contenu, au md5 près).
- Worker paie-juste-lecture mis à jour vers la v3 à 11 h 03 (heure de Paris). Seul secret présent : SEL. Aucune clé Anthropic, donc les photos ne passent que par Workers AI.
- Netlify (v1, Claude Code) copié dans archive/netlify/. Ses JS et CSS sont identiques octet pour octet à la v1 (site/). Relevés Claude dans archive/claude/.
- Tests : bash tests/run_all.sh (Python 1512 cas, moteur 1550, mois 4830, fiche 21, worker 49, e2e 101, facile 58, v3 30, appli 46, mesure du lot).
- En ligne : BASE_URL=https://v3.paie-juste.pages.dev node tests/e2e_app.mjs | tests/lot/mesure.mjs | tests/a11y.mjs. tests/live_photos.mjs consomme environ 1 330 neurones.
- Relecture juridique : tests/review/ (reponse.md, decisions.md), coûts dans tests/lot/couts_review.jsonl.
- Déploiement : CHECK=1 BRANCH=v3 node tools/make_deploy.mjs, puis exécuter deploy/check-missing.js, écrire deploy/manquants.json, et lancer BRANCH=v3 node tools/make_deploy.mjs.

## Correctif « lectures pas crédibles » (5 déc. 2026)
- Cause du « 1,00 €/h » : une fiche dont la seule ligne était un CET payé (base 358,500 × taux 1,000 = 358,50 €) a été lue par l'IA comme 358,5 h à 1,00 €/h → faux « sous le SMIC » de 3 900,48 €. Pas une fusion de deux fiches.
- Les PDF avec texte partaient à l'IA car le lecteur local ne connaissait pas ce format (période sur 2 lignes, rubriques de plusieurs contrats, colonne calendrier, fiche sur 2 pages). `bulletin.js` + `lot.js:fusionnerSuites` les lisent maintenant sur le téléphone.
- `fiche.js:verifierPlausibilite` : taux < 50 % du SMIC ou > 150 €/h, > 300 h, base ≠ heures × taux (×1,5 / ×0,5), brut ≠ somme des lignes, taux très différent des mois voisins → « à relire » 🟠, jamais dans le total sûr.
- Tolérance d'arrondi : base max(3 €, 3 c/h) ; autres lignes max(3 €, 0,5 %) ; jusqu'à 3× = « petit écart » 🟠 ; au-delà 🔴.
- Verdict 🟢/🟠/🔴 : le titre ne compte que les 🔴 ; les 🟠 sont à part ; correction en un geste (`corrigerChamp`, champ marqué `confirme`).
- Clé d'une fiche : employeur + matricule + période + brut + net + heures (deux fiches du même mois de deux matricules ne fusionnent pas).
- Tests : `tests/test_plausible.mjs` (47, données fictives). Aucune vraie fiche dans le dépôt.

## Calcul mission par mission (5 déc. 2026)
- Code : public/js/v3/missions.js (calcul), explication.js (texte en clair), bulletin.js (lireDetail), controles.js (branchement).
- Tests : tests/test_missions.mjs, tests/missions/ (15 scénarios fictifs, vérité Python indépendante), tests/run_all.sh.
- APERÇU (pas la production) : https://d2d5e87e.paie-juste.pages.dev (branche "missions"). Production et Netlify inchangés ; mise en production = accord explicite de le propriétaire.
- Retour arrière : rien à faire (la production n'a pas bougé). Sauvegarde du code avant : <dossier local>/v3-backup-avant-missions.
- Captures mobile : shots-missions/m1..m5.

## Production — calcul mission par mission (5 déc. 2026, 15:50 heure de Paris)
- Approuvé par le propriétaire (« Oui, mets le calcul par mission en production »).
- Déploiement production : 9cadfbed-fc42-4310-b643-bda6719c4dc4 (branche main).
- URL : https://paie-juste.pages.dev/app et https://9cadfbed.paie-juste.pages.dev
- Identique à l'aperçu testé https://d2d5e87e.paie-juste.pages.dev (mêmes empreintes : missions.js fa9fad856fe05848dfe3c20ee391ed84, /app 3fcedad87be25f79a1cd4294fec5d079).
- Netlify non touché.
- Retour arrière (remet la v3.1) :
  POST /accounts/<ID_COMPTE_CLOUDFLARE>/pages/projects/paie-juste/deployments/94100aaf-54b4-442b-ab5b-e3a92516b9c4/rollback
  Script : deploy/rollback-94100aaf.js

## Ticket de caisse (5 déc. 2026, ~16:02 heure de Paris)
- Code : public/js/v3/ticket.js (ticket déterministe, 0 IA), bulletin.js (lecture des retenues groupées), app3.js + app3.css (affichage).
- Tests : tests/test_ticket.mjs, tests/missions/mesure_ticket.mjs (113/113 fiches fictives, totaux = brut et net au centime).
- APERÇU (pas la production) : https://ddbbdcaf.paie-juste.pages.dev (branche "ticket", déploiement ddbbdcaf-bc3a-4286-8d0e-e1f5563d43a2).
- Production inchangée : 9cadfbed-fc42-4310-b643-bda6719c4dc4. Netlify non touché. Mise en production = accord explicite de le propriétaire.
- Captures mobile : shots-ticket/t1-ticket-deux-missions.png, shots-ticket/t2-ticket-retenues-et-net.png.

## Production — ticket de caisse (5 déc. 2026, 16:04 heure de Paris)
- Approuvé par le propriétaire. Déploiement production : f5dba340-e600-40fe-beb9-eabf3f8e6010 (identique à l'aperçu ddbbdcaf ; ticket.js md5 d3284ddf8c52cd8097fffaad8a5cfe5c).
- Retour arrière : POST /accounts/<ID_COMPTE_CLOUDFLARE>/pages/projects/paie-juste/deployments/9cadfbed-fc42-4310-b643-bda6719c4dc4/rollback (deploy/rollback-9cadfbed.js).
- Copie du build ticket : <dossier local>/ticket-build-snapshot-public

## Comptes chiffrés (6 déc. 2026) — APERÇU SEULEMENT
- Aperçu final : https://4a6bb75f.paie-juste.pages.dev/app (déploiement 4a6bb75f-f639-4fde-9622-d999188b1f0f, branche comptes). Production inchangée : f5dba340-e600-40fe-beb9-eabf3f8e6010.
- Worker https://paie-juste-comptes.lasto.workers.dev ; D1 paie-juste-comptes <ID_BASE_D1> (comptes, sessions, elements, tentatives). Code : worker/comptes.js, public/js/v3/comptes.js, app3.js (carte « Mon compte chiffré »).
- Chiffrement de bout en bout : clé PJ1-… aléatoire sur l'appareil, HKDF -> id, clé de connexion, AES-GCM-256, HMAC des noms. Le serveur ne voit que du chiffré (blocs de 2 Ko).
- Connexion par code e-mail : NON faite (Workers Gratuit n'envoie qu'à des adresses vérifiées ; Workers Payant requis). Connexion par clé de récupération à la place.
- Tests : tests/test_comptes.mjs (10), tests/comptes/e2e_comptes.mjs creer (19) / supprimer (4) avec BASE_URL=aperçu ; tests/run_all.sh vert. Analyse D1 : tests/comptes/dump-d1-analyse.json.
- Captures : shots-comptes/c1, c2.
- Corrigé au passage : texte « null » affiché par replaceChildren (carte compte + liste des compteurs de lecture, ce dernier existe aussi en production, cosmétique).

## Production — comptes chiffrés, clé seule (6 déc. 2026, 13:34 heure de Paris)
- Approuvé par le propriétaire (« Oui, mets les comptes chiffrés avec la clé seule en production »). Pas de code e-mail, pas d'offre payante.
- Déploiement production : 9bedec65-e241-4dc9-a47b-e952ea9ad6b1 (branche main). URL : https://paie-juste.pages.dev/app et https://9bedec65.paie-juste.pages.dev
- Identique à l'aperçu testé https://4a6bb75f.paie-juste.pages.dev (mêmes empreintes : comptes.js eb1f496c609f2c519857cbb65f372fe4, ticket.js d3284ddf8c52cd8097fffaad8a5cfe5c, /app 6eb7d491ea1c6bf753f49e09961569e7).
- Worker et D1 inchangés : https://paie-juste-comptes.lasto.workers.dev, D1 <ID_BASE_D1>.
- Batterie locale `tests/run_all.sh` verte avant le déploiement. Contrôles en ligne : e2e_comptes creer 19/19, supprimer 4/4. Comptes de test connus ensuite supprimés (prod A déjà retiré par l'appli, prod B et reliquat aperçu B via l'API).
- Captures production : shots-prod-comptes/ (c0 accueil, c1 kit, c2 autre navigateur, c3 ticket). Ne pas recopier de clé depuis c1.
- Retour arrière (remet le ticket de caisse, sans les comptes) :
  POST /accounts/<ID_COMPTE_CLOUDFLARE>/pages/projects/paie-juste/deployments/f5dba340-e600-40fe-beb9-eabf3f8e6010/rollback
  Script : deploy/rollback-f5dba340.js
- Netlify non touché.
