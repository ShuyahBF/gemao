// Lecture et vérification d'un fichier CSV de PIÈCES DE RECHANGE (logique pure, testée : tests/importPieces.test.mjs).
import { decouperCsv, nombre, norm } from "./importClientele.js";

export const ENTETES_MODELE = ["code", "nom", "unite", "stock", "seuil", "prix_unitaire"];
const ALIAS = {
  code: "code", reference: "code", ref: "code", codepiece: "code", nom: "nom", designation: "nom", piece: "nom", unite: "unite",
  stock: "stock", quantite: "stock", qte: "stock", seuil: "seuil", seuilalerte: "seuil", seuildalerte: "seuil",
  prixunitaire: "prix_unitaire", prix: "prix_unitaire", pu: "prix_unitaire", cout: "prix_unitaire",
};

export function analyserPieces(texte) {
  const premiere = (texte.split(/\r?\n/)[0] || "");
  const sep = [";", "\t", ","].map((s) => [s, premiere.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const [entete = [], ...corps] = decouperCsv(texte, sep);
  const champs = entete.map((t) => ALIAS[norm(t)] || null);
  const ignorees = entete.filter((t, i) => !champs[i] && String(t).trim() !== "");
  if (!champs.includes("code") || !champs.includes("nom")) return { lignes: [], ignorees, valides: 0, erreurGlobale: "Colonnes « code » et « nom » obligatoires : la première ligne du fichier doit contenir les titres des colonnes." };
  const lignes = corps.map((cells, i) => {
    const d = {};
    champs.forEach((c, k) => { if (c && String(cells[k] ?? "").trim() !== "") d[c] = String(cells[k]).trim(); });
    let erreur = "";
    if (!d.code) erreur = "Code manquant."; else if (!d.nom) erreur = "Nom manquant.";
    for (const [c, lib] of [["stock", "Stock"], ["seuil", "Seuil"], ["prix_unitaire", "Prix unitaire"]]) {
      if (!erreur && d[c] !== undefined) { const v = nombre(d[c]); if (v === null || Number.isNaN(v) || v < 0) erreur = `${lib} invalide (nombre positif).`; else d[c] = v; }
    }
    return { n: i + 1, donnees: d, erreur };
  });
  return { lignes, ignorees, valides: lignes.filter((l) => !l.erreur).length };
}

export const MODELE_CSV = `${ENTETES_MODELE.join(";")}\nFIL-001;Filtre à huile;pièce;12;4;8500\n`;
