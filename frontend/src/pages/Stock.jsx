import { useState } from "react";
import { api } from "../lib/api.js";
import { useListe } from "../lib/useListe.js";
import { useToast } from "../components/Toasts.jsx";
import Entete from "../components/Entete.jsx";
import { BoutonIcone, Bouton, Pico } from "../components/Pico.jsx";
import Tableau from "../components/Tableau.jsx";
import Modal from "../components/Modal.jsx";
import { useMoi } from "../App.jsx";

export default function Stock() {
  const { lignes, charger, erreur } = useListe("/pieces");
  const toast = useToast();
  const moi = useMoi();
  const { devise } = moi;
  const vierge = { code: "", nom: "", stock: 0, seuil: 0, prix_unitaire: 0 };
  const [f, setF] = useState(vierge);
  const [edition, setEdition] = useState(null);   // pièce en cours de modification
  const ajouter = async (e) => {
    e.preventDefault();
    try { await api("/pieces", { methode: "POST", corps: { ...f, stock: +f.stock, seuil: +f.seuil, prix_unitaire: +f.prix_unitaire } }); toast("Pièce ajoutée.", "ok"); setF(vierge); charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  const mouvement = async (p, sens) => {
    const q = Number(window.prompt(`${sens === "entree" ? "Entrée" : "Sortie"} de stock pour « ${p.nom} » — quantité :`));
    if (!q || q <= 0) return;
    try { await api(`/pieces/${p.id}/mouvement`, { methode: "POST", corps: { quantite: q, sens } }); toast("Mouvement enregistré.", "ok"); charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  // Enregistre la modification ; un nouveau stock = correction d'inventaire (le serveur trace le mouvement).
  const enregistrer = async (e) => {
    e.preventDefault();
    const { id, code, nom, unite, stock, seuil, prix_unitaire, actif } = edition;
    try { await api(`/pieces/${id}`, { methode: "PATCH", corps: { code, nom, unite, stock: +stock, seuil: +seuil, prix_unitaire: +prix_unitaire, actif: actif !== false } });
      toast("Pièce modifiée.", "ok"); setEdition(null); charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  // Suppression : super-administrateur seulement ; refusée par le serveur si la pièce a des données (on l'inactive alors).
  const supprimer = async (pc) => {
    if (!window.confirm(`Supprimer définitivement « ${pc.nom} » ?`)) return;
    try { await api(`/pieces/${pc.id}`, { methode: "DELETE" }); toast("Pièce supprimée.", "ok"); setEdition(null); charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  const ch = (k, lib, type = "text") => <label>{lib}<input type={type} min="0" step="any" required value={edition[k] ?? ""} onChange={(e) => setEdition({ ...edition, [k]: e.target.value })} /></label>;
  const num = (k, ph) => <input type="number" min="0" step="any" placeholder={ph} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />;
  return (
    <>
      <Entete titre="Pièces Et Stock" charger={charger} unite="pièce(s)" />
      {erreur && <p className="erreur">{erreur}</p>}
      <form className="ligne-form" onSubmit={ajouter}>
        <input placeholder="Code" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} required />
        <input placeholder="Nom" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} required />
        {num("stock", "Stock")}{num("seuil", "Seuil d'alerte")}{num("prix_unitaire", `Prix unitaire (${devise})`)}
        <BoutonIcone type="submit" nom="ajouter" titre="Ajouter la pièce" variante="primaire" />
      </form>
      <Tableau lignes={lignes} vide="Aucune pièce." colonnes={[
        { titre: "Code", valeur: (p) => p.code }, { titre: "Pièce", valeur: (p) => p.nom },
        { titre: "Stock", valeur: (p) => p.stock, nombre: true, rendu: (p) => <b className={p.stock <= p.seuil ? "alerte-texte" : ""}>{p.stock}</b> },
        { titre: "Seuil", valeur: (p) => p.seuil, nombre: true }, { titre: "Statut", valeur: (p) => (p.actif === false ? "Inactive" : "Active") },
        { titre: `Prix (${devise})`, valeur: (p) => p.prix_unitaire, nombre: true, rendu: (p) => p.prix_unitaire.toLocaleString("fr-FR") },
        { titre: "Mouvement", action: true, valeur: () => null, rendu: (p) => <span className="actions"><BoutonIcone nom="ajouter" titre="Entrée de stock" variante="accent" onClick={() => mouvement(p, "entree")} /><BoutonIcone nom="bas" titre="Sortie de stock" onClick={() => mouvement(p, "sortie")} /><BoutonIcone nom="modifier" titre="Modifier la pièce" onClick={() => setEdition({ ...p })} /></span> }]} />
      {edition && <Modal onFermer={() => setEdition(null)}><form className="carte" onSubmit={enregistrer}>
        <h3>Modifier la pièce</h3>
        {ch("code", "Code")}{ch("nom", "Nom")}{ch("unite", "Unité")}{ch("stock", "Stock (correction d'inventaire)", "number")}{ch("seuil", "Seuil d'alerte", "number")}{ch("prix_unitaire", `Prix unitaire (${devise})`, "number")}
        <label>Statut<select value={edition.actif === false ? "non" : "oui"} onChange={(e) => setEdition({ ...edition, actif: e.target.value === "oui" })}><option value="oui">Actif</option><option value="non">Inactif (rangée, plus proposée)</option></select></label>
        <div className="actions"><Bouton type="submit" nom="enregistrer" variante="primaire">Enregistrer</Bouton>
          {moi.role === "super_admin" && <Bouton nom="supprimer" onClick={() => supprimer(edition)}>Supprimer</Bouton>}</div>
      </form></Modal>}
    </>
  );
}
