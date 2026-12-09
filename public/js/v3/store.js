// @ts-check
/**
 * Données de l'appli, UNIQUEMENT sur cet appareil (localStorage). Rien n'est envoyé à un serveur.
 * Pointages : journal en ajout seul, chaque saisie scellée par l'empreinte SHA-256 de la précédente (repris de la v1).
 */
import { sealRecord, verifyChain } from "./chain.js";
const CLE = "paie-juste-v3";
const vide = () => ({ version: 3, contrat: null, fiches: [], journal: [], enCours: null, attente: [], lot: null, reponses: {} });
export function charger() { try { return { ...vide(), ...JSON.parse(localStorage.getItem(CLE) || "{}") }; } catch { return vide(); } }
export function enregistrer(d) { localStorage.setItem(CLE, JSON.stringify(d)); }
export function toutEffacer() { localStorage.removeItem(CLE); }
/** Ajoute une saisie scellée au journal (journee | suppression). */
export async function sceller(d, rec) {
  const prev = d.journal.length ? d.journal[d.journal.length - 1].hash : undefined;
  const r = await sealRecord({ seq: d.journal.length + 1, le: new Date().toISOString(), ...rec }, prev);
  d.journal.push(r); enregistrer(d); return r;
}
export const verifier = (d) => (d.journal.length ? verifyChain(d.journal) : Promise.resolve({ ok: true, errors: [], head: null }));
/** Export complet (fichier JSON gardé par la personne). */
export const exporter = (d) => JSON.stringify({ app: "Paie Juste", version: 3, exporte_le: new Date().toISOString(), ...d }, null, 1);
/** Import : vérifie la forme et le scellement avant de remplacer. @param {string} txt */
export async function importer(txt) {
  const o = JSON.parse(txt);
  if (o.app !== "Paie Juste" || !Array.isArray(o.journal) || !Array.isArray(o.fiches)) throw new Error("format");
  const v = o.journal.length ? await verifyChain(o.journal) : { ok: true, errors: [] };
  const d = { ...vide(), contrat: o.contrat || null, fiches: o.fiches, journal: o.journal, attente: o.attente || [], reponses: o.reponses || {} };
  return { d, verification: v };
}
