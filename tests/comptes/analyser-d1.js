async () => {
  const a = "<ID_COMPTE_CLOUDFLARE>";
  const db = "<ID_BASE_D1>";
  const q = async (sql) => {
    const r = await cloudflare.request({ method: "POST", path: `/accounts/${a}/d1/database/${db}/query`, body: { sql } });
    return r.result[0].results;
  };
  const comptes = await q("SELECT COUNT(*) AS n FROM comptes");
  const elements = await q("SELECT COUNT(*) AS n, SUM(LENGTH(donnees)) AS octets_b64, SUM(LENGTH(iv)) AS octets_iv FROM elements");
  const sessions = await q("SELECT COUNT(*) AS n FROM sessions");
  const tentatives = await q("SELECT COUNT(*) AS n FROM tentatives");
  const schemaC = await q("PRAGMA table_info(comptes)");
  const schemaE = await q("PRAGMA table_info(elements)");
  const rows = await q("SELECT iv, donnees FROM elements");
  const interdits = ["AGENCE FICTIVE","VILLEFICTIVE","RUE DES TESTS","ATELIER ZETA","ENTREPOT THETA","CHANTIER KAPPA","ATELIER MU","ATELIER RHO","VIGNOBLE SIGMA","111222333","444555666","1000001","1000002","1000003","1000004","1000005","PJ1-","net_paye","brut","vert","orange","rouge","lesportes","hotmail","@gmail","siret","matricule"];
  const courts = ["SUD","NORD","2421","2988","12.40","13.10","IFM","ICCP"];
  const counts = new Array(256).fill(0);
  let octets = 0, tailles = [];
  const hitsBrut = {}, hitsDecode = {}, hitsCourtsBrut = {}, hitsCourtsDecode = {};
  const scan = (bag, text, liste) => {
    for (const w of liste) if (text.includes(w)) bag[w] = (bag[w] || 0) + 1;
  };
  for (const r of rows) {
    const b64 = String(r.donnees || "");
    const iv = String(r.iv || "");
    scan(hitsBrut, b64 + " " + iv, interdits);
    scan(hitsCourtsBrut, b64 + " " + iv, courts);
    let bin;
    try { bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); } catch { bin = new Uint8Array(); }
    tailles.push(bin.length);
    for (const x of bin) { counts[x]++; octets++; }
    let decodedText = "";
    try { decodedText = new TextDecoder("latin1").decode(bin); } catch { decodedText = ""; }
    scan(hitsDecode, decodedText, interdits);
    scan(hitsCourtsDecode, decodedText, courts);
  }
  let H = 0;
  if (octets) for (const c of counts) if (c) { const p = c / octets; H -= p * Math.log2(p); }
  const multiples2048plus16 = tailles.filter((n) => n % 2048 === 16).length;
  return {
    comptes: comptes[0].n,
    elements: elements[0].n,
    sessions: sessions[0].n,
    tentatives: tentatives[0].n,
    octets_b64: elements[0].octets_b64,
    colonnes_comptes: schemaC.map((c) => c.name),
    colonnes_elements: schemaE.map((c) => c.name),
    elements_analyses: rows.length,
    tailles_decodees: tailles,
    multiples_2ko_plus_16: multiples2048plus16,
    octets_chiffres: octets,
    entropie_bits_par_octet: octets ? Math.round(H * 10000) / 10000 : 0,
    mots_interdits_brut: Object.keys(hitsBrut),
    mots_interdits_decode: Object.keys(hitsDecode),
    coincidences_courtes_brut: hitsCourtsBrut,
    coincidences_courtes_decode: hitsCourtsDecode
  };
}
