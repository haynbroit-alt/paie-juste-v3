// @ts-check
/**
 * Reconstruit les lignes d'une page PDF d'après la POSITION des textes (reprise de la v1, importer.js 0.7.1) :
 * les logiciels de paie écrivent souvent chaque case à part ; lus dans l'ordre du fichier, libellés et montants se séparent.
 * @param {Array<{str: string, transform?: number[], width?: number, height?: number}>} items
 */
export function lignesDepuisItems(items) { return lignesEtCellules(items).lignes; }

/**
 * Comme lignesDepuisItems, mais garde aussi, pour chaque ligne, ses cases avec leur position horizontale
 * (x = bord gauche, x2 = bord droit). Sert à lire un tableau colonne par colonne (cotisations : « Part salarié » seule).
 * @param {Array<{str: string, transform?: number[], width?: number, height?: number}>} items
 * @returns {{lignes: string[], cellules: Array<Array<{s:string, x:number, x2:number}>>}}
 */
export function lignesEtCellules(items) {
  const cells = items.filter((it) => it.str && it.str.trim() && it.transform).map((it) => {
    const t = /** @type {number[]} */ (it.transform); const h = Math.abs(it.height || t[3] || 10) || 10;
    return { str: it.str, x: t[4], y: t[5], w: it.width || it.str.length * h * 0.5, h };
  });
  cells.sort((a, b) => b.y - a.y || a.x - b.x);
  /** @type {Array<{y: number, h: number, cells: typeof cells}>} */
  const rows = [];
  for (const c of cells) {
    const row = rows.find((r) => Math.abs(r.y - c.y) <= Math.max(2, Math.min(r.h, c.h) * 0.45));
    if (row) row.cells.push(c); else rows.push({ y: c.y, h: c.h, cells: [c] });
  }
  rows.sort((a, b) => b.y - a.y);
  const cellules = [];
  const lignes = rows.map((r) => {
    r.cells.sort((a, b) => a.x - b.x);
    let line = "", end = null;
    for (const c of r.cells) {
      if (end != null) {
        const gap = c.x - end, nombreFini = /\d,\d{2,4}$/.test(line) && /^\d/.test(c.str);
        if ((gap > c.h * 0.15 || nombreFini) && !/\s$/.test(line) && !/^\s/.test(c.str)) line += gap > c.h * 1.5 ? "   " : " ";
      }
      line += c.str; end = c.x + c.w;
    }
    cellules.push(r.cells.map((c) => ({ s: c.str, x: Math.round(c.x * 10) / 10, x2: Math.round((c.x + c.w) * 10) / 10 })));
    return line.replace(/[ \t]+$/, "");
  });
  return { lignes, cellules };
}
