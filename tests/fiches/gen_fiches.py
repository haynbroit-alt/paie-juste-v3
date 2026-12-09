"""Fiches de paie SYNTHÉTIQUES (aucune donnée réelle) : vérité terrain + HTML. Montants calculés par la référence Python
(calcul_mois), puis erreurs volontaires injectées dans certaines fiches."""
import json, sys
sys.path.insert(0, "..")
from fractions import Fraction as F
from ref import calcul_mois, cents, cotisations

MOIS = ["", "janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]
def e(c): return f"{c/100:,.2f}".replace(",", " ").replace(".", ",")
def n(x): return f"{x:,.2f}".replace(",", " ").replace(".", ",")
def ligne_m(h, taux, mult): return cents(F(str(h)) * F(str(taux)) * mult)

CAS = [
  dict(id="f1", style="classique", periode="2026-12", type="cdi", taux=12.51, heures_base=151.67, mutuelle=32.50, pas=0, erreur=None,
       desc="CDI 35 h au SMIC de décembre 2026, juste"),
  dict(id="f2", style="clarifie", periode="2026-06", type="cdi", taux=13.20, heures_base=151.67, hs25=17.33, primes=60, mutuelle=28.10, pas=2.3, erreur=None,
       desc="CDI 39 h avec heures sup structurelles et prime, juste"),
  dict(id="f3", style="classique", periode="2026-10", type="cdi", taux=14.00, heures_base=151.67, hs25=6, mutuelle=0, pas=4.1, erreur="hs10",
       desc="CDI 35 h : 6 h sup payées +10 % au lieu de +25 %"),
  dict(id="f4", style="interim", periode="2026-03", type="interim", taux=13.00, heures_base=140, hs25=7, avec_fin=True, pas=0, erreur=None,
       desc="Intérim fin de mission avec IFM et ICCP, juste"),
  dict(id="f5", style="clarifie", periode="2026-09", type="cdd", taux=12.31, heures_base=151.67, avec_fin=True, avec_iccp=True, mutuelle=20, pas=0, erreur="iccp_sans_fin",
       desc="CDD dernier bulletin : congés payés calculés sans la prime de précarité"),
  dict(id="f6", style="classique", periode="2026-12", type="cdi", taux=12.31, heures_base=104, hc10=8, mutuelle=15, pas=0, erreur="sous_smic",
       desc="Temps partiel 24 h payé 12,31 € en décembre 2026 (sous le SMIC 12,51 €)"),
  dict(id="f7", style="clarifie", periode="2025-11", type="cdi", taux=34.30, heures_base=151.67, primes=400, cadre=True, mutuelle=61.20, pas=11.5, erreur=None,
       desc="Cadre 2025, salaire élevé, juste"),
]

def fiche(c):
    a = calcul_mois(c)
    L = {"base": a["base"], "hs25": ligne_m(c.get("hs25", 0), c["taux"], F(5, 4)), "hc10": ligne_m(c.get("hc10", 0), c["taux"], F(11, 10)),
         "primes": cents(F(str(c.get("primes", 0)))), "fin": a["fin"], "iccp": a["iccp"]}
    taux_hs = F(str(c["taux"])) * F(5, 4)
    if c["erreur"] == "hs10":
        taux_hs = F(str(c["taux"])) * F(11, 10); L["hs25"] = cents(F(str(c["hs25"])) * taux_hs)
    if c["erreur"] == "iccp_sans_fin":
        bs = L["base"]; L["iccp"] = cents(F(bs, 100) / 10)
    brut = sum(L.values())
    hs = L["hs25"]; hc = L["hc10"]
    Lc, cot, reduc, net_av, net_imp, pas, net_verse = cotisations(brut, hs, hc, 0, c)
    return dict(lignes=L, taux_hs=float(round(taux_hs, 4)), brut=brut, cot_lignes=Lc, reduc=reduc, cotisations=cot, net_avant_impot=net_av, pas=pas, net_paye=net_verse, attendu_juste=a)

def verite(c, f):
    L = f["lignes"]; y, m = c["periode"].split("-")
    v = dict(mois=int(m), annee=int(y), heures_base=c["heures_base"], taux_horaire=c["taux"], salaire_base=L["base"]/100,
             hs25_heures=c.get("hs25"), hs25_montant=L["hs25"]/100 if c.get("hs25") else None, hs50_heures=None, hs50_montant=None,
             hc10_heures=c.get("hc10"), hc10_montant=L["hc10"]/100 if c.get("hc10") else None, hc25_heures=None, hc25_montant=None,
             primes=L["primes"]/100 if L["primes"] else None, absences=None, indemnite_fin=L["fin"]/100 if L["fin"] else None,
             indemnite_conges=L["iccp"]/100 if L["iccp"] else None, brut=f["brut"]/100, mutuelle=c.get("mutuelle") or None,
             net_avant_impot=f["net_avant_impot"]/100, taux_pas=c.get("pas") if c.get("pas") else None, net_paye=f["net_paye"]/100, cadre=bool(c.get("cadre", False)))
    return v

LIB = {"vp": "Sécurité sociale plafonnée", "vd": "Sécurité sociale déplafonnée", "a1": "Complémentaire Tranche 1", "c1": "CEG T1",
       "a2": "Complémentaire Tranche 2", "c2": "CEG T2", "cet": "CET", "apec": "APEC", "am": "Maladie Alsace-Moselle",
       "csgd": "CSG déductible de l'impôt sur le revenu", "csgn": "CSG/CRDS non déductible", "crds": "CRDS"}

def html(c, f):
    L = f["lignes"]; y, m = c["periode"].split("-"); t = c["taux"]
    rows = []
    def r(z, lib, base="", taux="", mt="", cls=""):
        rows.append(f'<tr data-zone="{z}" class="{cls}"><td>{lib}</td><td>{base}</td><td>{taux}</td><td class="m">{mt}</td></tr>')
    r("base", "Salaire de base", n(c["heures_base"]), n(t), e(L["base"]))
    if c.get("hs25"): r("heures_sup", "Heures supplémentaires 25 %" if c["style"] != "interim" else "Heures sup. majorées 25%", n(c["hs25"]), f'{f["taux_hs"]:.4f}'.replace(".", ","), e(L["hs25"]))
    if c.get("hc10"): r("heures_comp", "Heures complémentaires 10 %", n(c["hc10"]), f'{t*1.1:.4f}'.replace(".", ","), e(L["hc10"]))
    if L["primes"]: r("primes", "Prime d'ancienneté" if not c.get("cadre") else "Prime d'objectifs", "", "", e(L["primes"]))
    if L["fin"]: r("indemnite_fin", "Indemnité de fin de mission" if c["type"] == "interim" else "Indemnité de fin de contrat (précarité)", e(f["brut"] - L["fin"] - L["iccp"]), "10,00 %", e(L["fin"]))
    if L["iccp"]: r("indemnite_conges", "Indemnité compensatrice de congés payés", "", "10,00 %", e(L["iccp"]))
    r("brut", "SALAIRE BRUT", "", "", e(f["brut"]), "tot")
    cot = [(k, v) for k, v in f["cot_lignes"].items() if v]
    if c["style"] == "clarifie":
        groups = {"Santé": [], "Retraite": ["vp", "vd", "a1", "c1", "a2", "c2", "cet", "apec"], "CSG/CRDS": ["csgd", "csgn", "crds"]}
        for g, ks in groups.items():
            if g == "Santé": continue
            s = sum(f["cot_lignes"][k] for k in ks)
            r("cotisations", g, "", "", "-" + e(s))
        if c.get("mutuelle"): r("cotisations", "Complémentaire santé (part salarié)", "", "", "-" + n(c["mutuelle"]))
    else:
        for k, v in cot: r("cotisations", LIB[k], "", "", "-" + e(v))
        if c.get("mutuelle"): r("cotisations", "Mutuelle frais de santé", "", "", "-" + n(c["mutuelle"]))
    if f["reduc"]: r("cotisations", "Réduction cotisations heures sup.", "", "", e(f["reduc"]))
    r("cotisations", "TOTAL COTISATIONS SALARIALES", "", "", "-" + e(f["cotisations"]), "tot")
    r("net_avant_impot", "NET À PAYER AVANT IMPÔT SUR LE REVENU", "", "", e(f["net_avant_impot"]), "tot big")
    r("pas", "Impôt sur le revenu prélevé à la source", "", (n(c["pas"]) + " %") if c.get("pas") else "0,00 %", "-" + e(f["pas"]))
    r("net_paye", "NET PAYÉ EN EUROS", "", "", e(f["net_paye"]), "tot big")
    agence = c["type"] == "interim"
    entete = f'''<div class="hd"><div><b>{"INTÉRIM FICTIF EXEMPLE" if agence else "ENTREPRISE FICTIVE EXEMPLE SARL"}</b><br>12 rue de l'Exemple, 00000 Ville-Fictive<br>SIRET 000 000 000 00000 · APE 0000Z</div>
<div class="per"><b>BULLETIN DE PAIE</b><br>Période du 01/{m}/{y} au fin {MOIS[int(m)]} {y}<br>Paiement le {"28" if int(m)!=2 else "26"}/{m}/{y}</div></div>
<div class="sal"><div>Salarié : <b>Camille EXEMPLE-TEST</b><br>N° SS : 0 00 00 00 000 000 00</div><div>Emploi : {"Cadre administratif" if c.get("cadre") else "Agent polyvalent"}<br>Statut : {"Cadre" if c.get("cadre") else "Non cadre"}<br>Contrat : {"Mission d'intérim" if agence else c["type"].upper()}</div></div>'''
    style = {"classique": "font-family: 'DejaVu Serif', serif; background:#fff;", "clarifie": "font-family: 'DejaVu Sans', sans-serif; background:#fbfbf7;", "interim": "font-family: 'DejaVu Sans Mono', monospace; background:#f6f9ff;"}[c["style"]]
    return f'''<!doctype html><html><head><meta charset="utf-8"><style>
body{{margin:0;padding:28px;width:760px;{style}color:#111;font-size:13px}}
.hd{{display:flex;justify-content:space-between;border:2px solid #222;padding:10px;margin-bottom:8px}} .per{{text-align:right}}
.sal{{display:flex;justify-content:space-between;border:1px solid #666;padding:8px;margin-bottom:10px}}
table{{width:100%;border-collapse:collapse}} th,td{{border:1px solid #999;padding:4px 6px}} th{{background:#e6e6e6;text-align:left}}
td.m{{text-align:right;white-space:nowrap}} td:nth-child(2),td:nth-child(3){{text-align:right;width:90px}}
tr.tot td{{font-weight:bold;background:#f0f0f0}} tr.big td{{font-size:15px}}
.ft{{margin-top:10px;font-size:11px;color:#444}}
</style></head><body>{entete}<table><tr><th>Rubrique</th><th>Base</th><th>Taux</th><th>Montant salarié</th></tr>{"".join(rows)}</table>
<div class="ft">Document fictif généré pour des tests — aucune donnée réelle. Conservez ce bulletin sans limitation de durée.</div></body></html>'''

if __name__ == "__main__":
    out = []
    for c in CAS:
        f = fiche(c)
        open(f'{c["id"]}.html', "w").write(html(c, f))
        out.append(dict(id=c["id"], desc=c["desc"], erreur=c["erreur"], entree=c, verite=verite(c, f), bulletin=dict(brut=f["brut"], net_avant_impot=f["net_avant_impot"]),
                        juste=dict(brut=f["attendu_juste"]["brut"])))
    json.dump(out, open("verite.json", "w"), ensure_ascii=False, indent=1)
    for o in out: print(o["id"], o["desc"], "brut bulletin", o["bulletin"]["brut"], "brut juste", o["juste"]["brut"])
