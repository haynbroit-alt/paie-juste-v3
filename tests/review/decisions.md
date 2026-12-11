# Relecture juridique (Claude Sonnet 4.6, 5 déc. 2026, 11 h 00 heure de Paris) : ce qui a été retenu

Coût : 3 appels, environ 0,48 $ au total [calcul, tarif Sonnet supposé à 3 $ / 15 $ par million de jetons]. Les deux premiers appels (claude-sonnet-5-5) n'ont rendu aucun texte : tous leurs jetons sont partis en réflexion. Détail dans tests/lot/couts_review.jsonl.

Retenu et corrigé :
- hs50 : le plafond de 34 h 40 (moyenne mensuelle) n'est sûr que si le mois a au plus 4 semaines. Désormais c'est sûr au-delà de 8 h × le nombre de semaines du mois, et « à vérifier » en dessous.
- Pointage : les heures complémentaires sont comptées à +10 % puis +25 % (et plus tout à +10 %). Une semaine à cheval sur deux mois passe en « à vérifier ».
- CDD : les exceptions à la prime de précarité (L1243-10) sont citées, et l'absence de prime passe en « à vérifier ». Les exceptions en intérim (L1251-33) sont citées aussi.
- Lettre ferme : 15 jours au lieu de 8, avec « par requête au greffe ».
- Prescription : le délai part du jour où chaque salaire aurait dû être payé.

Refusé, après vérification de la source :
- « L3121-33 traite du contingent, pas du plancher de 10 % » : faux. L3121-33 I 1° dit : « Ce taux ne peut être inférieur à 10 % » (code.travail.gouv.fr/code-du-travail/l3121-33).
- « La plage 21 h – 6 h est dans L3122-2, pas L3122-20 » : faux. L3122-20 est la règle par défaut (21 h – 6 h). L3122-2 fixe le cadre d'un accord (9 h comprenant minuit – 5 h).
- « Pour l'intérim, l'inclusion de l'IFM dans l'ICCP est discutée » : Service Public F11215 écrit « 10 % de la rémunération totale brute (indemnité de fin de mission comprise) ».
- « SMIC 12,51 € à vérifier » : relu sur Service Public F2300, page vérifiée le 1er décembre 2026.

Pas fait (noté comme limite) :
- Le temps partiel est détecté d'après les heures de la fiche. L'effet est limité, car les heures complémentaires ne sont contrôlées que si elles figurent sur la fiche.
- hs50 avec quelques heures à +50 % déjà payées : non contrôlé, faute de détail semaine par semaine sur la fiche. C'est un choix prudent, qui évite les fausses alertes.
