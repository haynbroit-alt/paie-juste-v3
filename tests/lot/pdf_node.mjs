// Lecture d'un PDF dans Node avec le MÊME pdf.js embarqué et la MÊME reconstruction des lignes que le navigateur.
import fs from "fs";
import { lignesDepuisItems } from "../../public/js/v3/pdfpage.js";
export async function pagesTexte(chemin) {
  const pdfjs = await import("../../public/vendor/pdfjs/pdf.min.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(chemin)), isEvalSupported: false, useWorkerFetch: false }).promise;
  const out = [];
  for (let i = 1; i <= doc.numPages; i++) { const pg = await doc.getPage(i); const tc = await pg.getTextContent(); out.push(lignesDepuisItems(tc.items).join("\n")); }
  return out;
}
