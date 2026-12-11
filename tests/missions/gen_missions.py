"""Fiches d'intérim FICTIVES (aucune donnée réelle) dans la mise en page des vraies fiches (rubriques de plusieurs contrats, période sur 2 lignes,
colonne calendrier, fiche sur 2 pages), avec des cas connus. Le calcul « attendu » ci-dessous est INDÉPENDANT du code de l'appli (Python, fractions exactes) :
il applique les règles écrites dans la loi (L1251-32 : IFM = 10 % du brut ; L1251-19 : congés payés = 10 % du brut IFM comprise).
Sortie : out/*.html (un dossier PDF par scénario) + verite_missions.json."""
import json, sys, os
from fractions import Fraction as F
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from ref import cotisations

def c(x):                       # euros (Fraction) -> centimes, arrondi à l'unité supérieure à .5
    x = F(x) * 100
    return int((x + F(1, 2)).__floor__()) if x >= 0 else -int((-x + F(1, 2)).__floor__())
def n3(x): return f"{float(x):,.3f}".replace(",", " ").replace(".", ",")
def e2(cent):
    s = f"{abs(cent)/100:,.2f}".replace(",", " ").replace(".", ",")
    return ("-" if cent < 0 else "") + s
def d_fr(j): return f"{j[8:10]}/{j[5:7]}/{j[0:4]}"

AGENCES = {"NORD": ("111222333", "00017"), "SUD": ("444555666", "00024")}
NORM = lambda s: "".join(ch for ch in s.lower() if ch.isalnum())

KIND = {  # type -> (code, libellé, rémunération soumise ?)
    "normal": ("1110", "Hrs normales °", True), "hs25": ("1120", ".Hrs Sup 125%", True), "hs50": ("1121", ".Hrs Sup 150%", True),
    "nuit": ("1130", "Hrs de nuit", True), "dimanche": ("1150", "Hrs Dimanche", True), "ferie": ("1160", "Hrs Jour Férié", True),
    "conge": ("1170", "Hrs Congés payés pris °", True), "formation": ("1180", "Hrs Formation °", True),
    "panier": ("1522", "Panier Jour Soumis", True), "absence": ("1190", "Absence non payée", True),
}
COEF = {"hs25": F(5, 4), "hs50": F(3, 2)}

def bloc(num, client, du, au, lignes, ifm="ok", iccp="ok", trajet=None, cet_acquis=None, cet_pris=None, extra_base=0):
    return dict(num=num, client=client, du=du, au=au, lignes=lignes, ifm=ifm, iccp=iccp, trajet=trajet, cet_acquis=cet_acquis, cet_pris=cet_pris, extra_base=extra_base)

def calc_bloc(b):
    """Montants du bloc : lignes, base soumise, IFM et ICCP tels qu'ils seront imprimés (avec la faute plantée), et ce que la loi exigerait."""
    rows, base = [], 0
    for (k, q, rate) in b["lignes"]:
        q, rate = F(str(q)), F(str(rate))
        amt = c(q * rate)
        if k == "absence": amt = -amt
        rows.append(dict(k=k, q=q, rate=rate, amt=amt)); base += amt
    base_tot = base + b.get("extra_base", 0)   # base de la mission entière si l'agence verse l'IFM une seule fois, à la fin
    due_ifm = c(F(base_tot, 100) / 10)
    due_iccp = c((F(base_tot, 100) + F(due_ifm, 100)) / 10)
    ifm = b["ifm"]; iccp = b["iccp"]
    if ifm == "ok": p_ifm, ifm_base, ifm_rate = due_ifm, base_tot, F(1, 10)
    elif ifm == "absent" or ifm == "none": p_ifm, ifm_base, ifm_rate = 0, None, None
    elif ifm == "partiel": ifm_rate = F(5, 100); ifm_base = base_tot; p_ifm = c(F(base_tot, 100) * ifm_rate)
    else: raise ValueError(ifm)
    if iccp == "ok": p_iccp, iccp_base = c((F(base_tot, 100) + F(p_ifm, 100)) / 10), base_tot + p_ifm
    elif iccp == "sans_ifm": p_iccp, iccp_base = c(F(base_tot, 100) / 10), base_tot
    elif iccp == "absent" or iccp == "none": p_iccp, iccp_base = 0, None
    else: raise ValueError(iccp)
    return dict(rows=rows, base=base, due_ifm=due_ifm, due_iccp=due_iccp, p_ifm=p_ifm, ifm_base=ifm_base, ifm_rate=ifm_rate, p_iccp=p_iccp, iccp_base=iccp_base)

def html_slip(s, calcs, tot):
    """Deux pages : rubriques (page 1) ; cotisations et net (page 2)."""
    siret, nic = AGENCES[s["agence"]]
    per = s["periode"]; y, m = per.split("-")
    import calendar
    last = calendar.monthrange(int(y), int(m))[1]
    deb, fin = f"01/{m}/{y}", f"{last:02d}/{m}/{y}"
    cal = iter(["J", "V", "S", "D", "L", "M"]); k = [0]
    def calcell():
        k[0] += 1; return f"{['J','V','S','D','L','M','M'][k[0]%7]} {k[0]:02d}"
    rows = []
    def r(*cells, cls=""):
        rows.append(f'<tr class="{cls}">' + "".join(f'<td class="{"n" if i>0 else ""}">{x}</td>' for i, x in enumerate(cells)) + "</tr>")
    for b, cb in zip(s["blocs"], calcs):
        r(f'Contrat {b["num"]} {b["client"]}', f'F {d_fr(b["du"])} {d_fr(b["au"])}', calcell(), cls="ct")
        for row in cb["rows"]:
            code, lib, _ = KIND[row["k"]]
            hours = row["k"] != "panier"
            r(f"{code} {lib}", n3(row["q"]), n3(row["rate"]), e2(row["amt"]), calcell(), "7,50")
        if b["cet_acquis"]: r("1921 CET Acquis ~", n3(F(b["cet_acquis"])), "1,000", e2(-c(F(str(b["cet_acquis"])))), calcell())
        if b["cet_pris"]: r("1922 CET Pris", n3(F(b["cet_pris"])), "1,000", e2(c(F(str(b["cet_pris"])))), calcell())
        if cb["p_ifm"]: r("1900 IFM", n3(F(cb["ifm_base"], 100)), n3(cb["ifm_rate"]), e2(cb["p_ifm"]), calcell(), "7,50")
        if cb["p_iccp"]: r("1910 ICP", n3(F(cb["iccp_base"], 100)), "0,100", e2(cb["p_iccp"]), calcell())
    entete = [f"<div>BULLETIN DE PAYE</div>", "<div>Période de paye</div>", f"<div>du {deb} au {fin}</div>", "<div>Convention Travail Temporaire</div>",
              f"<div>AGENCE FICTIVE {s['agence']} SARL</div>", "<div>1 RUE DES TESTS</div>", "<div>75000 VILLEFICTIVE</div>",
              f'<div class="l2"><span>Salarié</span><span>{s["mat"]}</span></div>', '<div class="l2"><span>N° sécu. soc.</span><span>1 00 00 00 000 000 00</span></div>',
              f'<div class="l2"><span>Siret :</span><span>{siret}{nic}</span><span>Naf 7820Z</span></div>']
    if s.get("cdii"): entete.append("<div>Contrat : CDI intérimaire (CDII)</div>")
    if s.get("saison"): entete.append("<div>Motif : emploi saisonnier</div>")
    p1 = "".join(entete) + '<table><tr class="th"><td>N°</td><td>Rubrique</td><td>Base</td><td>Taux</td><td>Payer</td><td>Retenir</td><td>Patronales</td><td>Calendrier</td></tr>'.replace("<td>N°</td><td>Rubrique</td><td>Base</td><td>Taux</td><td>Payer</td><td>Retenir</td><td>Patronales</td><td>Calendrier</td>", "<td>N°</td><td>Rubrique</td><td>Base</td><td>Taux</td><td>Payer</td><td>Retenir</td><td>Patronales</td><td>Calendrier</td>") + "".join(rows) + \
         f'<tr class="tot"><td>Total Brut total *</td><td class="n">{e2(tot["brut"])}</td><td class="n">{calcell()}</td></tr></table>'
    cot = tot["cot"]
    p2rows = []
    def r2(*cells): p2rows.append("<tr>" + "".join(f'<td class="{"n" if i>0 else ""}">{x}</td>' for i, x in enumerate(cells)) + "</tr>")
    LIB = [("vp", "Sécurité sociale plafonnée"), ("vd", "Sécurité sociale déplafonnée"),
           ("a1", "Complémentaire Tranche 1"), ("c1", "CEG T1"),
           ("a2", "Complémentaire Tranche 2"), ("c2", "CEG T2"),
           ("cet", "CET"), ("apec", "APEC"), ("am", "Maladie Alsace-Moselle"),
           ("csgd", "CSG déductible de l'impôt sur le revenu"),
           ("csgn", "CSG/CRDS non déductible"), ("crds", "CRDS")]
    for key, lab in LIB:
        if tot["L"].get(key):
            r2(lab, e2(-tot["L"][key]))
    if tot.get("reduc"):
        r2("Réduction cotisations heures sup.", e2(tot["reduc"]))
    if tot.get("mut"):
        r2("Mutuelle frais de santé", e2(-tot["mut"]))
    r2("TOTAL COTISATIONS SALARIALES", e2(-cot))
    r2("Total NET A PAYER AVANT IMPOTS SUR LE REVENU", e2(tot["net_av"]))
    if tot.get("pas"):
        r2("Impôt sur le revenu prélevé à la source", e2(-tot["pas"]))
    for (b, cb) in zip(s["blocs"], calcs):
        if b["trajet"]:
            q, rate = F(str(b["trajet"][0])), F(str(b["trajet"][1]))
            r2("5275 Indem. de trajet", n3(q), n3(rate), e2(c(q * rate)), b["num"])
    r2("Payé par Virement le " + fin[:6] + y[2:], f"Net à payer {e2(tot['net_paye'])} Eur", e2(tot["net_paye"]))
    r2("Cumuls", "Hrs travaillées", "Salaire brut", "Net imposable")
    p2 = "<div>BULLETIN DE PAYE</div><div>Période de paye</div>" + f"<div>du {deb} au {fin}</div>" + f'<div class="l2"><span>Salarié</span><span>{s["mat"]}</span></div><table>' + "".join(p2rows) + "</table>"
    return f'<section class="pg">{p1}</section><section class="pg">{p2}</section>'

def slip_calc(s, faux=True):
    calcs = [calc_bloc(b) for b in s["blocs"]]
    brut = 0; hs = 0
    if faux and s.get("faux_ligne"):   # montant imprimé faux pour une ligne : la base des 10 % reste celle de la loi
        i, delta = s["faux_ligne"]; calcs[0]["rows"][i]["amt"] += delta; calcs[0]["base"] += delta
    for b, cb in zip(s["blocs"], calcs):
        brut += cb["base"] + cb["p_ifm"] + cb["p_iccp"]
        if b["cet_acquis"]: brut -= c(F(str(b["cet_acquis"])))
        if b["cet_pris"]: brut += c(F(str(b["cet_pris"])))
        hs += sum(r["amt"] for r in cb["rows"] if r["k"] in ("hs25", "hs50"))
    inp = dict(periode=s["periode"], cadre=False, alsace=False, mutuelle=9.60, pas=0)
    L, cot, reduc, net_av, net_imp, pas, net_verse = cotisations(brut, hs, 0, 0, inp)
    trajets = sum(c(F(str(b["trajet"][0])) * F(str(b["trajet"][1]))) for b in s["blocs"] if b["trajet"])
    mut = c(F(str(inp.get("mutuelle", 0))))
    return calcs, dict(brut=brut, cot=cot, L=L, reduc=reduc, pas=pas, mut=mut, net_av=net_av, net_paye=net_av - pas + trajets)

# ------------------------------------------------------------------ scénarios : (id, fiches, attendu par mission)
SC = []
def sc(id, titre, slips): SC.append(dict(id=id, titre=titre, slips=slips))
def slip(mat, agence, periode, blocs, **kw): return dict(mat=mat, agence=agence, periode=periode, blocs=blocs, **kw)

# S1 : deux missions le même mois, deux taux différents (12,10 € et 13,40 €), avec heures sup, nuit, dimanche, férié, panier ; tout juste
sc("S1", "2 missions le même mois, 2 taux", [slip("1000001", "NORD", "2025-04", [
    bloc("20001", "CHANTIER ALPHA", "2025-04-01", "2025-04-17", [("normal", 120, "12.10"), ("hs25", 8, "15.125"), ("panier", 14, "2.70")]),
    bloc("20002", "ATELIER BETA", "2025-04-22", "2025-04-30", [("normal", 40, "13.40"), ("nuit", 6, "14.74"), ("dimanche", 7, "20.10"), ("ferie", 7, "13.40")], trajet=(5, "10.30")),
])])
# S2 : une mission sur 2 mois (IFM et ICCP payés à chaque fiche), le taux change d'un mois à l'autre
sc("S2", "1 mission sur 2 mois, taux différent", [
    slip("1000002", "NORD", "2025-02", [bloc("20010", "USINE GAMMA", "2025-02-03", "2025-02-28", [("normal", 140, "12.20"), ("hs25", 6, "15.25")])]),
    slip("1000002", "NORD", "2025-03", [bloc("20010", "USINE GAMMA", "2025-03-01", "2025-03-21", [("normal", 112, "12.50"), ("absence", 7, "12.50")])]),
])
# S3 : changement de taux AU MILIEU d'une mission, sur la même fiche (deux lignes d'heures normales) + heures sup au taux de la 1re période ; tout juste
sc("S3", "changement de taux en cours de mission", [slip("1000003", "SUD", "2025-05", [
    bloc("20020", "ENTREPOT DELTA", "2025-05-02", "2025-05-30", [("normal", 70, "12.30"), ("normal", 66, "12.60"), ("hs25", 4, "15.375")], cet_acquis="120.00"),
])])
# S4 : IFM absente (ICCP payée sur la base sans IFM) : 🟠 tant que la fin de mission n'est pas confirmée
sc("S4", "IFM absente", [slip("1000004", "NORD", "2025-06", [bloc("20030", "CHANTIER EPSILON", "2025-06-02", "2025-06-27", [("normal", 130, "12.40")], ifm="absent", iccp="sans_ifm")])])
# S5 : IFM payée à 5 % au lieu de 10 % : 🔴 sûr
sc("S5", "IFM partielle (5 %)", [slip("1000005", "SUD", "2025-06", [bloc("20040", "ATELIER ZETA", "2025-06-02", "2025-06-27", [("normal", 130, "12.40"), ("hs25", 10, "15.50")], ifm="partiel")])])
# S6 : ICCP calculée sans l'IFM : 🔴 sûr
sc("S6", "ICCP sans IFM", [slip("1000006", "NORD", "2025-07", [bloc("20050", "CHANTIER ETA", "2025-07-01", "2025-07-25", [("normal", 150, "12.60")], iccp="sans_ifm")])])
# S7 : ICCP absente alors que l'IFM est payée : 🔴 sûr
sc("S7", "ICCP absente, IFM payée", [slip("1000007", "SUD", "2025-07", [bloc("20060", "ENTREPOT THETA", "2025-07-01", "2025-07-25", [("normal", 150, "12.60")], iccp="absent")])])
# S8 : CDI intérimaire : pas d'IFM, pas d'ICCP de fin de mission : rien à signaler
sc("S8", "CDI intérimaire", [slip("1000008", "NORD", "2025-08", [bloc("20070", "USINE IOTA", "2025-08-01", "2025-08-29", [("normal", 151.67, "12.70")], ifm="none", iccp="none")], cdii=True)])
# S9 : mission qui continue après des heures de formation (ni IFM ni ICCP sur la fiche) : 🟠, jamais 🔴
sc("S9", "mission continue après formation", [slip("1000009", "SUD", "2025-09", [bloc("20080", "CHANTIER KAPPA", "2025-09-01", "2025-09-30", [("normal", 100, "12.50"), ("formation", 35, "12.50")], ifm="absent", iccp="absent")])])
# S10 : heures sup à +10 % au lieu de +25 % (accord de branche possible) : 🟠 ; à +5 % : 🔴 (jamais moins de 10 %)
sc("S10", "heures sup sous-majorées", [
    slip("1000010", "NORD", "2025-10", [bloc("20090", "ATELIER LAMBDA", "2025-10-01", "2025-10-31", [("normal", 140, "12.50"), ("hs25", 10, "13.75")])]),
    slip("1000011", "SUD", "2025-10", [bloc("20091", "ATELIER MU", "2025-10-01", "2025-10-31", [("normal", 140, "12.50"), ("hs25", 10, "13.125")])]),
])
# S11 : ligne fausse : 70 h × 14,00 € payées 900 € (le brut de la fiche est fait de la somme imprimée)
sc("S11", "ligne heures × taux fausse", [slip("1000012", "NORD", "2025-11", [bloc("20100", "CHANTIER NU", "2025-11-03", "2025-11-28", [("normal", 70, "14.00"), ("normal", 70, "14.00")], )], faux_ligne=(0, -9000))])
# S12 : fiches correctes variées (CET pris, trajet, panier, nuit, dimanche, férié, congés pris, absence) : rien à signaler
sc("S12", "fiches correctes variées", [
    slip("1000013", "NORD", "2025-09", [bloc("20110", "CHANTIER XI", "2025-09-01", "2025-09-30", [("normal", 120, "12.35"), ("hs25", 8, "15.4375"), ("hs50", 2, "18.525"), ("nuit", 8, "13.60"), ("dimanche", 7, "19.50"), ("ferie", 7, "12.35"), ("conge", 7, "12.35"), ("panier", 15, "2.70")], trajet=(15, "9.80"), cet_pris="150.00")]),
    slip("1000013", "NORD", "2025-10", [bloc("20111", "CHANTIER OMICRON", "2025-10-01", "2025-10-31", [("normal", 151.67, "12.35"), ("absence", 3.5, "12.35")])]),
])
# S13 : deux missions le même mois, DEUX AGENCES, la 2e a une IFM partielle ; la 1re est juste (une seule des deux doit être signalée)
sc("S13", "2 agences, une IFM partielle", [
    slip("1000014", "NORD", "2025-05", [bloc("20120", "CHANTIER PI", "2025-05-02", "2025-05-16", [("normal", 70, "12.60")])]),
    slip("1000014", "SUD", "2025-05", [bloc("20121", "ATELIER RHO", "2025-05-19", "2025-05-30", [("normal", 70, "13.10")], ifm="partiel")]),
])
# S14 : saisonnier, IFM absente : 🟠 (exception possible, raison affichée)
sc("S14", "saisonnier, IFM absente", [slip("1000015", "SUD", "2025-08", [bloc("20130", "VIGNOBLE SIGMA", "2025-08-01", "2025-08-31", [("normal", 140, "12.40")], ifm="absent", iccp="sans_ifm")], saison=True)])
# S15 : mission sur 2 mois, IFM payée seulement sur la dernière fiche pour toute la mission (pratique « fin de mission ») : tout juste
sc("S15", "IFM payée une seule fois, à la fin", [
    slip("1000016", "NORD", "2025-04", [bloc("20140", "CHANTIER TAU", "2025-04-07", "2025-04-30", [("normal", 120, "12.20")], ifm="none", iccp="none")]),
    slip("1000016", "NORD", "2025-05", [bloc("20140", "CHANTIER TAU", "2025-05-01", "2025-05-16", [("normal", 80, "12.20")], ifm="ok", iccp="ok", extra_base=146400)]),
])

def verite():
    """Attendu par mission, calculé à part (jamais à partir du code de l'appli)."""
    V = {"scenarios": [], "missions": {}}
    os.makedirs("out", exist_ok=True)
    for S in SC:
        pages = []
        for s in S["slips"]:
            calcs, tot = slip_calc(s)
            pages.append(html_slip(s, calcs, tot))
        open(f"out/{S['id']}.html", "w").write('<!doctype html><meta charset="utf-8"><style>@page{size:A4}body{font:11px Arial;margin:0}section.pg{page-break-after:always;padding:8mm}table{width:100%;border-collapse:collapse}td{padding:1px 4px}td.n{text-align:right}tr.ct td{font-weight:bold}div{margin:1px 0}.l2 span{margin-right:30px}</style>' + "".join(pages))
        V["scenarios"].append(dict(id=S["id"], titre=S["titre"], pdf=f"{S['id']}.pdf"))
        # attendu par mission : somme des fiches de la même mission
        per_mission = {}
        for s in S["slips"]:
            calcs, _ = slip_calc(s, faux=False)
            for b, cb in zip(s["blocs"], calcs):
                key = f"{s['agence']}|{s['mat']}|{b['num']}"
                m = per_mission.setdefault(key, dict(num=b["num"], base=0, p_ifm=0, p_iccp=0, ifm_base=0, iccp_base=0, n=0, cdii=bool(s.get("cdii")), saison=bool(s.get("saison")), formation=0, ifm_mode=[], iccp_mode=[], taux=set(), rows=[]))
                m["base"] += cb["base"]; m["p_ifm"] += cb["p_ifm"]; m["p_iccp"] += cb["p_iccp"]; m["n"] += 1
                m["ifm_mode"].append(b["ifm"]); m["iccp_mode"].append(b["iccp"])
                m["formation"] += sum(r["amt"] for r in cb["rows"] if r["k"] == "formation")
                m["taux"] |= {float(r["rate"]) for r in cb["rows"] if r["k"] == "normal"}
                m["rows"] += [(r["k"], float(r["q"]), float(r["rate"]), r["amt"]) for r in cb["rows"]]
        for key, m in per_mission.items():
            due_ifm = c(F(m["base"], 100) / 10)
            # ce que la loi exige (si la mission est terminée normalement), et ce qui manque
            if m["cdii"]: due_ifm = 0; due_iccp = 0
            else:
                due_iccp = c((F(m["base"], 100) + F(due_ifm, 100)) / 10)
            m["due_ifm"] = due_ifm; m["due_iccp"] = due_iccp
            m["gap_ifm"] = max(0, due_ifm - m["p_ifm"]); m["gap_iccp"] = max(0, due_iccp - m["p_iccp"])
            V["missions"][key] = {k: (sorted(v) if isinstance(v, set) else v) for k, v in m.items()}
    return V

# niveau attendu (🟢 vert · 🟠 orange · 🔴 rouge) et montant sûr attendu, par mission : déduits des règles, écrits à la main pour chaque cas
ATTENDU = {
    "NORD|1000001|20001": ("vert", 0), "NORD|1000001|20002": ("vert", 0),
    "NORD|1000002|20010": ("vert", 0), "SUD|1000003|20020": ("vert", 0),
    "NORD|1000004|20030": ("orange", 0), "SUD|1000005|20040": ("rouge", "ifm+iccp"),
    "NORD|1000006|20050": ("rouge", "iccp"), "SUD|1000007|20060": ("rouge", "iccp"),
    "NORD|1000008|20070": ("vert", 0), "SUD|1000009|20080": ("orange", 0),
    "NORD|1000010|20090": ("orange", 0), "SUD|1000011|20091": ("rouge", "hs"),
    "NORD|1000012|20100": ("rouge", "ligne"),
    "NORD|1000013|20110": ("vert", 0), "NORD|1000013|20111": ("vert", 0),
    "NORD|1000014|20120": ("vert", 0), "SUD|1000014|20121": ("rouge", "ifm+iccp"),
    "SUD|1000015|20130": ("orange", 0), "NORD|1000016|20140": ("vert", 0),
}
if __name__ == "__main__":
    V = verite()
    V["attendu"] = {k: list(v) for k, v in ATTENDU.items()}
    json.dump(V, open("verite_missions.json", "w"), indent=1, ensure_ascii=False)
    print(len(SC), "scénarios,", len(V["missions"]), "missions")
