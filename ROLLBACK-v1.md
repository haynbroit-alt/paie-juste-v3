# Retour à la v1 — 5 décembre 2026

Avant la promotion de la v3, la production était le déploiement :

- id : 5754d5de-34dd-4d60-88fc-3c32f2798a7e
- branche : main (production)
- créé : 2026-12-05 08:44 (heure de Paris, UTC+1) — 07:44 UTC
- URL directe, toujours en ligne : https://5754d5de.paie-juste.pages.dev
- message : Update google-site-verification token for paie-juste.pages.dev
- empreinte de l'accueil : 98842f44688400c2cb6c7642180a414e (md5 de index.html)
- archive intacte : <dossier local>/archive/v1-production-5754d5de-source.tar.gz
  (identique au site local <dossier local>/site et à la production d'alors)

## Méthode 1 — rollback Cloudflare (la plus directe)

POST /accounts/<ID_COMPTE_CLOUDFLARE>/pages/projects/paie-juste/deployments/5754d5de-34dd-4d60-88fc-3c32f2798a7e/rollback

Cela remet https://paie-juste.pages.dev sur ce déploiement de production réussi.
Script prêt : <dossier local>/v3/deploy/rollback-v1.js

## Méthode 2 — redéployer l'archive

Extraire l'archive, pointer tools/make_deploy.mjs sur ce dossier (SITE), BRANCH=main, puis exécuter le script de déploiement.

Ne pas toucher au site Netlify https://paie-juste.netlify.app (gelé).

# Preuves avant promotion (5 déc. 2026, heure de Paris)

- Production actuelle : 5754d5de-34dd-4d60-88fc-3c32f2798a7e, accueil md5 98842f44688400c2cb6c7642180a414e, identique à l’archive et au site local.
- URL directe v1 toujours en ligne : https://5754d5de.paie-juste.pages.dev
- Aperçu v3 : 0a4c575f, accueil md5 094f279428ab78e79713f0dc8dc76731, /app md5 3fcedad87be25f79a1cd4294fec5d079, app3.js md5 d329a32d24a74c079a4f4ef6455e4448

## Après la promotion (5 décembre 2026, 11:13 heure de Paris)

Production actuelle : 0b79045b-6f97-44d1-a19a-bc529bb52659
URL : https://paie-juste.pages.dev et https://0b79045b.paie-juste.pages.dev
Message : « Paie Juste v3 en production (approuvé le 5 décembre 2026) »

Le déploiement v1 5754d5de reste disponible pour le rollback ci-dessus, et à l’adresse https://5754d5de.paie-juste.pages.dev

## Retour arrière du correctif v3.1
Production actuelle : 94100aaf-54b4-442b-ab5b-e3a92516b9c4 (5 déc. 2026). Version précédente (v3 du matin) : 0b79045b-6f97-44d1-a19a-bc529bb52659 ; v1 : 5754d5de-34dd-4d60-88fc-3c32f2798a7e (deploy/rollback-v1.js).

## Production actuelle (5 déc. 2026, après calcul mission par mission)
Production actuelle : 9cadfbed-fc42-4310-b643-bda6719c4dc4.
Retour à la v3.1 : POST /accounts/<ID_COMPTE_CLOUDFLARE>/pages/projects/paie-juste/deployments/94100aaf-54b4-442b-ab5b-e3a92516b9c4/rollback (deploy/rollback-94100aaf.js).

Production actuelle (16:04) : f5dba340-e600-40fe-beb9-eabf3f8e6010. Retour : deploy/rollback-9cadfbed.js (vers 9cadfbed).
