// Lecture et vérification d'un fichier CSV de clientèle (export Excel « CSV », séparateur ; , ou tabulation). Logique PURE, testée (tests/importClientele.test.mjs).

const TYPES = { entreprise: "Entreprise", sante: "Établissement de santé", laboratoire: "Laboratoire", administration: "Administration", particulier: "Particulier", autre: "Autre" };
export const ENTETES_MODELE = ["nom", "type", "adresse", "ville", "latitude", "longitude", "contact", "fonction", "telephone", "whatsapp", "email", "notes"];

// Sans accents, sans majuscules, sans espaces ni ponctuation : « Téléphone » = « telephone », « E-mail » = « email ».
export const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

// Titres de colonnes acceptés → champ de la fiche
const ALIAS = {
  nom: "nom", client: "nom", nomduclient: "nom", raisonsociale: "nom", type: "type", typedeclient: "type", adresse: "adresse", ville: "ville",
  latitude: "latitude", lat: "latitude", longitude: "longitude", lon: "longitude", lng: "longitude",
  contact: "contact_nom", contactnom: "contact_nom", personneacontacter: "contact_nom", fonction: "contact_fonction", contactfonction: "contact_fonction",
  telephone: "telephone", tel: "telephone", whatsapp: "whatsapp", wa: "whatsapp", email: "email", mail: "email", courriel: "email",
  notes: "notes", note: "notes", remarque: "notes", remarques: "notes",
};
// Valeurs de type acceptées : la clé (« sante ») ou le libellé (« Établissement de santé »)
const TYPE_PAR_NORME = Object.fromEntries(Object.entries(TYPES).flatMap(([k, l]) => [[norm(k), k], [norm(l), k]]));

// Découpe un texte CSV en lignes de cellules (guillemets doublés et retours à la ligne dans une cellule gérés).
export function decouperCsv(texte, sep) {
  const lignes = []; let ligne = [], cell = "", entre = false;
  const t = texte.replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (entre) {
      if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else entre = false; } else cell += c;
    } else if (c === '"') entre = true;
    else if (c === sep) { ligne.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; ligne.push(cell); lignes.push(ligne); ligne = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || ligne.length) { ligne.push(cell); lignes.push(ligne); }
  return lignes.filter((l) => l.some((x) => x.trim() !== ""));
}

export const nombre = (v) => { const x = String(v ?? "").trim().replace(",", "."); return x === "" ? null : Number(x); };

// Analyse complète : { lignes: [{ n, donnees, erreur }], ignorees: [titres de colonnes non reconnus], valides }
export function analyserClientele(texte) {
  const premiere = (texte.split(/\r?\n/)[0] || "");
  const sep = [";", "\t", ","].map((s) => [s, premiere.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const [entete = [], ...corps] = decouperCsv(texte, sep);
  const champs = entete.map((t) => ALIAS[norm(t)] || null);
  const ignorees = entete.filter((t, i) => !champs[i] && String(t).trim() !== "");
  if (!champs.includes("nom")) return { lignes: [], ignorees, valides: 0, erreurGlobale: "Colonne « nom » introuvable : la première ligne du fichier doit contenir les titres des colonnes." };
  const lignes = corps.map((cells, i) => {
    const d = {};
    champs.forEach((c, k) => { if (c && String(cells[k] ?? "").trim() !== "") d[c] = String(cells[k]).trim(); });
    let erreur = "";
    if (!d.nom || d.nom.length < 2) erreur = "Nom manquant ou trop court.";
    if (!erreur && d.type) { const t = TYPE_PAR_NORME[norm(d.type)]; if (!t) erreur = `Type inconnu : « ${d.type} ».`; else d.type = t; }
    for (const [c, max] of [["latitude", 90], ["longitude", 180]]) {
      if (!erreur && d[c] !== undefined) { const v = nombre(d[c]); if (v === null || Number.isNaN(v) || Math.abs(v) > max) erreur = `${c === "latitude" ? "Latitude" : "Longitude"} invalide.`; else d[c] = v; }
    }
    return { n: i + 1, donnees: d, erreur };
  });
  return { lignes, ignorees, valides: lignes.filter((l) => !l.erreur).length };
}

// Fichier modèle à télécharger : titres + une ligne d'exemple locale (règle 13 : exemples du pays).
export const MODELE_CSV = `${ENTETES_MODELE.join(";")}\nClinique Wend Panga;Établissement de santé;Avenue Kwame N'Krumah;Ouagadougou;12.3714;-1.5197;BADINI Awa;Responsable technique;70 11 22 33;70 11 22 33;awa.badini@gmail.com;Accès par la porte nord\n`;
