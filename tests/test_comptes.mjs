// Compte chiffré : clé de récupération, dérivation, chiffrement. Sans réseau, sans vraie fiche.
import { encoderCle, decoderCle, deriver, chiffrer, dechiffrer } from "../public/js/v3/comptes.js";
let ok = 0, ko = 0; const t = (c, m) => { if (c) ok++; else { ko++; console.log("ÉCHEC", m); } };
for (let i = 0; i < 300; i++) { const o = crypto.getRandomValues(new Uint8Array(32)); const c = encoderCle(o); const d = decoderCle(c); if (!(d && d.every((x, j) => x === o[j]))) { t(false, "aller-retour " + c); break; } if (i === 299) t(true); }
const o = crypto.getRandomValues(new Uint8Array(32)), c = encoderCle(o);
t(/^PJ1-[A-Z2-9]{6}(-[A-Z2-9]{1,6}){8}$/.test(c), "format de la clé " + c);
t(decoderCle(c.toLowerCase().replace(/-/g, " ")) !== null, "minuscules et espaces tolérés");
const faute = c.slice(0, 10) + (c[10] === "A" ? "B" : "A") + c.slice(11);
t(decoderCle(faute) === null, "une lettre mal recopiée est détectée");
const k = await deriver(o), k2 = await deriver(o), k3 = await deriver(crypto.getRandomValues(new Uint8Array(32)));
t(k.id === k2.id && k.auth === k2.auth && k.id !== k.auth && k.id !== k3.id, "dérivation stable et séparée");
const fiche = { type: "fiche", item: { id: "x", employeur: "AGENCE FICTIVE NORD SARL", salarie: "1000001", fiche: { brut: 2988.38, net_paye: 2421.19 } }, verdict: "vert" };
const e = await chiffrer(k, "a".repeat(64), fiche);
t(!/AGENCE|1000001|2988|2421|vert|brut/.test(atob(e.donnees)) && !/AGENCE|1000001|2988/.test(e.donnees), "texte chiffré : aucun nom, matricule ni montant lisible");
t(atob(e.donnees).length % 2048 === 16, "taille arrondie à 2 Ko (+16 octets d'authentification)");
t(JSON.stringify(await dechiffrer(k, e)) === JSON.stringify(fiche), "déchiffrement avec la bonne clé");
let refuse = false; try { await dechiffrer(k3, e); } catch { refuse = true; } t(refuse, "une autre clé ne déchiffre pas");
refuse = false; try { await dechiffrer(k, { ...e, cle: "b".repeat(64) }); } catch { refuse = true; } t(refuse, "un élément déplacé sous un autre nom est refusé");
console.log(ko ? `ÉCHEC : ${ok} ok, ${ko} échec` : `PROUVÉ : ${ok} contrôles, 0 échec`); if (ko) process.exit(1);
