import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { useListe } from "../lib/useListe.js";
import { useToast } from "../components/Toasts.jsx";
import Entete from "../components/Entete.jsx";
import { BoutonIcone, Bouton } from "../components/Pico.jsx";
import Tableau from "../components/Tableau.jsx";
import { Fenetre, PiedEnregistrer, Section, Champ, Onglets } from "../components/Formulaire.jsx";
import { Calendrier, Gantt } from "../components/PlanningMaintenance.jsx";
import { useMoi } from "../App.jsx";

const VIERGE = { equipement_id: "", titre: "", periodicite_jours: 30, prochaine_date: "", duree_jours: 1, prevenir_client: true, actif: true };

// Plans de maintenance préventive : liste + fenêtre unique de création / modification (règle 16).
export default function Preventif() {
  const { lignes, charger, erreur } = useListe("/preventif?inactifs=true");
  const toast = useToast(); const moi = useMoi();
  const peutEcrire = moi.role !== "demandeur";
  const [equipements, setEquipements] = useState([]);
  const [edition, setEdition] = useState(null);       // { id?, nomEquipement?, initial, f }
  const [vue, setVue] = useState("liste");              // liste | calendrier | gantt
  const [clientele, setClientele] = useState([]);
  const [filtreClient, setFiltreClient] = useState(""); // "" = tous les clients
  useEffect(() => { api("/equipements").then(setEquipements).catch(() => {}); api("/clientele").then(setClientele).catch(() => {}); }, []);
  // Client d'un plan = client de son équipement
  const clientDe = (p) => clientele.find((c) => c.id === equipements.find((e) => e.id === p.equipement_id)?.clientele_id);
  const visibles = filtreClient ? lignes.filter((p) => clientDe(p)?.id === filtreClient) : lignes;
  const ouvrir = (p) => { const base = { ...VIERGE, ...Object.fromEntries(Object.entries(p || {}).filter(([k]) => k in VIERGE)) }; setEdition({ id: p?.id, nomEquipement: p?.equipement_nom, initial: base, f: base }); };
  const maj = (k) => (e) => setEdition({ ...edition, f: { ...edition.f, [k]: e.target.value } });
  const modifie = edition && JSON.stringify(edition.f) !== JSON.stringify(edition.initial);
  // Création (POST) ou modification (PATCH) d'un plan ; échéance vide à la création = aujourd'hui + périodicité (calculé par le serveur).
  const enregistrer = async (e) => {
    e.preventDefault();
    const { equipement_id, titre, periodicite_jours, prochaine_date, duree_jours, prevenir_client, actif } = edition.f;
    toast(edition.id ? "Enregistrement du plan en cours…" : "Création du plan en cours…");
    try {
      if (edition.id) await api(`/preventif/${edition.id}`, { methode: "PATCH", corps: { titre, periodicite_jours: +periodicite_jours, prochaine_date, duree_jours: +duree_jours || 1, prevenir_client: prevenir_client !== false, actif: actif !== false } });
      else await api("/preventif", { methode: "POST", corps: { equipement_id, titre, periodicite_jours: +periodicite_jours, prochaine_date: prochaine_date || null, duree_jours: +duree_jours || 1, prevenir_client: prevenir_client !== false } });
      toast(edition.id ? "Plan modifié." : "Plan créé.", "ok"); setEdition(null); charger();
    } catch (err) { toast(err.message, "erreur"); }
  };
  const generer = async () => {
    toast("Génération des interventions échues en cours…");
    try { const r = await api("/preventif/generer", { methode: "POST" }); toast(`${r.nombre} intervention(s) créée(s)${r.nombre ? " : " + r.crees.join(", ") : ""}.`, "ok"); charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  return (
    <>
      <Entete titre="Maintenance Préventive" charger={charger} unite="plan(s)">
        {peutEcrire && <Bouton nom="ajouter" variante="accent" onClick={() => ouvrir(null)}>Nouveau plan</Bouton>}
        <Bouton nom="preventif" variante="primaire" onClick={generer}>Générer les échéances</Bouton></Entete>
      {erreur && <p className="erreur">{erreur}</p>}
      <div className="barre-filtre">
        <Onglets liste={[["liste", "Plans", "liste"], ["calendrier", "Calendrier", "calendrier"], ["gantt", "Gantt", "gantt"]]} actif={vue} onChoix={setVue} />
        <select value={filtreClient} onChange={(e) => setFiltreClient(e.target.value)} aria-label="Filtrer par client">
          <option value="">Tous les clients</option>{clientele.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}</select>
      </div>
      {vue === "calendrier" && <Calendrier clienteleId={filtreClient} />}
      {vue === "gantt" && <Gantt clienteleId={filtreClient} />}
      {vue === "liste" && <Tableau lignes={visibles} vide="Aucun plan préventif." colonnes={[
        { titre: "Client", valeur: (p) => clientDe(p)?.nom || "" }, { titre: "Équipement", valeur: (p) => p.equipement_nom }, { titre: "Opération", valeur: (p) => p.titre },
        { titre: "Tous les (jours)", valeur: (p) => p.periodicite_jours, nombre: true }, { titre: "Durée (jours)", valeur: (p) => p.duree_jours || 1, nombre: true }, { titre: "Prochaine échéance", valeur: (p) => p.prochaine_date },
        { titre: "Statut", valeur: (p) => (p.actif === false ? "Inactif" : "Actif"), rendu: (p) => <span className={`badge ${p.actif === false ? "inactif" : "actif-ok"}`}>{p.actif === false ? "Inactif" : "Actif"}</span> },
        ...(peutEcrire ? [{ titre: "Modifier", action: true, valeur: () => null, rendu: (p) => <BoutonIcone nom="modifier" titre="Modifier le plan" onClick={() => ouvrir(p)} /> }] : [])]} />}
      {edition && <Fenetre titre={edition.id ? "Modifier le plan préventif" : "Nouveau plan préventif"} sousTitre={edition.id ? edition.nomEquipement : "Une opération récurrente sur un équipement"}
        icone="preventif" couleur="#12805c" large onFermer={() => setEdition(null)} onSubmit={enregistrer}
        pied={<PiedEnregistrer modifie={modifie} onAnnuler={() => setEdition(null)} desactive={!modifie} libelle={edition.id ? "Enregistrer" : "Créer le plan"} />}>
        <Section titre="Opération" icone="interventions" couleur="#2563eb" colonnes={1}>
          {!edition.id && <Champ libelle="Équipement" icone="equipements" requis><select value={edition.f.equipement_id} required onChange={maj("equipement_id")}>
            <option value="">— Choisir un équipement —</option>{equipements.filter((e) => e.actif !== false).map((e) => <option key={e.id} value={e.id}>{e.code} — {e.nom}</option>)}</select></Champ>}
          <Champ libelle="Opération à réaliser" icone="interventions" requis><input value={edition.f.titre} minLength={3} required onChange={maj("titre")} placeholder="Vidange 250 h" /></Champ>
        </Section>
        <Section titre="Planning" icone="date" couleur="#12805c">
          <Champ libelle="Tous les (jours)" icone="cycle" requis><input type="number" min="1" max="3650" required value={edition.f.periodicite_jours} onChange={maj("periodicite_jours")} /></Champ>
          <Champ libelle="Durée (jours)" icone="horloge" aide="Longueur de la barre dans le diagramme de Gantt."><input type="number" min="1" max="60" value={edition.f.duree_jours} onChange={maj("duree_jours")} /></Champ>
          <Champ libelle="Prochaine échéance" icone="dateok" requis={!!edition.id} aide={edition.id ? undefined : "Vide : aujourd'hui + périodicité."}><input type="date" required={!!edition.id} value={edition.f.prochaine_date} onChange={maj("prochaine_date")} /></Champ>
          <label className="case large"><input type="checkbox" checked={edition.f.prevenir_client !== false} onChange={(e) => setEdition({ ...edition, f: { ...edition.f, prevenir_client: e.target.checked } })} /> <span><b>Prévenir le client par WhatsApp</b> quand l'échéance est générée (si l'équipement est rattaché à un client avec un numéro).</span></label>
          {edition.id && <label className="case large"><input type="checkbox" checked={edition.f.actif !== false} onChange={(e) => setEdition({ ...edition, f: { ...edition.f, actif: e.target.checked } })} /> <span><b>Plan actif</b> — décochez pour ne plus générer d'échéances</span></label>}
        </Section>
      </Fenetre>}
    </>
  );
}
