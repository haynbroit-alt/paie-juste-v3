# Une seule relecture juridique décisive par Claude Sonnet. La clé vient de l'environnement et n'est jamais affichée.
import json, os, time, urllib.request, pathlib
R = pathlib.Path(__file__).resolve().parents[2]
def lire(p, a=None, b=None):
    L = (R / p).read_text().splitlines(); return "\n".join(L[a:b])
app = (R / "public/js/v3/app3.js").read_text()
i = app.find("function lettre"); lettres = app[i:i + 9000] if i >= 0 else ""
corps = f"""Vous relisez, en juriste du droit du travail français, les règles d'une appli gratuite qui aide des salariés (souvent intérimaires) à vérifier leurs fiches de paie et leurs heures. Date : 5 décembre 2026.
Pour chaque règle : est-elle juste en droit français au 5/12/2026 ? l'article cité est-il le bon ? faut-il la marquer « à vérifier » ? y a-t-il un risque d'induire le salarié en erreur (faux positif ou montant exagéré) ? Signalez aussi toute affirmation des lettres types qui serait fausse ou dangereuse.
Répondez en français, en JSON : {{"erreurs_bloquantes":[{{"ou":"...","probleme":"...","correction":"..."}}],"a_corriger":[...même format...],"ok":["..."],"avis_global":"..."}}. Soyez concret et bref. N'inventez aucun numéro d'article ni de décision : si vous n'êtes pas sûr, dites-le.

=== sources.js ===
{lire("public/js/v3/sources.js")}
=== controles.js ===
{lire("public/js/v3/controles.js")}
=== pointage.js (calcul des heures sup par semaine) ===
{lire("public/js/v3/pointage.js")}
=== fiche.js (analyse d'une fiche) ===
{lire("public/js/fiche.js")[:14000]}
=== lettres types (extrait de app3.js) ===
{lettres}
"""
corps = corps[:110000]
req = {"model": os.environ.get("MODELE", "claude-sonnet-5-5"), "max_tokens": 6000, "messages": [{"role": "user", "content": corps}]}
t0 = time.time()
r = urllib.request.Request("https://api.anthropic.com/v1/messages", data=json.dumps(req).encode(), headers={"x-api-key": os.environ["ANTHROPIC_API_KEY"], "anthropic-version": "2023-06-01", "content-type": "application/json"})
d = json.loads(urllib.request.urlopen(r, timeout=600).read())
u = d.get("usage", {})
# tarif Sonnet supposé : 3 $ / M jetons en entrée, 15 $ / M en sortie [hypothèse : tarif public de la gamme Sonnet]
cout = u.get("input_tokens", 0) * 3e-6 + u.get("output_tokens", 0) * 15e-6
(R / "tests/review/brut.json").write_text(json.dumps({k: v for k, v in d.items() if k != "content"} | {"types": [b.get("type") for b in d.get("content", [])]}))
texte = "".join(b.get("text", "") for b in d.get("content", []) if b.get("type") == "text")
(R / "tests/review/reponse.md").write_text(texte)
log = {"ts": time.strftime("%Y-%m-%dT%H:%M%z"), "provider": "anthropic", "model": d.get("model"), "input_tokens": u.get("input_tokens"), "output_tokens": u.get("output_tokens"), "cost_usd_estime": round(cout, 4), "secondes": round(time.time() - t0, 1), "objet": "relecture juridique v3 (3e appel, Sonnet 4.6 : les 2 premiers sur sonnet-5-5 ont rendu 0 texte, tout en réflexion)", "stop": d.get("stop_reason")}
with open(R / "tests/lot/couts_review.jsonl", "a") as f: f.write(json.dumps(log) + "\n")
print(json.dumps(log)); print(len(corps), "caractères envoyés")
