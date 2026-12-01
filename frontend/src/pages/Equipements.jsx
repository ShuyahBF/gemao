import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { useListe } from "../lib/useListe.js";
import Entete from "../components/Entete.jsx";
import { Bouton, BoutonIcone } from "../components/Pico.jsx";
import Tableau from "../components/Tableau.jsx";
import FicheEquipement from "../components/FicheEquipement.jsx";
import { useMoi } from "../App.jsx";

const ETATS = { en_service: "En service", en_panne: "En panne", hors_service: "Hors service" };
const CRITICITES = { basse: "Basse", normale: "Normale", haute: "Haute" };

// Liste du parc d'équipements ; la création et la modification se font dans la fiche à onglets (FicheEquipement).
export default function Equipements() {
  const { lignes, charger, erreur } = useListe("/equipements");
  const moi = useMoi();
  const [fiche, setFiche] = useState(undefined);    // undefined = fermée ; null = nouvel équipement ; objet = équipement ouvert
  const peutEcrire = moi.role !== "demandeur";
  const [clientele, setClientele] = useState([]);
  const [filtreClient, setFiltreClient] = useState("");      // "" = tous les clients
  useEffect(() => { api("/clientele").then(setClientele).catch(() => {}); }, []);
  const nomClient = (e) => clientele.find((c) => c.id === e.clientele_id)?.nom || "";
  const visibles = filtreClient ? lignes.filter((e) => e.clientele_id === filtreClient) : lignes;
  return (
    <>
      <Entete titre="Équipements" charger={charger} unite="équipement(s)">
        {peutEcrire && <Bouton nom="ajouter" variante="accent" onClick={() => setFiche(null)}>Nouvel équipement</Bouton>}
      </Entete>
      {erreur && <p className="erreur">{erreur}</p>}
      <div className="barre-filtre"><select value={filtreClient} onChange={(e) => setFiltreClient(e.target.value)} aria-label="Filtrer par client">
        <option value="">Tous les clients</option>{clientele.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}</select></div>
      <Tableau lignes={visibles} vide="Aucun équipement." onClic={setFiche} colonnes={[
        { titre: "Client", valeur: nomClient }, { titre: "Code", valeur: (e) => e.code, rendu: (e) => <b className="ref">{e.code}</b> }, { titre: "Nom", valeur: (e) => e.nom },
        { titre: "Fabricant", valeur: (e) => e.fabricant }, { titre: "Modèle", valeur: (e) => e.modele }, { titre: "N° de série", valeur: (e) => e.numero_serie },
        { titre: "Localisation", valeur: (e) => e.localisation }, { titre: "Catégorie", valeur: (e) => e.categorie },
        { titre: "Criticité", valeur: (e) => CRITICITES[e.criticite], rendu: (e) => <span className={`badge c-${e.criticite}`}>{CRITICITES[e.criticite]}</span> },
        { titre: "État", valeur: (e) => ETATS[e.etat], rendu: (e) => <span className={`badge e-${e.etat}`}>{ETATS[e.etat]}</span> },
        { titre: "Statut", valeur: (e) => (e.actif === false ? "Inactif" : "Actif"), rendu: (e) => <span className={`badge ${e.actif === false ? "inactif" : "actif-ok"}`}>{e.actif === false ? "Inactif" : "Actif"}</span> },
        { titre: "Fiche", action: true, valeur: () => null, rendu: (e) => <BoutonIcone nom={peutEcrire ? "modifier" : "voir"} titre={peutEcrire ? "Ouvrir et modifier la fiche" : "Ouvrir la fiche"} variante="accent" onClick={(x) => { x.stopPropagation(); setFiche(e); }} /> }]} />
      {fiche !== undefined && <FicheEquipement key={fiche?.id || "nouveau"} equipement={fiche} peutEcrire={peutEcrire} superAdmin={moi.role === "super_admin"}
        onFermer={() => setFiche(undefined)} onChange={charger} onSupprimer={() => { setFiche(undefined); charger(); }} />}
    </>
  );
}
