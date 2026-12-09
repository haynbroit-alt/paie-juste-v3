Je vais analyser méthodiquement chaque règle juridique, chaque article cité, et les affirmations des lettres types.

```json
{
  "erreurs_bloquantes": [
    {
      "ou": "sources.js > finInterim : « indemnité de congés payés de 10 % calculée en ajoutant cette indemnité »",
      "probleme": "L'article L1251-19 CT prévoit bien une ICCP de 10 % pour l'intérimaire, mais la base de calcul légale est la rémunération totale brute perçue pendant la mission (salaires + indemnité de fin de mission incluse selon la pratique et L1251-19 renvoyant à L3141-24 méthode du 1/10e). Le code dit 'en ajoutant cette indemnité' comme si c'était certain : c'est la pratique majoritaire mais la formulation laisse croire que c'est une règle absolue non contestable, alors que le calcul exact (IFM incluse ou non dans la base ICCP) a donné lieu à des litiges. Risque de surestimation du montant réclamé.",
      "correction": "Formuler : « ICCP de 10 % calculée sur la rémunération totale brute, indemnité de fin de mission généralement incluse dans la base (pratique dominante, à confirmer) : à vérifier avec l'employeur ou en Conseil de prud'hommes. » Marquer certain:false dans les anomalies correspondantes."
    },
    {
      "ou": "sources.js > finCdd : « prime de précarité de 10 % de la rémunération totale brute (L1243-8) »",
      "probleme": "L1243-8 CT prévoit en effet 10 % mais avec des exceptions légales importantes non mentionnées : la prime n'est pas due si le CDD débouche sur un CDI, si c'est un CDD saisonnier, un CDD d'usage, un CDD conclu avec un jeune pendant ses vacances scolaires, ou si une convention collective de branche étendue prévoit des contreparties différentes (L1243-10). L'appli peut donc générer de faux positifs en signalant l'absence de prime alors qu'elle n'est légalement pas due.",
      "correction": "Ajouter dans la source et dans le message affiché les cas d'exclusion principaux (L1243-10). Mettre certain:false pour toute anomalie 'fin' sur un CDD tant que le type précis de CDD n'est pas confirmé."
    },
    {
      "ou": "fiche.js > analyserFiche : logique partiel — « partiel = heures < 151,66 && !(hs25 || hs50) »",
      "probleme": "Un salarié à temps plein modulé, ou en début/fin de mois (moins de 151,67 h proratisées), sera classé à tort comme 'temps partiel', ce qui bascule le calcul vers les heures complémentaires (+10/+25 %) au lieu des heures supplémentaires (+25/+50 %). Le manque calculé sera faux (trop bas ou catégorie erronée). Risque de faux négatif (anomalie manquée) ou de mauvaise catégorie dans la lettre.",
      "correction": "Utiliser prioritairement le champ contrat.hebdo ou type_contrat pour détecter le temps partiel. À défaut, marquer le résultat certain:false si la détection repose uniquement sur les heures de la fiche."
    },
    {
      "ou": "controles.js > controlerFiche : détection hs50 — condition « !(f.hs50_heures > 0) »",
      "probleme": "Si la fiche comporte quelques heures à +50 % (même 0,1 h) mais que l'essentiel des heures au-delà de 8 h/sem est quand même payé à +25 %, l'anomalie hs50 n'est jamais déclenchée. Le salarié peut perdre plusieurs dizaines d'euros sans alerte.",
      "correction": "Remplacer la condition par une comparaison : calculer le nombre d'heures qui auraient dû être à +50 % et vérifier si f.hs50_heures couvre réellement ce montant, pas seulement s'il est non nul."
    }
  ],
  "a_corriger": [
    {
      "ou": "sources.js > smic : « 12,51 € (déc. 2026) »",
      "probleme": "Le SMIC en vigueur au 1er décembre 2026 n'est pas encore une donnée que je peux certifier indépendamment au 5 décembre 2026. La source indique 'vérifié le 1er décembre 2026 sur Service Public', ce qui est la bonne démarche, mais la valeur 12,51 € doit être traitée comme 'à vérifier' dans le code jusqu'à confirmation officielle par décret publié au Journal officiel. Si ce chiffre est erroné (ex. revalorisation différente), tous les contrôles SMIC de décembre 2026 seront faux.",
      "correction": "Ajouter un commentaire explicite dans le code signalant que cette valeur est issue de Service Public et doit être mise à jour dès publication du décret. Prévoir un mécanisme d'alerte à l'utilisateur si la période contrôlée est le mois courant."
    },
    {
      "ou": "sources.js > hs : article L3121-36 cité pour les taux +25 %/+50 %",
      "probleme": "L3121-36 est l'article correct pour les taux légaux supplétifs. Mais la source mentionne L3121-33 pour le plancher de 10 % en cas d'accord : L3121-33 traite du contingent annuel, pas du taux plancher. Le taux plancher de 10 % par accord d'entreprise ou de branche figure à L3121-36 lui-même (alinéa relatif à l'accord). La citation de L3121-33 est donc inexacte.",
      "correction": "Remplacer la référence à L3121-33 par L3121-36 (qui contient à la fois les taux légaux et la possibilité d'accord avec plancher à 10 %)."
    },
    {
      "ou": "sources.js > hc : article L3123-29 et L3123-21",
      "probleme": "L3123-29 est l'article correct pour les taux des heures complémentaires (+10 % / +25 %). L3123-21 concerne les accords de branche étendus sur les heures complémentaires : la référence est plausible mais mérite vérification de numérotation exacte après les recodifications successives. À marquer 'à vérifier'.",
      "correction": "Vérifier la numérotation exacte dans la version consolidée du Code du travail au 5/12/2026. En attendant, ajouter 'numéro d'article à confirmer' dans le commentaire."
    },
    {
      "ou": "sources.js > nuit : « entre 21 h et 6 h (L3122-20) »",
      "probleme": "L3122-20 ne définit pas la plage légale de nuit : c'est L3122-2 qui pose la définition (entre 21 h et 6 h, sauf accord). L3122-20 traite d'autres aspects du travail de nuit (travailleurs de nuit, durées maximales). La référence est incorrecte pour ce qui est affiché.",
      "correction": "Remplacer L3122-20 par L3122-2 pour la définition de la plage nocturne légale. L3122-20 peut être supprimé ou réservé à une mention sur les durées maximales."
    },
    {
      "ou": "pointage.js > semaines : rattachement au mois du dimanche de la semaine",
      "probleme": "Le commentaire lui-même signale '[hypothèse : pratique courante, à vérifier avec l'employeur]'. En droit, il n'existe pas de règle légale unique de rattachement des semaines à cheval sur deux mois : certains employeurs rattachent au lundi, d'autres au vendredi ou proratisent. Cette hypothèse peut créer un écart entre le pointage et la fiche réelle, générant de fausses anomalies (faux positifs sur heures non payées).",
      "correction": "Indiquer clairement à l'utilisateur dans l'interface que le rattachement au dimanche est une hypothèse et que l'anomalie de pointage est à ce titre toujours certain:false. Envisager un paramètre configurable."
    },
    {
      "ou": "controles.js > controlerFiche : montant pointage_hs — calcul des heures complémentaires non payées multiplié par 1,1",
      "probleme": "Le calcul applique systématiquement +10 % (taux 1,1) à toutes les heures complémentaires non payées issues du pointage (mHc), sans distinguer la tranche à +10 % (dans le 1/10e du contrat) et celle à +25 % (au-delà). Le montant signalé peut être sous-estimé si des heures au-delà du 1/10e ne sont valorisées qu'à 1,1 au lieu de 1,25.",
      "correction": "Calculer séparément : Math.round(mHc10 / 60 * tr * 1.1 * 100) + Math.round(mHc25 / 60 * tr * 1.25 * 100), en reprenant la distinction hc10/hc25 déjà présente dans bilanMois."
    },
    {
      "ou": "lettres types > lettre 'ferme' : « sous 8 jours »",
      "probleme": "Le délai de 8 jours n'est pas prévu par la loi pour les salaires impayés. C'est un délai de mise en demeure d'usage mais non contraignant légalement. Certains juges prud'homaux considèrent qu'un délai trop court peut caractériser la mauvaise foi du salarié. Par ailleurs, envoyer une mise en demeure sans avoir d'abord tenté un règlement amiable n'est pas obligatoire mais peut fragiliser la démarche si l'employeur conteste.",
      "correction": "Remplacer « sous 8 jours » par « sous 15 jours » (délai plus raisonnable) et ajouter une note : « Ce délai n'est pas imposé par la loi : vous pouvez le fixer librement. »"
    },
    {
      "ou": "lettres types > lettre 'ferme' : « je saisirai le conseil de prud'hommes »",
      "probleme": "Depuis la loi Macron de 2015 (et son décret d'application), la conciliation préalable obligatoire devant le CPH a été supprimée comme préalable à la saisine, mais la lettre ne précise pas que la saisine se fait par requête (formulaire Cerfa) et non par simple courrier. Ce n'est pas faux juridiquement mais peut induire le salarié en erreur sur la procédure concrète.",
      "correction": "Ajouter : « (saisine par requête auprès du greffe du conseil de prud'hommes de votre lieu de travail) »."
    },
    {
      "ou": "fiche.js > analyserFiche : « const HS25_MAX_MOIS = 8 * 52 / 12 » soit ≈ 34,67 h",
      "probleme": "Ce calcul annualise les 8 h/semaine sur 52 semaines puis divise par 12, ce qui donne une moyenne mensuelle. Mais un mois donné peut contenir 4 ou 5 semaines complètes : la limite réelle à +25 % est de 8 h × nombre de semaines du mois, pas une moyenne. Pour un mois à 5 semaines (ex. mars avec 5 lundis), la limite réelle est 40 h, pas 34,67 h. L'appli peut signaler à tort un dépassement vers +50 % alors qu'on est encore dans la tranche +25 %.",
      "correction": "Calculer la limite en fonction du nombre réel de semaines du mois concerné (récupérable depuis bilanMois.semaines), ou au minimum documenter l'approximation et mettre certain:false sur l'anomalie hs50."
    },
    {
      "ou": "sources.js > prescription : « 3 ans (L3245-1) »",
      "probleme": "L3245-1 est correct. Mais la lettre 'ferme' et la source ne mentionnent pas que le point de départ du délai est la date à laquelle le salaire aurait dû être payé (date d'exigibilité), et non la date de fin de contrat ni la date de la fiche. Pour des intérimaires avec des missions courtes, cela peut amener à penser à tort que des créances sont prescrites (ou inversement non prescrites). La mention 'peut-être trop ancien' dans synthese() après 36 mois est prudente mais le message affiché à l'utilisateur devrait être plus explicite.",
      "correction": "Préciser dans la source et dans le message utilisateur : « Le délai de 3 ans court à partir de la date à laquelle chaque salaire aurait dû être versé. »"
    }
  ],
  "ok": [
    "sources.js > contrat : référence à L3242-1 (mensualisation) et Code civil 1103 (force obligatoire) : correct.",
    "sources.js > bulletin : L3243-2 (remise du bulletin de paie) : correct.",
    "sources.js > preuve : L3171-4 + arrêt Cass. soc. 18 mars 2020 n°18-10.919 sur la charge de la preuve partagée des heures supplémentaires : correct et bien cité.",
    "sources.js > dimanche : la source dit explicitement que la majoration 'dépend de la dérogation, de la convention ou du contrat : à vérifier' — prudence correcte, L3132-3 cité est le bon article pour le principe du repos dominical.",
    "sources.js > convention : renvoi vers code.travail.gouv.fr pour les conventions collectives, avec mention explicite 'non contrôlés ici' — prudence correcte.",
    "pointage.js > minutesNuit : plage 21h-6h conforme à L3122-2 (plage légale supplétive), avec mention dans le commentaire qu'un accord peut modifier cette plage.",
    "pointage.js > semaines : calcul hs25 = min(hs, 8*60) et hs50 = hs - hs25 par semaine civile : logique correcte au regard de L3121-36.",
    "pointage.js > lundi() : semaine civile lundi-dimanche conforme à L3121-35 (sauf accord), mentionné en commentaire.",
    "controles.js > memeEmployeur : filtre sur les mots significatifs pour éviter les faux doublons entre employeurs homonymes partiels — approche prudente.",
    "controles.js > doublon : détection de fiches en double avec niveau 'info' et certain:false — prudent.",
    "controles.js > fiche_manquante : alerte uniquement si au moins 3 mois connus et heures >= 140 h — seuil raisonnable évitant les fausses alertes sur contrats courts.",
    "controles.js > prescription : ajout de la mention 'peut-être trop ancien' et non 'prescrit avec certitude' — formulation prudente correcte.",
    "controles.js > nuit et dimanche : montantC:0 et certain:false, niveau 'info' — correct car le montant dépend de la convention.",
    "controles.js > fin_contrat (dernier mois sans indemnité) : certain:false avec mention 'peut arriver sur la fiche suivante' — prudence correcte.",
    "lettres types > lettre 'rgpd' : délai d'un mois conforme à l'article 12 RGPD ; liste des documents demandés (badgeuse, plannings, bulletins, contrat) pertinente.",
    "lettres types > lettre 'polie' : mention 'ou m'expliquer le calcul si je me trompe' — ton équilibré, non conflictuel.",
    "lettres types > releveTexte : mention du scellement SHA-256 et de la vérifiabilité — cohérent avec L3171-4 et la jurisprudence sur les éléments suffisamment précis.",
    "fiche.js > analyserFiche : utilisation de Math.max(taux, smic) comme tauxRef — correct : on calcule ce qui aurait dû être payé au minimum SMIC même si le taux réel est inférieur.",
    "controles.js > retenues : certain:false, niveau 'orange', invitation à demander une explication plutôt qu'une réclamation chiffrée — prudence correcte."
  ],
  "avis_global": "L'application est globalement bien construite juridiquement : les articles principaux sont corrects, les points incertains (convention collective, dimanche, nuit, rattachement de semaine) sont bien signalés comme 'à vérifier', et les anomalies incertaines utilisent certain:false. Quatre points bloquants nécessitent une correction avant mise en production : (1) la détection du temps partiel par les seules heures de la fiche génère des erreurs de catégorie ; (2) la condition !(hs50_heures > 0) masque des anomalies réelles de taux +50 % ; (3) la base de calcul de l'ICCP intérim est présentée comme certaine alors qu'elle est discutée ; (4) les cas d'exclusion de la prime de précarité CDD (L1243-10) sont absents, ce qui créera des faux positifs. Les risques principaux pour l'utilisateur sont des montants légèrement surestimés (ICCP intérim, heures complémentaires valorisées toutes à 1,1) et de rares faux négatifs sur le hs50. L'article L3122-20 cité pour la plage de nuit est inexact (devrait être L3122-2) et L3121-33 est inexact pour le taux plancher d'accord sur heures sup (devrait rester L3121-36). Ces erreurs d'articles sont à corriger pour crédibilité mais n'affectent pas le calcul."
}
```