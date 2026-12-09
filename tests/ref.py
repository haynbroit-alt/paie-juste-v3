"""Référence indépendante de Paie Juste v2 (Python, fractions exactes, arrondi au centime « half-up »).

Écrite à partir des textes officiels, SANS reprendre le code JavaScript :
  - SMIC : Urssaf « Montant du Smic » (12,02 € / 12,31 € / 12,51 € en 2026 ; 11,88 € en 2025)
  - PMSS : Urssaf « Plafonds de la Sécurité sociale » (4 005 € en 2026, 3 925 € en 2025)
  - cotisations salariales : service-public F2302 + Urssaf « Taux de cotisations secteur privé »
  - heures sup : service-public F2391 ; heures complémentaires : L3123-29 ; IFM : L1251-32 ; précarité : L1243-8
  - ICCP : service-public F24661 (assiette = brut + indemnité de fin de contrat)
"""
from fractions import Fraction as F
import json, math, random, sys

def cents(x):
    """Arrondi half-up (loin de zéro) au centime, résultat en centimes (int)."""
    x = F(x) * 100
    n = math.floor(abs(x) + F(1, 2))
    return n if x >= 0 else -n

def eur(c):  # centimes -> nombre
    return c / 100

BAREMES = {
    2026: dict(pmss=4005, pas_mois_4=16020, smic=[("2026-01", "12.02"), ("2026-06", "12.31"), ("2026-12", "12.51")]),
    2025: dict(pmss=3925, pas_mois_4=15700, smic=[("2025-01", "11.88")]),
}

def smic(periode):
    y = int(periode[:4]); v = None
    for d, h in BAREMES[y]["smic"]:
        if periode >= d: v = F(h)
    return v

def tranches_semaine(H_min, legal=2100):
    """Bornes en minutes cumulées : [(nom, de, a)]"""
    t = []
    if H_min < legal:
        d1 = math.floor(F(H_min, 10) + F(1, 2))   # 1/10 du contrat, arrondi à la minute
        t += [("n", 0, H_min), ("hc1", H_min, min(legal, H_min + d1)), ("hc2", min(legal, H_min + d1), legal)]
    else:
        t += [("n", 0, legal)]
    t += [("hs1", legal, legal + 480), ("hs2", legal + 480, None)]
    return t

MULT = {"n": F(1), "hc1": F(11, 10), "hc2": F(125, 100), "hs1": F(125, 100), "hs2": F(3, 2)}

def minutes_dans(t, total):
    out = {}
    for k, a, b in t:
        hi = total if b is None else min(total, b)
        out[k] = max(0, hi - a)
    return out

def taux_horaire(inp):
    if inp["mode"] == "horaire":
        return F(str(inp["taux"]))
    H = round_half_up_min(inp["hebdo"])
    t = tranches_semaine(H)
    eq = sum(F(m, 60) * MULT[k] for k, m in minutes_dans(t, H).items())  # heures payées équivalentes / semaine
    return F(str(inp["mensuel"])) / (eq * F(52, 12))

def round_half_up_min(hours):
    return math.floor(F(str(hours)) * 60 + F(1, 2))

def cotisations(brut, hs, hc, frais, inp):
    y = int(inp['periode'][:4]); B = BAREMES[y]; PM = F(B['pmss']); P4 = F(B['pas_mois_4'])
    b = F(brut, 100)
    # --- cotisations
    L = {}
    t1 = min(b, PM); t2 = max(F(0), min(b, 8 * PM) - PM)
    L["vp"] = cents(t1 * F(69, 1000)); L["vd"] = cents(b * F(4, 1000))
    L["a1"] = cents(t1 * F(315, 10000)); L["c1"] = cents(t1 * F(86, 10000))
    L["a2"] = cents(t2 * F(864, 10000)) if t2 > 0 else 0
    L["c2"] = cents(t2 * F(108, 10000)) if t2 > 0 else 0
    L["cet"] = cents(min(b, 8 * PM) * F(14, 10000)) if b > PM else 0
    L["apec"] = cents(min(b, 4 * PM) * F(24, 100000)) if inp.get("cadre") else 0
    L["am"] = cents(b * F(13, 1000)) if inp.get("alsace") else 0
    assiette = F(9825, 10000) * min(b, P4) + max(F(0), b - P4)
    L["csgd"] = cents(assiette * F(68, 1000)); L["csgn"] = cents(assiette * F(24, 1000)); L["crds"] = cents(assiette * F(5, 1000))
    cot = sum(L.values())
    hsbase = F(hs + hc, 100)
    reduc = cents(hsbase * F(1131, 10000))
    mut = cents(F(str(inp.get("mutuelle", 0))))
    cot_total = cot - reduc + mut
    net_av = brut - cot_total
    hs_fiscal = cents(hsbase - hsbase * F(1131, 10000) + F(reduc, 100) - hsbase * F(9825, 10000) * F(68, 1000))
    exo = 0
    if inp.get("hs_exo"):
        reste = max(0, cents(F(7500) - F(str(inp.get("hs_exo_deja", 0)))))
        exo = min(max(0, hs_fiscal), reste)
    net_imp = net_av + L["csgn"] + L["crds"] - exo
    pas = cents(F(max(0, net_imp), 100) * F(str(inp.get("pas", 0))) / 100)
    net_verse = net_av - pas + frais
    return L, cot_total, reduc, net_av, net_imp, pas, net_verse

def calcul(inp):
    per = inp["periode"]; y = int(per[:4]); B = BAREMES[y]
    PM = F(B["pmss"]); P4 = F(B["pas_mois_4"])
    H = round_half_up_min(inp["hebdo"]); t = tranches_semaine(H)
    th = taux_horaire(inp)
    tot = {k: 0 for k in MULT}; couvert = {k: 0 for k in MULT}
    for h in inp["semaines"]:
        m = round_half_up_min(h)
        for k, v in minutes_dans(t, m).items(): tot[k] += v
        if inp["mode"] == "mensuel":
            for k, v in minutes_dans(t, min(m, H)).items(): couvert[k] += v
    pay = {k: tot[k] - couvert[k] for k in tot}
    amt = {k: cents(F(pay[k], 60) * th * MULT[k]) for k in pay}
    if inp["mode"] == "mensuel":
        base = cents(F(str(inp["mensuel"]))) + amt["n"]
    else:
        base = amt["n"]
    hc = amt["hc1"] + amt["hc2"]; hs = amt["hs1"] + amt["hs2"]
    primes = cents(F(str(inp.get("primes", 0))))
    frais = cents(F(str(inp.get("frais", 0))))
    brut_c = base + hc + hs + primes
    fin = iccp = 0
    if inp["type"] in ("cdd", "interim"):
        if inp.get("avec_fin"):
            fin = cents(F(brut_c, 100) * F(str(inp.get("taux_fin", 10))) / 100)
        avec_iccp = inp.get("avec_fin") if inp["type"] == "interim" else inp.get("avec_iccp")
        if avec_iccp:
            iccp = cents((F(brut_c, 100) + F(fin, 100)) / 10)
    brut = brut_c + fin + iccp
    L, cot_total, reduc, net_av, net_imp, pas, net_verse = cotisations(brut, hs, hc, frais, inp)
    s = smic(per)
    sous_smic = None
    if s is not None and th > 0:
        thr = F(round(th * 10000), 10000)
        sous_smic = bool(thr < s - F(4, 1000))
    return dict(base=base, hc=hc, hs=hs, primes=primes, fin=fin, iccp=iccp, brut=brut, cotisations=cot_total,
                lignes=L, reduc=reduc, net_avant_impot=net_av, net_imposable=net_imp, pas=pas, net_verse=net_verse,
                th=float(th), smic=float(s) if s else None, sous_smic=sous_smic)

def calcul_mois(inp):
    """Mode « fiche » : quantités mensuelles lues sur le bulletin (heures × taux × majoration, arrondi par ligne)."""
    th = F(str(inp["taux"]))
    lig = lambda h, m: cents(F(str(h or 0)) * th * m)
    base = lig(inp["heures_base"], 1)
    hs = lig(inp.get("hs25"), F(5, 4)) + lig(inp.get("hs50"), F(3, 2))
    hc = lig(inp.get("hc10"), F(11, 10)) + lig(inp.get("hc25"), F(5, 4))
    primes = cents(F(str(inp.get("primes", 0))))
    bs = base + hs + hc + primes
    fin = iccp = 0
    if inp["type"] != "cdi":
        if inp.get("avec_fin"): fin = cents(F(bs, 100) * F(str(inp.get("taux_fin", 10))) / 100)
        if (inp.get("avec_fin") if inp["type"] == "interim" else inp.get("avec_iccp")): iccp = cents((F(bs, 100) + F(fin, 100)) / 10)
    brut = bs + fin + iccp
    L, cot, reduc, net_av, net_imp, pas, net_verse = cotisations(brut, hs, hc, 0, inp)
    s = smic(inp["periode"])
    return dict(base=base, hs=hs, hc=hc, primes=primes, fin=fin, iccp=iccp, brut=brut, cotisations=cot, net_avant_impot=net_av,
                pas=pas, net_verse=net_verse, sous_smic=bool(F(str(inp["taux"])) < s - F(4, 1000)))

def gen_mois(n=400, seed=7):
    rnd = random.Random(seed); out = []
    for i in range(n):
        y = rnd.choice([2025, 2026]); m = rnd.randint(1, 12); per = f"{y}-{m:02d}"
        typ = rnd.choice(["cdi", "cdd", "interim"])
        partiel = rnd.random() < 0.3
        hb = rnd.choice([151.67, 169, 140, 104, 86.67, 121.33, 35 * 52 / 12]) if not partiel else rnd.choice([104, 86.67, 121.33, 60.67])
        hb = round(hb, 2)
        inp = dict(periode=per, type=typ, taux=round(rnd.uniform(11.5, 60), 2) if rnd.random() < .8 else round(rnd.uniform(60, 400), 2),
                   heures_base=hb, primes=round(rnd.choice([0, 0, rnd.uniform(0, 900)]), 2), cadre=rnd.random() < .2, alsace=rnd.random() < .1,
                   mutuelle=round(rnd.choice([0, rnd.uniform(5, 80)]), 2), pas=round(rnd.choice([0, rnd.uniform(0, 20)]), 1))
        if partiel: inp.update(hc10=round(rnd.uniform(0, 12), 2), hc25=round(rnd.choice([0, rnd.uniform(0, 10)]), 2))
        else: inp.update(hs25=round(rnd.choice([0, rnd.uniform(0, 34.67)]), 2), hs50=round(rnd.choice([0, 0, rnd.uniform(0, 20)]), 2))
        if typ != "cdi":
            inp["avec_fin"] = rnd.random() < .5; inp["avec_iccp"] = rnd.random() < .5
            if typ == "cdd" and rnd.random() < .2: inp["taux_fin"] = 6
        inp["attendu"] = calcul_mois(inp); out.append(inp)
    # cas publiés / faits à la main
    fixes = [dict(nom="SMIC déc. 2026 151,67 h", periode="2026-12", type="cdi", taux=12.51, heures_base=151.67),
             dict(nom="CDD F24661 18300", periode="2026-03", type="cdd", taux=100, heures_base=183, avec_fin=True, avec_iccp=True)]
    for f in fixes: f["attendu"] = calcul_mois(f); out.append(f)
    return out

def gen_cases(n=1500, seed=20261205):
    rnd = random.Random(seed); cases = []
    # cas « mains » connus
    fixed = [
        dict(nom="SMIC 35h mensuel nov 2026", type="cdi", mode="mensuel", mensuel=1867.02, hebdo=35, semaines=[35,35,35,35], periode="2026-11"),
        dict(nom="SMIC 35h mensuel déc 2026 (12,51)", type="cdi", mode="mensuel", mensuel=1897.35, hebdo=35, semaines=[35,35,35,35], periode="2026-12"),
        dict(nom="horaire 12,51 déc 2026 + 4 HS", type="cdi", mode="horaire", taux=12.51, hebdo=35, semaines=[39,35,35,35], periode="2026-12"),
        dict(nom="CDD exemple service-public F24661 (18 300 € brut -> fin 1 830, ICCP 2 013)", type="cdd", mode="mensuel", mensuel=18300, hebdo=35, semaines=[35,35,35,35], periode="2026-10", avec_fin=True, avec_iccp=True),
        dict(nom="intérim fin de mission", type="interim", mode="horaire", taux=13.5, hebdo=35, semaines=[35,35,44,30], periode="2026-09", avec_fin=True),
        dict(nom="temps partiel 20 h avec HC", type="cdi", mode="horaire", taux=12.31, hebdo=20, semaines=[20,23,26,30], periode="2026-08"),
        dict(nom="cadre au-dessus du plafond", type="cdi", mode="mensuel", mensuel=6000, hebdo=35, semaines=[35,35,35,35], periode="2026-03", cadre=True),
        dict(nom="très haut salaire (CSG > 4 PASS, T2 > 8 PMSS)", type="cdi", mode="mensuel", mensuel=40000, hebdo=35, semaines=[35,35,35,35], periode="2026-03", cadre=True),
        dict(nom="Alsace-Moselle + PAS + mutuelle + HS exo", type="cdi", mode="horaire", taux=15, hebdo=35, semaines=[41,40,42,38], periode="2026-04", alsace=True, pas=7.5, mutuelle=32.5, hs_exo=True),
        dict(nom="zéro heure", type="cdi", mode="horaire", taux=12.31, hebdo=35, semaines=[0], periode="2026-02"),
        dict(nom="39 h mensuel (HS structurelles)", type="cdi", mode="mensuel", mensuel=2300, hebdo=39, semaines=[39,39,39,39], periode="2026-05"),
        dict(nom="2025 SMIC", type="cdi", mode="mensuel", mensuel=1801.80, hebdo=35, semaines=[35,35,35,35], periode="2025-07"),
    ]
    cases += fixed
    for i in range(n):
        typ = rnd.choice(["cdi", "cdd", "interim"])
        mode = rnd.choice(["horaire", "mensuel"])
        hebdo = rnd.choice([10, 15, 17.5, 20, 24, 28, 30, 32, 35, 35, 35, 35, 37.5, 39])
        per = rnd.choice(["2026-%02d" % m for m in range(1, 13)] + ["2025-%02d" % m for m in range(1, 13)])
        c = dict(nom="fuzz%d" % i, type=typ, mode=mode, hebdo=hebdo, periode=per)
        if mode == "horaire": c["taux"] = round(rnd.uniform(8, 60), rnd.choice([0, 1, 2]))
        else: c["mensuel"] = round(rnd.uniform(500, 12000), rnd.choice([0, 2]))
        nb = rnd.choice([4, 4, 5])
        c["semaines"] = [round(max(0, rnd.gauss(hebdo + rnd.choice([0, 0, 2, 6, 12]), 4)) * 4) / 4 for _ in range(nb)]
        if rnd.random() < .3: c["primes"] = round(rnd.uniform(0, 500), 2)
        if rnd.random() < .3: c["frais"] = round(rnd.uniform(0, 200), 2)
        if typ != "cdi":
            c["avec_fin"] = rnd.random() < .6
            c["avec_iccp"] = rnd.random() < .6
            c["taux_fin"] = rnd.choice([10, 10, 6])
        c["cadre"] = rnd.random() < .25
        c["alsace"] = rnd.random() < .15
        if rnd.random() < .5: c["pas"] = round(rnd.uniform(0, 30), 1)
        if rnd.random() < .3: c["mutuelle"] = round(rnd.uniform(0, 90), 2)
        if rnd.random() < .3:
            c["hs_exo"] = True; c["hs_exo_deja"] = rnd.choice([0, 0, 7000, 7499.5])
        cases.append(c)
    return cases

if __name__ == "__main__":
    out = sys.argv[1]
    cs = gen_cases()
    for c in cs: c["attendu"] = calcul(c)
    json.dump(cs, open(out, "w"), indent=0, ensure_ascii=False)
    print(len(cs), "cas écrits dans", out)
    if len(sys.argv) > 2:
        cm = gen_mois(); json.dump(cm, open(sys.argv[2], "w"), indent=0, ensure_ascii=False); print(len(cm), "cas « fiche » écrits dans", sys.argv[2])
