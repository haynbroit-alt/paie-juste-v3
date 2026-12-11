# Paie Juste par téléphone ou WhatsApp : étude sur papier (non construit)

Statut : **non construit, rien d'acheté.** Les deux canaux demandent des numéros payants et des comptes (Twilio, Meta). Il faut l'accord du propriétaire.
Date des prix : 5 décembre 2026. Les sources sont citées. [hypothèse] = estimation non vérifiée.

## 1. WhatsApp (recommandé : c'est le seul canal qui reçoit une photo)
Parcours : la personne envoie la photo de sa fiche au numéro Paie Juste. Elle reçoit une question à la fois (« Salaire pour une heure : 14 € ? »), avec des boutons de réponse « Oui » et « Non ». Elle reçoit ensuite le résultat en texte et en **message vocal**, puis la lettre.
Architecture : WhatsApp Cloud API (Meta) → webhook sur le **même Worker Cloudflare**. L'image est lue en mémoire par Haiku 5.5, le calcul est fait par le même moteur `engine.js` / `fiche.js`, et la voix est produite par synthèse vocale. On ne stocke que l'état de la conversation (24 h max, dans KV, sans l'image).

| Poste | Coût | Source |
|---|---|---|
| Messages reçus de la personne | gratuit | Meta : seuls les messages de l'entreprise vers l'utilisateur sont payants |
| Réponses dans la fenêtre de 24 h (« service ») | 1 000 gratuites par numéro et par mois, puis 0,0248 € par message | [Meta, tarifs WhatsApp au 1/10/2026](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) ; [grille France](https://rexenda.com/whatsapp/pricing/france) |
| Numéro de téléphone (si un numéro Twilio est utilisé) | 1,35 $ / mois, adresse en France exigée | [Twilio France](https://www.twilio.com/fr-fr/voice/pricing/fr) |
| Lecture IA d'une photo | ≈ 150 neurones (Qwen 3.8 27B, Workers AI) : gratuit jusqu'à ≈ 66 photos/jour ; au-delà ≈ 0,0017 $ par photo (0,011 $ / 1 000 neurones, offre Workers Paid) [mesuré + calcul] | [tarifs Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/) |
| Synthèse vocale du message audio | ≈ 0 € avec Workers AI dans le quota gratuit [hypothèse] | à vérifier |

Estimation pour une vérification de 10 messages : **gratuit jusqu'à environ 100 vérifications par mois** (1 000 messages), puis **≈ 0,25 € par vérification** (10 × 0,0248 €) + 1,35 $/mois pour le numéro [calcul].
À prévoir : vérification d'entreprise Meta (NOVARYS) et politique de confidentialité WhatsApp. Ces démarches légales demandent l'accord du propriétaire.

## 2. Ligne téléphonique (pour qui n'a pas de smartphone)
Parcours : la personne appelle un numéro fixe. Une voix lente pose les mêmes questions, et la personne répond à la voix ou avec le clavier du téléphone (1 = oui, 2 = non, chiffres pour les montants). Le résultat est dit à voix haute, et la lettre peut être envoyée par SMS à un proche. Pas de photo possible : c'est le parcours « sans photo », plus long (≈ 6 min) [hypothèse].

| Poste | Coût | Source |
|---|---|---|
| Numéro local français | 1,35 $ / mois | [Twilio France](https://www.twilio.com/fr-fr/voice/pricing/fr) |
| Appel reçu | 0,0100 $ / min | idem |
| Reconnaissance vocale + voix | ≈ 0,02 à 0,05 $ / min [hypothèse] | à vérifier sur la grille Twilio |
| SMS de la lettre (optionnel) | ≈ 0,08 $ par SMS en France [hypothèse] | à vérifier |

Estimation pour un appel de 6 minutes : **≈ 0,18 à 0,40 $** [calcul sur hypothèses] + 1,35 $/mois.
Limite : sans photo, la personne doit lire des chiffres sur sa fiche. Une personne qui ne lit pas aura besoin d'un aidant.

## Conseil
Commencer par WhatsApp, qui couvre la photo, la voix et le partage de la lettre et reste gratuit au début. Ne garder le téléphone que si des structures d'aide (France services, associations) le demandent.
