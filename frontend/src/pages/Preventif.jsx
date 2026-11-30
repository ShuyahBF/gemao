import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { useListe } from "../lib/useListe.js";
import { useToast } from "../components/Toasts.jsx";
import Entete from "../components/Entete.jsx";
import { BoutonIcone, Bouton, Pico } from "../components/Pico.jsx";
import Tableau from "../components/Tableau.jsx";
import Modal from "../components/Modal.jsx";
import { useMoi } from "../App.jsx";

export default function Preventif() {
  const { lignes, charger, erreur } = useListe("/preventif?inactifs=true");
  const toast = useToast(); const moi = useMoi();
  const peutEcrire = moi.role !== "demandeur";
  const [edition, setEdition] = useState(null);   // plan en cours de modification
  const [equipements, setEquipements] = useState([]);
  const [f, setF] = useState({ equipement_id: "", titre: "", periodicite_jours: 30 });
  useEffect(() => { api("/equipements").then(setEquipements).catch(() => {}); }, []);
  const ajouter = async (e) => {
    e.preventDefault();
    try { await api("/preventif", { methode: "POST", corps: { ...f, periodicite_jours: +f.periodicite_jours } }); toast("Plan ajouté.", "ok"); setF({ ...f, titre: "" }); charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  const generer = async () => {
    toast("Génération des interventions échues en cours…");
    try { const r = await api("/preventif/generer", { methode: "POST" }); toast(`${r.nombre} intervention(s) créée(s)${r.nombre ? " : " + r.crees.join(", ") : ""}.`, "ok"); charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  // Enregistre la modification d'un plan (opération, périodicité, prochaine échéance, actif / inactif).
  const enregistrer = async (e) => {
    e.preventDefault();
    const { id, titre, periodicite_jours, prochaine_date, actif } = edition;
    try { await api(`/preventif/${id}`, { methode: "PATCH", corps: { titre, periodicite_jours: +periodicite_jours, prochaine_date, actif: actif !== false } });
      toast("Plan modifié.", "ok"); setEdition(null); charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  return (
    <>
      <Entete titre="Maintenance Préventive" charger={charger} unite="plan(s)"><Bouton nom="preventif" variante="primaire" onClick={generer}>Générer les échéances</Bouton></Entete>
      {erreur && <p className="erreur">{erreur}</p>}
      <form className="ligne-form" onSubmit={ajouter}>
        <select value={f.equipement_id} onChange={(e) => setF({ ...f, equipement_id: e.target.value })} required>
          <option value="">— Équipement —</option>{equipements.filter((e) => e.actif !== false).map((e) => <option key={e.id} value={e.id}>{e.code} — {e.nom}</option>)}</select>
        <input placeholder="Opération (ex. Vidange 250 h)" value={f.titre} onChange={(e) => setF({ ...f, titre: e.target.value })} required minLength={3} />
        <input type="number" min="1" value={f.periodicite_jours} onChange={(e) => setF({ ...f, periodicite_jours: e.target.value })} title="Périodicité en jours" />
        <BoutonIcone type="submit" nom="ajouter" titre="Ajouter le plan" variante="primaire" />
      </form>
      <Tableau lignes={lignes} vide="Aucun plan préventif." colonnes={[
        { titre: "Équipement", valeur: (p) => p.equipement_nom }, { titre: "Opération", valeur: (p) => p.titre },
        { titre: "Tous les (jours)", valeur: (p) => p.periodicite_jours, nombre: true }, { titre: "Prochaine échéance", valeur: (p) => p.prochaine_date },
        { titre: "Statut", valeur: (p) => (p.actif === false ? "Inactif" : "Actif") },
        ...(peutEcrire ? [{ titre: "Modifier", action: true, valeur: () => null, rendu: (p) => <BoutonIcone nom="modifier" titre="Modifier le plan" onClick={() => setEdition({ ...p })} /> }] : [])]} />
      {edition && <Modal onFermer={() => setEdition(null)}><form className="carte" onSubmit={enregistrer}>
        <h3>Modifier le plan — {edition.equipement_nom}</h3>
        <label>Opération<input value={edition.titre} minLength={3} required onChange={(e) => setEdition({ ...edition, titre: e.target.value })} /></label>
        <label>Tous les (jours)<input type="number" min="1" max="3650" required value={edition.periodicite_jours} onChange={(e) => setEdition({ ...edition, periodicite_jours: e.target.value })} /></label>
        <label>Prochaine échéance<input type="date" required value={edition.prochaine_date} onChange={(e) => setEdition({ ...edition, prochaine_date: e.target.value })} /></label>
        <label>Statut<select value={edition.actif === false ? "non" : "oui"} onChange={(e) => setEdition({ ...edition, actif: e.target.value === "oui" })}><option value="oui">Actif</option><option value="non">Inactif (plus d'échéances générées)</option></select></label>
        <div className="actions"><Bouton type="submit" variante="primaire" nom="enregistrer">Enregistrer</Bouton><Bouton onClick={() => setEdition(null)}>Annuler</Bouton></div>
      </form></Modal>}
    </>
  );
}
