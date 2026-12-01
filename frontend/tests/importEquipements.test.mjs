// Test de la lecture du CSV d'équipements (node tests/importEquipements.test.mjs)
import assert from "node:assert/strict";
import { analyserEquipements, MODELE_CSV, lireDate } from "../src/lib/importEquipements.js";

const r = analyserEquipements("Code;Désignation;Client;Domaine;Criticité;État;Date de mise en service;Durée de vie;Colonne X\nA-1;Autoclave;Clinique A;Médical;haute;En panne;15/03/2023;10;?\nA-2;;;;;;;;\n;Sans code;;;;;;;\nA-3;Pompe;;Spatial;;;;;\nA-4;Four;;;extrême;;;;\nA-5;Groupe;;;;;31/02/abc;;\nA-6;Cuve;;;;;;0;\n");
assert.deepEqual(r.ignorees, ["Colonne X"]);
const a = r.lignes[0].donnees;
assert.deepEqual([a.code, a.nom, a.client, a.domaine, a.criticite, a.etat, a.date_mise_en_service, a.duree_vie_ans], ["A-1", "Autoclave", "Clinique A", "medical", "haute", "en_panne", "2023-03-15", 10]);
assert.match(r.lignes[1].erreur, /Nom manquant/); assert.match(r.lignes[2].erreur, /Code manquant/);
assert.match(r.lignes[3].erreur, /Domaine inconnu/); assert.match(r.lignes[4].erreur, /Criticité inconnue|Criticité inconnu/);
assert.match(r.lignes[5].erreur, /Date invalide/); assert.match(r.lignes[6].erreur, /Durée de vie/);
assert.equal(r.valides, 1);
assert.equal(lireDate("2026-01-05"), "2026-01-05"); assert.equal(lireDate("5.1.2026"), "2026-01-05"); assert.equal(lireDate("n'importe"), null);
assert.match(analyserEquipements("nom\nX\n").erreurGlobale, /code/);
assert.equal(analyserEquipements(MODELE_CSV).valides, 1);          // le modèle fourni est valide
console.log("importEquipements.test.mjs : OK");
