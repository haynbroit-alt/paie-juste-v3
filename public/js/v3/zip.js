// @ts-check
/** Lecteur ZIP minimal dans le navigateur (aucune bibliothèque) : fichiers « stockés » ou « deflate » (DecompressionStream). */
/** @param {ArrayBuffer} buf @returns {Promise<Array<{nom:string, donnees:Uint8Array}>>} */
export async function lireZip(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("zip_invalide");
  const nb = v.getUint16(eocd + 10, true); let p = v.getUint32(eocd + 16, true);
  const out = [], dec = new TextDecoder();
  for (let k = 0; k < nb; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error("zip_invalide");
    const methode = v.getUint16(p + 10, true), taille = v.getUint32(p + 20, true), tailleReelle = v.getUint32(p + 24, true);
    const ln = v.getUint16(p + 28, true), le = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), loc = v.getUint32(p + 42, true);
    const nom = dec.decode(u8.subarray(p + 46, p + 46 + ln));
    p += 46 + ln + le + lc;
    if (nom.endsWith("/") || tailleReelle > 30_000_000) continue;
    const debut = loc + 30 + v.getUint16(loc + 26, true) + v.getUint16(loc + 28, true);
    const brut = u8.subarray(debut, debut + taille);
    let donnees;
    if (methode === 0) donnees = brut.slice();
    else if (methode === 8) donnees = new Uint8Array(await new Response(new Blob([brut]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    else continue;
    out.push({ nom, donnees });
  }
  return out;
}
