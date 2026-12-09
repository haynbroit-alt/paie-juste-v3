#!/usr/bin/env bash
# Lance toute la batterie, sans appel IA : référence Python -> moteur JS -> analyse de fiche -> Worker simulé -> navigateur.
# (La mesure de lecture IA, payante, se lance à part : tests/fiches/extraire.mjs et tests/fiches/worker_reel.mjs.)
set -euo pipefail
cd "$(dirname "$0")/.."
node tools/build.mjs >/dev/null
python3 tests/ref.py tests/cases.json tests/cases_mois.json
node tests/test_engine.mjs
node tests/test_mois.mjs
node tests/test_fiche.mjs
node tests/test_worker.mjs
node tests/e2e.mjs
node tests/e2e_facile.mjs
node tests/test_v3.mjs
node tests/test_plausible.mjs
node tests/e2e_app.mjs
node tests/lot/mesure.mjs > /dev/null
# calcul mission par mission : fiches fictives (Python indépendant) -> PDF -> lecture sur le téléphone -> comparaison
node tests/test_missions.mjs
node tests/test_ticket.mjs
# vraies fiches PROMAN (PDF hors dépôt, PROMAN_PDF=…) : INCONNU sans le PDF
node tests/proman/test_proman.mjs | tail -1
node tests/test_comptes.mjs
(cd tests/missions && python3 gen_missions.py >/dev/null && node render.mjs >/dev/null && node mesure_missions.mjs | tail -3)
(cd tests/missions && node mesure_ticket.mjs | tail -3)
