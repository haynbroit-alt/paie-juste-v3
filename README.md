# Paie Juste v2

Vérificateur gratuit de fiche de paie (brut, cotisations, net, comparaison au bulletin, brouillon de lettre). Site statique, aucune dépendance d'exécution, aucune requête sortante, aucun stockage.

```
public/            site déployable (HTML généré, css/, js/, icons/, _headers, robots.txt, sitemap.xml)
  js/engine.js     moteur de calcul pur (fractions exactes, arrondi au centime)
  js/app.js        interface (DOM uniquement, aucun innerHTML)
tools/build.mjs    génère les pages HTML, le sitemap et robots.txt
tools/icons.mjs    génère les icônes et l'image de partage
tools/make_deploy.mjs  prépare le déploiement Cloudflare Pages (Direct Upload, branche « v2 » = aperçu)
tests/ref.py       RÉFÉRENCE INDÉPENDANTE en Python (fractions exactes) : génère tests/cases.json (1 512 cas)
tests/test_engine.mjs  compare le moteur à la référence, aux valeurs officielles, aux cas limites
tests/e2e.mjs      parcours navigateur (Playwright) : desktop, mobile, SEO, sécurité, accessibilité, liens
tests/shots.mjs    captures d'écran
tests/links_externes.sh  vérifie les liens officiels (réseau)
tests/run_all.sh   toute la batterie
```

Lancer : `tests/run_all.sh` (Node ≥ 20, Python 3, Playwright + Chromium).
Mettre à jour les barèmes : modifier `BAREMES` dans `public/js/engine.js` **et** `BAREMES` dans `tests/ref.py` depuis les sources officielles listées sur `/methode`, puis relancer les tests.

Déploiement : jamais en production sans validation. `node tools/make_deploy.mjs` produit `deploy/deploy-preview.js` (branche `v2`) à exécuter avec le connecteur Cloudflare.

## Mode facile (`/facile`) : photo + voix, pour tout le monde
- Un seul gros bouton bleu « Prendre ma fiche de paie en photo ». La photo est réduite dans le navigateur, puis lue par le Worker `worker/lecture.js` (Cloudflare) avec **Cloudflare Workers AI** (binding `AI`, aucune clé, quota gratuit) : Qwen 3.8 27B (principal), Mistral Small 3.1 (repli et budget serré). Si un jour le secret `ANTHROPIC_API_KEY` existe, Claude Haiku 5.5 sert de seconde lecture quand la première est douteuse.
- La personne confirme chaque chiffre avec de gros boutons OUI (vert, rond, coche) et NON (rouge, carré, croix). Elle peut aussi répondre à la voix (dictée du téléphone). **Le calcul est fait par le moteur testé (`calculerMois`, `fiche.js`), jamais par l'IA.**
- Le résultat s'affiche en plein écran, en vert, orange ou rouge, avec une icône, un feu tricolore, un son et une vibration. Il est lu à voix haute en français, arabe, espagnol ou anglais. La lettre à l'employeur est générée en français et peut être lue à voix haute. Un mode aidant est disponible.
- Confidentialité : le Worker ne stocke ni l'image ni le contenu et n'écrit aucun journal de contenu. Il garde seulement des compteurs (IP hachée HMAC pendant 48 h, nombre d'appels et de jetons par jour). Limites : 3 demandes par minute par IP, 5 par jour par IP, 55 par jour au total, 400 au total, budget de 9 000 neurones par jour (gratuit : 10 000).
- **Aucune action requise** : pas de clé. Quand l'allocation gratuite du jour est épuisée (remise à zéro à 00:00 UTC, soit 01:00 à Paris), le Worker répond 429 et la page propose les questions.
- Tests : `tests/run_all.sh` lance tout, sans IA. Mesure IA (payante) : `tests/fiches/extraire.mjs` et `tests/fiches/worker_reel.mjs`. Les coûts sont journalisés dans `tests/fiches/couts.jsonl`.
- Canal téléphone / WhatsApp : voir `docs/canal-telephone-whatsapp.md` (étude sur papier, non construit).
- Mesure Workers AI (7 fiches de test, mêmes critères) : voir `tests/fiches/ia/*.json`. Parcours réel sur l'aperçu : `tests/live_facile_flux.mjs` (≈150 neurones gratuits par lecture).

## Version actuelle (v3, décembre 2026)

- Lecture des bulletins PDF directement dans le téléphone (PDF.js), y compris les bulletins d'intérim PROMAN : mois de rattachement, heures supplémentaires, part salarié des cotisations, séparation brut / non soumis, primes IFM / CP et compte épargne temps (CET).
- Chaque fiche est présentée comme une carte simple : ce qui manque, combien et pourquoi. Les règles et les lois sont sur la page « Méthode ».
- Comptes chiffrés de bout en bout (clé de récupération PJ1-… créée sur l'appareil) : `worker/comptes.js` et `public/js/v3/comptes.js`.

## Données de test

Toutes les fiches de paie des tests (`tests/lot/`, `tests/missions/`, `tests/fiches/`) sont **fictives**.
Les tests sur de vraies fiches PROMAN (`tests/proman/test_proman.mjs`) lisent un PDF **hors du dépôt**, indiqué par `PROMAN_PDF` :

```
PROMAN_PDF=/chemin/vers/lot.pdf node tests/proman/test_proman.mjs
```

Sans ce PDF, le test affiche « INCONNU » et s'arrête sans échec.

## Déploiement

Les scripts générés de déploiement (`deploy/`) ne sont pas publiés. Les scripts `tools/make_*_deploy.mjs` lisent l'identifiant de compte Cloudflare dans la variable `CF_ACCOUNT_ID`.
