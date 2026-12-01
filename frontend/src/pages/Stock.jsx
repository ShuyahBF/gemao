import { useState } from "react";
import { api } from "../lib/api.js";
import { useListe } from "../lib/useListe.js";
import { useToast } from "../components/Toasts.jsx";
import Entete from "../components/Entete.jsx";
import { BoutonIcone, Bouton } from "../components/Pico.jsx";
import Tableau from "../components/Tableau.jsx";
import { Fenetre, PiedEnregistrer, Section, Champ } from "../components/Formulaire.jsx";
import ImportCsv from "../components/ImportCsv.jsx";
import { analyserPieces, MODELE_CSV } from "../lib/importPieces.js";
import { useMoi } from "../App.jsx";

const VIERGE = { code: "", nom: "", unite: "pièce", stock: 0, seuil: 0, prix_unitaire: 0, actif: true };

// Pièces de rechange : liste + fenêtre unique de création / modification (règle 16 : sections colorées, champs mis en valeur).
export default function Stock() {
  const { lignes, charger, erreur } = useListe("/pieces");
  const toast = useToast();
  const moi = useMoi(); const { devise } = moi;
  const peutEcrire = moi.role !== "demandeur";
  const [edition, setEdition] = useState(null);       // { initial, f } ; initial.id absent = création
  const [importer, setImporter] = useState(false);    // fenêtre d'import en lot
  const ouvrir = (p) => { const base = { ...VIERGE, ...(p || {}) }; setEdition({ id: p?.id, initial: base, f: base }); };
  const maj = (k) => (e) => setEdition({ ...edition, f: { ...edition.f, [k]: e.target.value } });
  const modifie = edition && JSON.stringify(edition.f) !== JSON.stringify(edition.initial);

  // Création (POST) ou modification (PATCH) ; un nouveau stock sur une pièce existante = correction d'inventaire tracée par le serveur.
  const enregistrer = async (e) => {
    e.preventDefault();
    const { code, nom, unite, stock, seuil, prix_unitaire, actif } = edition.f;
    const corps = { code, nom, unite, stock: +stock, seuil: +seuil, prix_unitaire: +prix_unitaire, actif: actif !== false };
    toast(edition.id ? "Enregistrement de la pièce en cours…" : "Création de la pièce en cours…");
    try { await api(edition.id ? `/pieces/${edition.id}` : "/pieces", { methode: edition.id ? "PATCH" : "POST", corps });
      toast(edition.id ? "Pièce modifiée." : "Pièce créée.", "ok"); setEdition(null); charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  // Suppression : super-administrateur seulement ; refusée par le serveur si la pièce a des données (on l'inactive alors).
  const supprimer = async () => {
    if (!window.confirm(`Supprimer définitivement « ${edition.f.nom} » ?`)) return;
    try { await api(`/pieces/${edition.id}`, { methode: "DELETE" }); toast("Pièce supprimée.", "ok"); setEdition(null); charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  const mouvement = async (p, sens) => {
    const q = Number(window.prompt(`${sens === "entree" ? "Entrée" : "Sortie"} de stock pour « ${p.nom} » — quantité :`));
    if (!q || q <= 0) return;
    try { await api(`/pieces/${p.id}/mouvement`, { methode: "POST", corps: { quantite: q, sens } }); toast("Mouvement enregistré.", "ok"); charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  return (
    <>
      <Entete titre="Pièces Et Stock" charger={charger} unite="pièce(s)">
        {peutEcrire && <Bouton nom="televerser" onClick={() => setImporter(true)}>Importer</Bouton>}
        {peutEcrire && <Bouton nom="ajouter" variante="accent" onClick={() => ouvrir(null)}>Nouvelle pièce</Bouton>}
      </Entete>
      {importer && <ImportCsv titre="Importer des pièces" url="/pieces/import" analyser={analyserPieces} modele={MODELE_CSV} fichierModele="modele-pieces.csv" unite="pièce(s)"
        aide={<>Première ligne = titres : <b>code</b> et <b>nom</b> (obligatoires), unite, stock, seuil, prix_unitaire.</>}
        colonnes={[["Code", (d) => d.code], ["Nom", (d) => d.nom], ["Stock", (d) => d.stock], ["Prix", (d) => d.prix_unitaire]]}
        existants="pièces" onFermer={() => setImporter(false)} onFait={charger} />}
      {erreur && <p className="erreur">{erreur}</p>}
      <Tableau lignes={lignes} vide="Aucune pièce." colonnes={[
        { titre: "Code", valeur: (p) => p.code, rendu: (p) => <b className="ref">{p.code}</b> }, { titre: "Pièce", valeur: (p) => p.nom },
        { titre: "Stock", valeur: (p) => p.stock, nombre: true, rendu: (p) => <b className={p.stock <= p.seuil ? "alerte-texte" : ""}>{p.stock}</b> },
        { titre: "Seuil", valeur: (p) => p.seuil, nombre: true },
        { titre: `Prix (${devise})`, valeur: (p) => p.prix_unitaire, nombre: true, rendu: (p) => p.prix_unitaire.toLocaleString("fr-FR") },
        { titre: "Statut", valeur: (p) => (p.actif === false ? "Inactive" : "Active"), rendu: (p) => <span className={`badge ${p.actif === false ? "inactif" : "actif-ok"}`}>{p.actif === false ? "Inactive" : "Active"}</span> },
        { titre: "Actions", action: true, valeur: () => null, rendu: (p) => peutEcrire && <span className="actions">
          <BoutonIcone nom="ajouter" titre="Entrée de stock" variante="accent" onClick={() => mouvement(p, "entree")} /><BoutonIcone nom="bas" titre="Sortie de stock" onClick={() => mouvement(p, "sortie")} />
          <BoutonIcone nom="modifier" titre="Modifier la pièce" onClick={() => ouvrir(p)} /></span> }]} />
      {edition && <Fenetre titre={edition.id ? `Modifier ${edition.initial.code}` : "Nouvelle pièce de rechange"} sousTitre={edition.id ? edition.initial.nom : "Ajoutez une référence au stock du client"}
        icone="piece" couleur="#c95f06" large onFermer={() => setEdition(null)} onSubmit={enregistrer}
        pied={<PiedEnregistrer modifie={modifie} onAnnuler={() => setEdition(null)} desactive={!modifie} libelle={edition.id ? "Enregistrer" : "Créer la pièce"}
          extra={moi.role === "super_admin" && edition.id && <Bouton nom="supprimer" onClick={supprimer}>Supprimer</Bouton>} />}>
        <Section titre="Identification" icone="ref" couleur="#2563eb">
          <Champ libelle="Code" icone="ref" requis><input value={edition.f.code} onChange={maj("code")} required maxLength={40} placeholder="FIL-01" /></Champ>
          <Champ libelle="Unité" icone="modele"><input value={edition.f.unite} onChange={maj("unite")} required maxLength={30} placeholder="pièce, litre, kit…" /></Champ>
          <Champ libelle="Désignation" icone="piece" requis large><input value={edition.f.nom} onChange={maj("nom")} required maxLength={120} placeholder="Filtre à huile" /></Champ>
        </Section>
        <Section titre="Stock et prix" icone="stock" couleur="#12805c">
          <Champ libelle={edition.id ? "Stock (correction d'inventaire)" : "Stock initial"} icone="stock" aide={edition.id ? "Un nouveau chiffre est tracé comme mouvement « Correction de stock »." : undefined}>
            <input type="number" min="0" step="any" value={edition.f.stock} onChange={maj("stock")} /></Champ>
          <Champ libelle="Seuil d'alerte" icone="attention" aide="Alerte quand le stock est inférieur ou égal."><input type="number" min="0" step="any" value={edition.f.seuil} onChange={maj("seuil")} /></Champ>
          <Champ libelle={`Prix unitaire (${devise})`} icone="ref" large><input type="number" min="0" step="any" value={edition.f.prix_unitaire} onChange={maj("prix_unitaire")} /></Champ>
        </Section>
        <Section titre="Statut" icone="etat" couleur="var(--accent)" colonnes={1}>
          <label className="case"><input type="checkbox" checked={edition.f.actif !== false} onChange={(e) => setEdition({ ...edition, f: { ...edition.f, actif: e.target.checked } })} /> <span><b>Pièce active</b> — décochez pour la ranger (plus proposée, hors alertes de seuil)</span></label>
        </Section>
      </Fenetre>}
    </>
  );
}
