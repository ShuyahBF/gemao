// Lecture et vérification d'un fichier CSV d'ÉQUIPEMENTS (logique pure, testée : tests/importEquipements.test.mjs). Mêmes règles de CSV que la clientèle.
import { decouperCsv, nombre, norm } from "./importClientele.js";

const DOMAINES = { medical: "Médical (cliniques, hôpitaux)", laboratoire: "Laboratoire", energie: "Énergie et électricité", froid: "Froid et climatisation", industrie: "Industrie et production", batiment: "Bâtiment et ascenseurs", informatique: "Informatique et réseaux", autre: "Autre domaine" };
const CRITICITES = { basse: "Basse", normale: "Normale", haute: "Haute" };
const ETATS = { en_service: "En service", en_panne: "En panne", hors_service: "Hors service" };
export const ENTETES_MODELE = ["code", "nom", "client", "domaine", "categorie", "fabricant", "modele", "numero_serie", "localisation", "criticite", "etat", "date_mise_en_service", "duree_vie_ans", "garantie_fin", "notes"];

const ALIAS = {
  code: "code", codeequipement: "code", inventaire: "code", ninventaire: "code", nom: "nom", designation: "nom", equipement: "nom", client: "client", nomduclient: "client",
  domaine: "domaine", categorie: "categorie", fabricant: "fabricant", marque: "fabricant", modele: "modele", numeroserie: "numero_serie", nserie: "numero_serie", serie: "numero_serie",
  localisation: "localisation", emplacement: "localisation", lieu: "localisation", criticite: "criticite", etat: "etat",
  datemiseenservice: "date_mise_en_service", datedemiseenservice: "date_mise_en_service", dureedevie: "duree_vie_ans", dureedeviean: "duree_vie_ans", dureedevieans: "duree_vie_ans", datedefingarantie: "garantie_fin", miseenservice: "date_mise_en_service", dureevie: "duree_vie_ans", dureeviean: "duree_vie_ans", dureevieans: "duree_vie_ans",
  garantiefin: "garantie_fin", findegarantie: "garantie_fin", garantie: "garantie_fin", notes: "notes", note: "notes", remarque: "notes",
};
// Valeur d'une liste finie : la clé, le libellé, ou le premier mot du libellé (« Médical » pour « Médical (cliniques, hôpitaux) »)
const table = (liste) => Object.fromEntries(Object.entries(liste).flatMap(([k, l]) => [[norm(k), k], [norm(l), k], [norm(l.split(/[ (]/)[0]), k]]));
const T = { domaine: table(DOMAINES), criticite: table(CRITICITES), etat: table(ETATS) };

// Date AAAA-MM-JJ, ou JJ/MM/AAAA (Excel français) convertie ; null si illisible
export function lireDate(v) {
  const t = String(v).trim(); let m;
  if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t))) return t;
  if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t))) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

export function analyserEquipements(texte) {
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
    for (const c of ["domaine", "criticite", "etat"]) {
      if (!erreur && d[c]) { const k = T[c][norm(d[c])]; if (!k) erreur = `${c === "domaine" ? "Domaine" : c === "criticite" ? "Criticité" : "État"} inconnu : « ${d[c]} ».`; else d[c] = k; }
    }
    for (const c of ["date_mise_en_service", "garantie_fin"]) {
      if (!erreur && d[c]) { const v = lireDate(d[c]); if (!v) erreur = `Date invalide (${c === "garantie_fin" ? "garantie" : "mise en service"}) : utilisez JJ/MM/AAAA.`; else d[c] = v; }
    }
    if (!erreur && d.duree_vie_ans) { const v = nombre(d.duree_vie_ans); if (v === null || !Number.isInteger(v) || v < 1 || v > 100) erreur = "Durée de vie invalide (années, 1 à 100)."; else d.duree_vie_ans = v; }
    return { n: i + 1, donnees: d, erreur };
  });
  return { lignes, ignorees, valides: lignes.filter((l) => !l.erreur).length };
}

export const MODELE_CSV = `${ENTETES_MODELE.join(";")}\nAUT-001;Autoclave 80 L;Clinique Wend Panga;Médical;Autoclave;Tuttnauer;3870;SN123456;Bloc stérilisation;Haute;En service;15/03/2023;10;15/03/2026;Contrat de maintenance annuel\n`;
