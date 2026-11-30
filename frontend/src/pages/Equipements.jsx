import { useState } from "react";
import { api } from "../lib/api.js";
import { useListe } from "../lib/useListe.js";
import { useToast } from "../components/Toasts.jsx";
import Entete from "../components/Entete.jsx";
import { BoutonIcone, Bouton, Pico } from "../components/Pico.jsx";
import Tableau from "../components/Tableau.jsx";
import Modal from "../components/Modal.jsx";
import { useMoi } from "../App.jsx";

const ETATS = { en_service: "En service", en_panne: "En panne", hors_service: "Hors service" };

export default function Equipements() {
  const { lignes, charger, erreur } = useListe("/equipements");
  const moi = useMoi(); const toast = useToast();
  const [f, setF] = useState({ code: "", nom: "", localisation: "", categorie: "", criticite: "normale" });
  const [edition, setEdition] = useState(null);   // équipement en cours de modification (copie du formulaire)
  const peutEcrire = moi.role !== "demandeur";
  const ajouter = async (e) => {
    e.preventDefault();
    try { await api("/equipements", { methode: "POST", corps: f }); toast("Équipement ajouté.", "ok"); setF({ ...f, code: "", nom: "" }); charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  const changerEtat = async (eq, etat) => { try { await api(`/equipements/${eq.id}`, { methode: "PATCH", corps: { etat } }); charger(); } catch (err) { toast(err.message, "erreur"); } };
  // Enregistre la modification (code, nom, localisation, catégorie, criticité, état) puis relit la liste.
  const enregistrer = async (e) => {
    e.preventDefault();
    const { id, code, nom, localisation, categorie, criticite, etat, actif } = edition;
    try { await api(`/equipements/${id}`, { methode: "PATCH", corps: { code, nom, localisation: localisation || "", categorie: categorie || "", criticite, etat, actif: actif !== false } });
      toast("Équipement modifié.", "ok"); setEdition(null); charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  // Suppression : super-administrateur seulement ; refusée par le serveur si l'équipement a des données (on l'inactive alors).
  const supprimer = async (eq) => {
    if (!window.confirm(`Supprimer définitivement « ${eq.nom} » ?`)) return;
    try { await api(`/equipements/${eq.id}`, { methode: "DELETE" }); toast("Équipement supprimé.", "ok"); setEdition(null); charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  const champ = (k, lib, req) => <label>{lib}<input value={edition[k] || ""} required={req} onChange={(e) => setEdition({ ...edition, [k]: e.target.value })} /></label>;
  return (
    <>
      <Entete titre="Équipements" charger={charger} unite="équipement(s)" />
      {erreur && <p className="erreur">{erreur}</p>}
      {peutEcrire && <form className="ligne-form" onSubmit={ajouter}>
        <input placeholder="Code (GEN-1)" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} required />
        <input placeholder="Nom" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} required />
        <input placeholder="Localisation" value={f.localisation} onChange={(e) => setF({ ...f, localisation: e.target.value })} />
        <input placeholder="Catégorie" value={f.categorie} onChange={(e) => setF({ ...f, categorie: e.target.value })} />
        <select value={f.criticite} onChange={(e) => setF({ ...f, criticite: e.target.value })}><option value="basse">Criticité basse</option><option value="normale">Criticité normale</option><option value="haute">Criticité haute</option></select>
        <BoutonIcone type="submit" nom="ajouter" titre="Ajouter l'équipement" variante="primaire" />
      </form>}
      <Tableau lignes={lignes} vide="Aucun équipement." colonnes={[
        { titre: "Code", valeur: (e) => e.code }, { titre: "Nom", valeur: (e) => e.nom }, { titre: "Localisation", valeur: (e) => e.localisation },
        { titre: "Catégorie", valeur: (e) => e.categorie }, { titre: "Criticité", valeur: (e) => e.criticite }, { titre: "Statut", valeur: (e) => (e.actif === false ? "Inactif" : "Actif") },
        { titre: "État", valeur: (e) => ETATS[e.etat], rendu: (e) => peutEcrire
            ? <select value={e.etat} onChange={(x) => changerEtat(e, x.target.value)}>{Object.entries(ETATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select> : ETATS[e.etat] },
        ...(peutEcrire ? [{ titre: "Modifier", action: true, valeur: () => null, rendu: (e) => <BoutonIcone nom="modifier" titre="Modifier l'équipement" onClick={() => setEdition({ ...e })} /> }] : [])]} />
      {edition && <Modal onFermer={() => setEdition(null)}><form className="carte" onSubmit={enregistrer}>
        <h3>Modifier l'équipement</h3>
        {champ("code", "Code", true)}{champ("nom", "Nom", true)}{champ("localisation", "Localisation")}{champ("categorie", "Catégorie")}
        <label>Criticité<select value={edition.criticite} onChange={(e) => setEdition({ ...edition, criticite: e.target.value })}><option value="basse">Basse</option><option value="normale">Normale</option><option value="haute">Haute</option></select></label>
        <label>État<select value={edition.etat} onChange={(e) => setEdition({ ...edition, etat: e.target.value })}>{Object.entries(ETATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label>Statut<select value={edition.actif === false ? "non" : "oui"} onChange={(e) => setEdition({ ...edition, actif: e.target.value === "oui" })}><option value="oui">Actif</option><option value="non">Inactif (rangé, plus proposé)</option></select></label>
        <div className="actions"><Bouton type="submit" nom="enregistrer" variante="primaire">Enregistrer</Bouton>
          {moi.role === "super_admin" && <Bouton nom="supprimer" onClick={() => supprimer(edition)}>Supprimer</Bouton>}</div>
      </form></Modal>}
    </>
  );
}
