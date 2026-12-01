// Test de la lecture du CSV de clientèle (node tests/importClientele.test.mjs)
import assert from "node:assert/strict";
import { analyserClientele, decouperCsv, MODELE_CSV } from "../src/lib/importClientele.js";

// Séparateur ; (Excel français), accents et titres variés, virgule décimale, guillemets, BOM
const r = analyserClientele('﻿Client;Type;Ville;Latitude;Téléphone;Colonne X\n"Hôpital ""Nord""";Établissement de santé;Ouaga;12,37;70 11 22 33;?\nA;sante;;;\nLabo Sud;nimporte;;;\nPoint;;;95;\n');
assert.deepEqual(r.ignorees, ["Colonne X"]);
assert.equal(r.lignes[0].donnees.nom, 'Hôpital "Nord"');
assert.equal(r.lignes[0].donnees.type, "sante");
assert.equal(r.lignes[0].donnees.latitude, 12.37);
assert.equal(r.lignes[0].donnees.telephone, "70 11 22 33");
assert.match(r.lignes[1].erreur, /trop court/);
assert.match(r.lignes[2].erreur, /Type inconnu/);
assert.match(r.lignes[3].erreur, /Latitude invalide/);
assert.equal(r.valides, 1);
// Séparateur virgule et retours à la ligne dans une cellule
const v = analyserClientele('nom,notes\nClinique A,"ligne 1\nligne 2"\n');
assert.equal(v.lignes[0].donnees.notes, "ligne 1\nligne 2");
// Sans colonne nom : message clair
assert.match(analyserClientele("ville\nOuaga\n").erreurGlobale, /nom/);
// Le modèle fourni est lui-même valide
const m = analyserClientele(MODELE_CSV);
assert.equal(m.valides, 1);
assert.equal(decouperCsv("a;b\n\n", ";").length, 1);
console.log("importClientele.test.mjs : OK");
