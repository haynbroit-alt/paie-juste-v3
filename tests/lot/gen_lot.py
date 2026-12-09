"""Lot SYNTHÉTIQUE de 100 fiches de paie (aucune donnée réelle) avec anomalies plantées connues, + contrat + pointages d'un mois.
Montants calculés par la référence Python indépendante (tests/ref.py), puis erreurs injectées. Sortie : lot/*.html + verite_lot.json."""
import json, random, sys, os, datetime
sys.path.insert(0, ".."); sys.path.insert(0, "../fiches")
from fractions import Fraction as F
from ref import calcul_mois, cents, cotisations, smic

rnd = random.Random(20261205)
MOIS = ["", "janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]
def e(c): return f"{c/100:,.2f}".replace(",", " ").replace(".", ",")
def n(x): return f"{x:,.2f}".replace(",", " ").replace(".", ",")
def ligne_m(h, taux, mult): return cents(F(str(h)) * F(str(taux)) * mult)
EMP_CDI = "ATELIER FICTIF DUPONT SARL"
AGENCES = ["INTÉRIM FICTIF NORD", "TEMPO FICTIF SUD", "AGENCE FICTIVE EST"]
CONTRAT = dict(employeur="ATELIER FICTIF DUPONT", type="cdi", taux=13.80, hebdo=35, debut="2026-01-05")

def fiche(c):
    """Lignes payées (avec l'erreur plantée), brut, cotisations, net."""
    a = calcul_mois(c)
    t = F(str(c["taux"]))
    L = {"base": a["base"], "hs25": ligne_m(c.get("hs25", 0), c["taux"], F(5, 4)), "hs50": ligne_m(c.get("hs50", 0), c["taux"], F(3, 2)),
         "primes": cents(F(str(c.get("primes", 0)))), "fin": a["fin"], "iccp": a["iccp"]}
    taux_hs = t * F(5, 4)
    err = c.get("erreur")
    if err == "hs10": taux_hs = t * F(11, 10); L["hs25"] = cents(F(str(c["hs25"])) * taux_hs)
    if err == "iccp_sans_fin": L["iccp"] = cents(F(L["base"] + L["hs25"] + L["primes"], 100) / 10)
    if err == "fin_absente": L["fin"] = 0; L["iccp"] = cents(F(L["base"] + L["hs25"] + L["primes"], 100) / 10)
    if err in ("hs10", "iccp_sans_fin", "fin_absente") and c["type"] != "cdi" and err == "hs10" and c.get("avec_fin"):
        bs = L["base"] + L["hs25"] + L["primes"]; L["fin"] = cents(F(bs, 100) / 10); L["iccp"] = cents((F(bs, 100) + F(L["fin"], 100)) / 10)
    brut = sum(L.values())
    Lc, cot, reduc, net_av, net_imp, pas, net_verse = cotisations(brut, L["hs25"] + L["hs50"], 0, 0, c)
    autre = 0
    if err == "retenues": autre = 15000; net_av -= autre; net_verse -= autre
    return dict(L=L, taux_hs=taux_hs, brut=brut, Lc=Lc, reduc=reduc, cot=cot, net_av=net_av, pas=pas, net_verse=net_verse, autre=autre)

LIB = {"vp": "Sécurité sociale plafonnée", "vd": "Sécurité sociale déplafonnée", "a1": "Complémentaire Tranche 1", "c1": "CEG T1",
       "a2": "Complémentaire Tranche 2", "c2": "CEG T2", "cet": "CET", "apec": "APEC", "am": "Maladie Alsace-Moselle",
       "csgd": "CSG déductible de l'impôt sur le revenu", "csgn": "CSG/CRDS non déductible", "crds": "CRDS"}

def html_fiche(c, f):
    L = f["L"]; y, m = c["periode"].split("-"); t = c["taux"]; rows = []
    def r(lib, base="", taux="", mt="", cls=""): rows.append(f'<tr class="{cls}"><td>{lib}</td><td>{base}</td><td>{taux}</td><td class="m">{mt}</td></tr>')
    interim = c["type"] == "interim"
    r("Salaire de base" if not interim else "Heures normales", n(c["heures_base"]), f"{t:.4f}".replace(".", ","), e(L["base"]))
    if c.get("hs25"): r("Heures supplémentaires 25 %" if not interim else "Heures sup. majorées 25%", n(c["hs25"]), f'{float(f["taux_hs"]):.4f}'.replace(".", ","), e(L["hs25"]))
    if c.get("hs50"): r("Heures supplémentaires 50 %", n(c["hs50"]), f'{t*1.5:.4f}'.replace(".", ","), e(L["hs50"]))
    if L["primes"]: r("Prime d'ancienneté", "", "", e(L["primes"]))
    if L["fin"]: r("Indemnité de fin de mission" if interim else "Indemnité de fin de contrat (précarité)", e(L["base"] + L["hs25"] + L["hs50"] + L["primes"]), "10,00 %", e(L["fin"]))
    if L["iccp"]: r("Indemnité compensatrice de congés payés", "", "10,00 %", e(L["iccp"]))
    r("SALAIRE BRUT", "", "", e(f["brut"]), "tot")
    for k, v in f["Lc"].items():
        if v: r(LIB[k], "", "", "-" + e(v))
    if c.get("mutuelle"): r("Mutuelle frais de santé", "", "", "-" + n(c["mutuelle"]))
    if f["reduc"]: r("Réduction cotisations heures sup.", "", "", e(f["reduc"]))
    if f["autre"]: r("Retenue diverse", "", "", "-" + e(f["autre"]))
    r("TOTAL COTISATIONS SALARIALES", "", "", "-" + e(f["cot"]), "tot")
    r("NET À PAYER AVANT IMPÔT SUR LE REVENU", "", "", e(f["net_av"]), "tot big")
    r("Impôt sur le revenu prélevé à la source", "", (n(c["pas"]) + " %") if c.get("pas") else "0,00 %", "-" + e(f["pas"]))
    r("NET PAYÉ EN EUROS", "", "", e(f["net_verse"]), "tot big")
    d1, d2 = c["du"], c["au"]
    style = {"classique": "font-family:'DejaVu Serif',serif;", "clarifie": "font-family:'DejaVu Sans',sans-serif;", "interim": "font-family:'DejaVu Sans Mono',monospace;"}[c["style"]]
    return f'''<section class="fiche" style="{style}"><div class="hd"><div><b>{c["employeur"]}</b><br>12 rue de l'Exemple, 00000 Ville-Fictive<br>SIRET 000 000 000 00000</div>
<div class="per"><b>BULLETIN DE PAIE</b><br>Bulletin n° {c["ref"]}<br>Période du {d1} au {d2}</div></div>
<div class="sal"><div>Salarié : <b>Camille EXEMPLE-TEST</b><br>N° SS : 0 00 00 00 000 000 00</div><div>Emploi : Agent polyvalent<br>Statut : Non cadre<br>Contrat : {"Mission d'intérim" if interim else c["type"].upper()}</div></div>
<table><tr><th>Rubrique</th><th>Base</th><th>Taux</th><th>Montant salarié</th></tr>{"".join(rows)}</table>
<div class="ft">Document fictif généré pour des tests — aucune donnée réelle.</div></section>'''

CSS = """body{margin:0;color:#111;font-size:12.5px;background:#fff} .fiche{width:740px;padding:24px;page-break-after:always;break-after:page}
.hd{display:flex;justify-content:space-between;border:2px solid #222;padding:8px;margin-bottom:8px} .per{text-align:right}
.sal{display:flex;justify-content:space-between;border:1px solid #666;padding:6px;margin-bottom:8px}
table{width:100%;border-collapse:collapse} th,td{border:1px solid #999;padding:3px 6px} th{background:#e6e6e6;text-align:left}
td.m{text-align:right;white-space:nowrap} td:nth-child(2),td:nth-child(3){text-align:right;width:90px} tr.tot td{font-weight:bold;background:#f0f0f0}
.ft{margin-top:8px;font-size:10px;color:#444}"""
def page(sections): return f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>{"".join(sections)}</body></html>'

cas = []
k = 0
def nouveau(**kw):
    global k; k += 1
    c = {"ref": f"B{k:04d}", "mutuelle": 0, "pas": 0, "primes": 0, **kw}; cas.append(c); return c

# --- 2025 : missions d'intérim d'une semaine (89 fiches) ---
compte = [7, 8, 7, 8, 7, 8, 7, 8, 7, 8, 7, 7]
for mi, nb in enumerate(compte, start=1):
    jours = [d for d in range(1, 29) if datetime.date(2025, mi, d).weekday() == 0]
    for j in range(nb):
        lun = datetime.date(2025, mi, jours[j % len(jours)]); ven = lun + datetime.timedelta(days=4)
        taux = round(rnd.choice([11.90, 12.10, 12.40, 12.80, 13.20, 13.50]), 2)
        hs = rnd.choice([0, 0, 2, 3, 4])
        nouveau(periode=f"2025-{mi:02d}", type="interim", style=rnd.choice(["classique", "clarifie", "interim"]), employeur=AGENCES[(mi + j) % 3],
                taux=taux, heures_base=35.0, hs25=hs, avec_fin=True, du=lun.strftime("%d/%m/%Y"), au=ven.strftime("%d/%m/%Y"),
                mutuelle=rnd.choice([0, 0, 8.4]), pas=rnd.choice([0, 0, 1.8]), erreur=None)
interim = [c for c in cas if c["type"] == "interim"]
def planter(c, err, **mod): c.update(mod); c["erreur"] = err
avec_hs = [c for c in interim if c["hs25"]]
for c in avec_hs[0:3]: planter(c, "hs10")
for c in interim[10:13]: planter(c, "sous_smic", taux=11.65)
for c in interim[20:23]: planter(c, "iccp_sans_fin")
for c in interim[30:33]: planter(c, "fin_absente")
planter(interim[40], "retenues")
# 8 photos : les 8 dernières missions de décembre 2025, dont 2 avec anomalie
photos = interim[-8:]
photos[1].update(hs25=4); planter(photos[1], "hs10"); planter(photos[4], "sous_smic", taux=11.65)
# --- 2026 : CDI chez l'atelier (11 fiches, pas d'août) ---
for mi in range(1, 13):
    if mi == 8: continue
    import calendar
    der = calendar.monthrange(2026, mi)[1]
    nouveau(periode=f"2026-{mi:02d}", type="cdi", style="clarifie", employeur=EMP_CDI, taux=13.80, heures_base=151.67, hs25=rnd.choice([0, 0, 4, 6]),
            du=f"01/{mi:02d}/2026", au=f"{der}/{mi:02d}/2026", mutuelle=24.0, pas=2.1, erreur=None)
cdi = [c for c in cas if c["type"] == "cdi"]
by = {c["periode"]: c for c in cdi}
planter(by["2026-03"], "taux_contrat", taux=13.50); planter(by["2026-06"], "taux_contrat", taux=13.50)
planter(by["2026-05"], "heures_contrat", heures_base=140.0)
planter(by["2026-09"], "hs50", hs25=40.0)
planter(by["2026-11"], "pointage_hs", hs25=0)
by["2026-01"]["heures_base"] = 151.67  # 1er mois du contrat (début le 5) : pas de contrôle des heures

verite = []
for c in cas:
    f = fiche(c)
    c["html"] = html_fiche(c, f)
    L = f["L"]
    verite.append(dict(ref=c["ref"], periode=c["periode"], employeur=c["employeur"], type=c["type"], erreur=c.get("erreur"), photo=c in photos,
                       brut=f["brut"], net_avant_impot=f["net_av"], heures_base=c["heures_base"], taux=c["taux"], hs25=c.get("hs25") or 0,
                       hs25_montant=L["hs25"], fin=L["fin"], iccp=L["iccp"], salaire_base=L["base"]))
os.makedirs("out", exist_ok=True)
texte = [c for c in cas if c not in photos]
inter_txt = [c for c in texte if c["type"] == "interim"]
cdi_txt = [c for c in texte if c["type"] == "cdi"]
grand = inter_txt + [inter_txt[5]] + cdi_txt[:4]   # une page en double (doublon planté)
open("out/dossier-2025-2026.html", "w").write(page([c["html"] for c in grand]))
for c in cdi_txt[4:]: open(f'out/fiche-{c["periode"]}.html', "w").write(page([c["html"]]))
for i, c in enumerate(photos): open(f'out/photo-{i+1}-{c["ref"]}.html', "w").write(page([c["html"]]))
# contrat (texte) et pointages du mois de novembre 2026 (semaines finissant en novembre)
open("out/contrat.html", "w").write(f'''<!doctype html><html><head><meta charset="utf-8"><style>body{{font-family:'DejaVu Serif',serif;width:700px;padding:30px;font-size:13px}}</style></head><body>
<h2>CONTRAT DE TRAVAIL À DURÉE INDÉTERMINÉE</h2><p>Entre les soussignés :<br>Employeur : ATELIER FICTIF DUPONT, 12 rue de l'Exemple, 00000 Ville-Fictive<br>et Camille EXEMPLE-TEST (exemple fictif).</p>
<p>Article 1 — Engagement. Le salarié est engagé à compter du 05/01/2026 en qualité d'agent polyvalent.</p>
<p>Article 2 — Durée du travail. La durée du travail est fixée à 35 heures par semaine.</p>
<p>Article 3 — Rémunération. Le salarié percevra un salaire de 13,80 € brut de l'heure.</p>
<p>Article 4 — Période d'essai de deux mois.</p><p>Convention collective applicable : exemple fictif (non précisée)</p><p>Fait en deux exemplaires.</p></body></html>''')
pointages = []
d = datetime.date(2026, 10, 26)
while d <= datetime.date(2026, 11, 29):
    wd = d.weekday()
    if wd < 5:
        if d == datetime.date(2026, 11, 12): pointages.append(dict(jour=d.isoformat(), debut="14:00", fin="22:40", pauseMin=20))
        else: pointages.append(dict(jour=d.isoformat(), debut="07:30", fin="16:20", pauseMin=30))
    elif wd == 5 and d == datetime.date(2026, 11, 21): pointages.append(dict(jour=d.isoformat(), debut="08:00", fin="13:00", pauseMin=0))
    elif wd == 6 and d == datetime.date(2026, 11, 15): pointages.append(dict(jour=d.isoformat(), debut="09:00", fin="13:00", pauseMin=0))
    d += datetime.timedelta(days=1)
json.dump(dict(contrat=CONTRAT, pointages=pointages, fiches=verite, nb=len(cas), nb_photos=len(photos), pages_grand=len(grand),
               fichiers_pdf=1 + len(cdi_txt[4:])), open("verite_lot.json", "w"), ensure_ascii=False, indent=1)
from collections import Counter
print("fiches", len(cas), "photos", len(photos), "pages grand PDF", len(grand), "PDF séparés", len(cdi_txt[4:]), Counter(c.get("erreur") for c in cas))

# ---- montants attendus des anomalies plantées, calculés INDÉPENDAMMENT (référence Python, fractions exactes) ----
def lignes_justes(c):
    j = dict(c); j.pop("erreur", None)
    s = smic(c["periode"])
    e = c.get("erreur")
    if e == "sous_smic": j["taux"] = float(s)
    if e == "taux_contrat": j["taux"] = CONTRAT["taux"]
    if e == "heures_contrat": j["heures_base"] = round(CONTRAT["hebdo"] * 52 / 12, 2)
    if e == "hs50": j["hs25"] = round(8 * 52 / 12, 2); j["hs50"] = round(c["hs25"] - 8 * 52 / 12, 2)
    if c["type"] != "cdi": j["avec_fin"] = True
    a = calcul_mois(j)
    t = F(str(j["taux"]))
    return {"base": a["base"], "hs": a["hs"], "fin": a["fin"], "iccp": a["iccp"]}
def minutes(h): a, b = map(int, h.split(":")); return a * 60 + b
def pointage_attendu(entieres=True):
    sem = {}
    for p_ in pointages:
        d0 = datetime.date.fromisoformat(p_["jour"]); lun = d0 - datetime.timedelta(days=d0.weekday())
        f_ = minutes(p_["fin"]) - minutes(p_["debut"]) - p_["pauseMin"]; sem[lun] = sem.get(lun, 0) + f_
    h25 = h50 = 0
    for lun, m in sem.items():
        if (lun + datetime.timedelta(days=6)).strftime("%Y-%m") != "2026-11": continue
        if entieres and lun.strftime("%Y-%m") != "2026-11": continue  # semaine à cheval : « à vérifier », hors total sûr
        hs = max(0, m - 2100); h25 += min(hs, 480); h50 += max(0, hs - 480)
    t = F("13.80")
    return cents(F(h25, 60) * t * F(5, 4)) + cents(F(h50, 60) * t * F(3, 2)), h25, h50
attendus = {}
for c in cas:
    e = c.get("erreur")
    if not e or e == "retenues": continue
    if e == "pointage_hs": attendus[c["ref"]] = pointage_attendu()[0]; continue
    f = fiche(c); L = f["L"]; J = lignes_justes(c)
    paye = {"base": L["base"], "hs": L["hs25"] + L["hs50"], "fin": L["fin"], "iccp": L["iccp"]}
    attendus[c["ref"]] = sum(max(0, J[k] - paye[k]) for k in J if J[k] - paye[k] >= 100)
v = json.load(open("verite_lot.json")); v["manques_attendus_c"] = attendus; v["pointage_hs_attendu"] = pointage_attendu()
json.dump(v, open("verite_lot.json", "w"), ensure_ascii=False, indent=1)
print("total attendu des anomalies plantées (texte, hors photos) :", sum(m for r, m in attendus.items() if not next(x for x in v["fiches"] if x["ref"] == r)["photo"]) / 100, "€")
