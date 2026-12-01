// Test de la lecture du CSV de pièces (node tests/importPieces.test.mjs)
import assert from "node:assert/strict";
import { analyserPieces, MODELE_CSV } from "../src/lib/importPieces.js";

const r = analyserPieces("Référence;Désignation;Unité;Quantité;Seuil d'alerte;Prix unitaire;Autre\nF-1;Filtre;pièce;12,5;4;8 500;x\nF-2;Joint;;-3;;\n;Sans code;;;;\nF-4;Courroie;;abc;;\nF-5;Huile;litre;;;\n");
assert.deepEqual(r.ignorees, ["Autre"]);
assert.equal(r.lignes[0].donnees.stock, 12.5);
assert.match(r.lignes[0].erreur, /Prix unitaire invalide/);          // « 8 500 » avec espace : refusé, pas deviné
assert.match(r.lignes[1].erreur, /Stock invalide/); assert.match(r.lignes[2].erreur, /Code manquant/); assert.match(r.lignes[3].erreur, /Stock invalide/);
assert.equal(r.lignes[4].erreur, ""); assert.equal(r.valides, 1);
assert.match(analyserPieces("nom\nX\n").erreurGlobale, /code/);
assert.equal(analyserPieces(MODELE_CSV).valides, 1);
console.log("importPieces.test.mjs : OK");
