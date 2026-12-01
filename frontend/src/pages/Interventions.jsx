import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { useListe } from "../lib/useListe.js";
import { useToast } from "../components/Toasts.jsx";
import Entete from "../components/Entete.jsx";
import { BoutonIcone, Bouton, Pico } from "../components/Pico.jsx";
import Tableau from "../components/Tableau.jsx";
import { useMoi } from "../App.jsx";
import Modal from "../components/Modal.jsx";

const STATUTS = { demande: "Demande", planifiee: "Planifiée", en_cours: "En cours", terminee: "Terminée", annulee: "Annulée" };

export default function Interventions() {
  const { lignes, charger, erreur } = useListe("/interventions");
  const moi = useMoi(); const toast = useToast();
  const devise = moi.devise;
  const [equipements, setEquipements] = useState([]);
  const [techniciens, setTechniciens] = useState([]);
  const [pieces, setPieces] = useState([]);
  const [f, setF] = useState({ equipement_id: "", titre: "", priorite: "normale", arret_production: false });
  const [cloture, setCloture] = useState(null);   // intervention en cours de clôture
  const [edition, setEdition] = useState(null);   // intervention en cours de modification
  const technique = moi.role !== "demandeur";

  useEffect(() => {
    api("/equipements").then(setEquipements).catch(() => {});
    if (technique) {
      api("/utilisateurs").then((u) => setTechniciens(u.filter((x) => x.role !== "demandeur" && x.actif !== false))).catch(() => {});
      api("/pieces").then(setPieces).catch(() => {});
    }
  }, [technique]);

  const agir = async (ot, action, corps) => {
    try { await api(`/interventions/${ot.id}/${action}`, { methode: "POST", corps }); toast(`${ot.numero} : ${action} effectué.`, "ok"); setCloture(null); charger(); }
    catch (e) { toast(e.message, "erreur"); }
  };
  const demander = async (e) => {
    e.preventDefault();
    try { await api("/interventions", { methode: "POST", corps: f }); toast("Demande enregistrée.", "ok"); setF({ ...f, titre: "" }); charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  // Enregistre la modification d'une intervention ouverte (équipement, titre, description, type, priorité, arrêt, date prévue).
  const enregistrer = async (e) => {
    e.preventDefault();
    const { id, equipement_id, titre, description, type, priorite, arret_production, date_prevue } = edition;
    try { await api(`/interventions/${id}`, { methode: "PATCH", corps: { equipement_id, titre, description: description || "", type, priorite, arret_production: !!arret_production, date_prevue: date_prevue || null } });
      toast("Intervention modifiée.", "ok"); setEdition(null); charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  // Un demandeur ne modifie que sa propre demande non prise en charge ; le serveur le contrôle aussi.
  const modifiable = (o) => ["demande", "planifiee", "en_cours"].includes(o.statut) && (technique || (o.statut === "demande" && o.demandeur_id === moi.id));
  return (
    <>
      <Entete titre="Interventions" charger={charger} unite="intervention(s)" />
      {erreur && <p className="erreur">{erreur}</p>}
      <form className="ligne-form" onSubmit={demander}>
        <select value={f.equipement_id} onChange={(e) => setF({ ...f, equipement_id: e.target.value })} required>
          <option value="">— Équipement —</option>{equipements.filter((e) => e.actif !== false).map((e) => <option key={e.id} value={e.id}>{e.code} — {e.nom}</option>)}</select>
        <input placeholder="Panne ou travail à faire" value={f.titre} onChange={(e) => setF({ ...f, titre: e.target.value })} required minLength={3} />
        <select value={f.priorite} onChange={(e) => setF({ ...f, priorite: e.target.value })}>
          {["basse", "normale", "haute", "urgente"].map((p) => <option key={p} value={p}>Priorité {p}</option>)}</select>
        <label><input type="checkbox" checked={f.arret_production} onChange={(e) => setF({ ...f, arret_production: e.target.checked })} /> Arrêt de production</label>
        <BoutonIcone type="submit" nom="ajouter" titre="Déclarer l'intervention" variante="primaire" />
      </form>
      <Tableau lignes={lignes} vide="Aucune intervention." colonnes={[
        { titre: "N°", valeur: (o) => o.numero, rendu: (o) => <b className="ref">{o.numero}</b> }, { titre: "Équipement", valeur: (o) => o.equipement_code },
        { titre: "Titre", valeur: (o) => o.titre }, { titre: "Priorité", valeur: (o) => o.priorite, rendu: (o) => <span className={`badge p-${o.priorite}`}>{o.priorite === "urgente" && <Pico nom="urgent" taille={13} />}{o.priorite}</span> },
        { titre: "Statut", valeur: (o) => STATUTS[o.statut], rendu: (o) => <span className={`badge s-${o.statut}`}>{STATUTS[o.statut]}</span> }, { titre: "Créée le", valeur: (o) => o.cree_le, rendu: (o) => o.cree_le.slice(0, 10) },
        { titre: `Coût (${devise})`, valeur: (o) => o.cout_total, nombre: true, rendu: (o) => o.cout_total != null ? <span className="ok-texte">{o.cout_total.toLocaleString("fr-FR")}</span> : "—" },
        { titre: "Actions", action: true, valeur: () => null, rendu: (o) => (!technique && !modifiable(o)) ? null : (
          <span className="actions">
            {modifiable(o) && <BoutonIcone nom="modifier" titre="Modifier l'intervention" onClick={() => setEdition({ ...o })} />}
            {technique && o.statut === "demande" && <select defaultValue="" aria-label="Affecter à un technicien" style={{ height: 36, fontSize: ".82rem" }} onChange={(e) => e.target.value && agir(o, "planifier", { technicien_id: e.target.value })}>
              <option value="">Affecter à…</option>{techniciens.map((t) => <option key={t.id} value={t.id}>{t.nom}</option>)}</select>}
            {technique && ["demande", "planifiee"].includes(o.statut) && <BoutonIcone nom="demarrer" titre="Démarrer l'intervention" variante="accent" onClick={() => agir(o, "demarrer")} />}
            {technique && o.statut === "en_cours" && <BoutonIcone nom="ok" titre="Clôturer l'intervention" variante="primaire" onClick={() => setCloture({ ot: o, rapport: "", main_oeuvre: 0, piece_id: "", quantite: 1, pieces: [] })} />}
            {technique && ["demande", "planifiee", "en_cours"].includes(o.statut) && <BoutonIcone nom="non" titre="Annuler l'intervention" variante="danger" onClick={() => agir(o, "annuler")} />}
          </span>) }]} />
      {edition && <Modal onFermer={() => setEdition(null)}><form className="carte" onSubmit={enregistrer}>
        <h3>Modifier {edition.numero}</h3>
        <label>Équipement<select value={edition.equipement_id} onChange={(e) => setEdition({ ...edition, equipement_id: e.target.value })}>
          {equipements.filter((e) => e.actif !== false || e.id === edition.equipement_id).map((e) => <option key={e.id} value={e.id}>{e.code} — {e.nom}</option>)}</select></label>
        <label>Titre<input value={edition.titre} minLength={3} required onChange={(e) => setEdition({ ...edition, titre: e.target.value })} /></label>
        <label>Description<textarea value={edition.description || ""} onChange={(e) => setEdition({ ...edition, description: e.target.value })} /></label>
        <label>Type<select value={edition.type} onChange={(e) => setEdition({ ...edition, type: e.target.value })}><option value="corrective">Corrective</option><option value="preventive">Préventive</option><option value="amelioration">Amélioration</option></select></label>
        <label>Priorité<select value={edition.priorite} onChange={(e) => setEdition({ ...edition, priorite: e.target.value })}>{["basse", "normale", "haute", "urgente"].map((p) => <option key={p} value={p}>{p}</option>)}</select></label>
        <label>Date prévue<input type="date" value={edition.date_prevue || ""} onChange={(e) => setEdition({ ...edition, date_prevue: e.target.value })} /></label>
        <label><input type="checkbox" checked={!!edition.arret_production} onChange={(e) => setEdition({ ...edition, arret_production: e.target.checked })} /> Arrêt de production</label>
        <div className="actions"><Bouton type="submit" variante="primaire" nom="enregistrer">Enregistrer</Bouton><Bouton onClick={() => setEdition(null)}>Annuler</Bouton></div>
      </form></Modal>}
      {cloture && (
        <Modal onFermer={() => setCloture(null)}><form className="carte" onSubmit={(e) => { e.preventDefault(); agir(cloture.ot, "cloturer", { rapport: cloture.rapport, cout_main_oeuvre: Number(cloture.main_oeuvre) || 0, pieces: cloture.pieces }); }}>
          <h3>Clôturer {cloture.ot.numero}</h3>
          <textarea placeholder="Rapport d'intervention" value={cloture.rapport} onChange={(e) => setCloture({ ...cloture, rapport: e.target.value })} required minLength={3} />
          <div className="ligne-form">
            <select value={cloture.piece_id} onChange={(e) => setCloture({ ...cloture, piece_id: e.target.value })}>
              <option value="">— Pièce utilisée —</option>{pieces.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.nom} (stock {p.stock})</option>)}</select>
            <input type="number" min="0.01" step="any" value={cloture.quantite} onChange={(e) => setCloture({ ...cloture, quantite: e.target.value })} />
            <BoutonIcone nom="ajouter" titre="Ajouter la pièce" onClick={() => cloture.piece_id && setCloture({ ...cloture, pieces: [...cloture.pieces, { piece_id: cloture.piece_id, quantite: Number(cloture.quantite) }], piece_id: "" })} />
          </div>
          {cloture.pieces.map((p, i) => <div key={i} className="puce">{pieces.find((x) => x.id === p.piece_id)?.nom} × {p.quantite}</div>)}
          <input type="number" min="0" placeholder={`Main d'œuvre (${devise})`} value={cloture.main_oeuvre} onChange={(e) => setCloture({ ...cloture, main_oeuvre: e.target.value })} />
          <div className="actions"><Bouton type="submit" variante="primaire" nom="ok">Valider la clôture</Bouton><Bouton onClick={() => setCloture(null)}>Annuler</Bouton></div>
        </form></Modal>)}
    </>
  );
}
