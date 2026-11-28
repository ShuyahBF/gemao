import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api.js";
import Entete from "../components/Entete.jsx";
import Tableau from "../components/Tableau.jsx";
import { BoutonIcone, Pico } from "../components/Pico.jsx";
import { useToast } from "../components/Toasts.jsx";
import { useMoi } from "../App.jsx";

const LIBELLES = { demande: ["Demandes", "attente"], planifiee: ["Planifiées", "preventif"], en_cours: ["En cours", "demarrer"], terminee: ["Terminées", "ok"], annulee: ["Annulées", "non"] };

// Tableau de bord : grand bandeau (chiffres clés en grand) puis cartes d'indicateurs et pièces sous le seuil d'alerte.
export default function TableauDeBord() {
  const [t, setT] = useState(null);
  const [erreur, setErreur] = useState("");
  const { devise, client } = useMoi(); const toast = useToast();
  const charger = useCallback(async () => { setT(await api("/tableau")); setErreur(""); return 1; }, []);
  useEffect(() => { charger().catch((e) => setErreur(e.message)); }, [charger]);
  const actualiser = async () => {
    toast("Actualisation de « Tableau De Bord » en cours…");
    try { await charger(); toast("Tableau De Bord : indicateurs relus.", "ok"); } catch (e) { toast(`Échec de l'actualisation : ${e.message}`, "erreur"); }
  };
  return (
    <>
      {erreur && <p className="erreur">{erreur}</p>}
      {t && <>
        <section className="hero">
          <div className="surtitre">Tableau de bord</div>
          <h1>{client?.nom || "Vue d'ensemble"}</h1>
          <p>{t.urgentes_ouvertes > 0 ? `${t.urgentes_ouvertes} intervention(s) urgente(s) à traiter.` : "Aucune urgence en cours. Tout est sous contrôle."}</p>
          <div className="hero-chiffres">
            <div><b>{(t.interventions_par_statut.en_cours || 0) + (t.interventions_par_statut.planifiee || 0) + (t.interventions_par_statut.demande || 0)}</b><span>Interventions ouvertes</span></div>
            <div><b>{t.equipements.en_panne}<small style={{ fontSize: "40%", opacity: .6 }}> / {t.equipements.total}</small></b><span>Équipements en panne</span></div>
            <div><b>{t.mttr_heures ?? "—"}</b><span>MTTR (heures)</span></div>
          </div>
          <div className="actions"><BoutonIcone nom="actualiser" titre="Actualiser" onClick={actualiser} /></div>
        </section>
        <div className="kpis">
          {Object.entries(LIBELLES).map(([k, [l, ico]]) => <div className="kpi" key={k}><Pico nom={ico} /><b>{t.interventions_par_statut[k] || 0}</b><span>{l}</span></div>)}
          <div className="kpi alerte"><Pico nom="urgent" /><b>{t.urgentes_ouvertes}</b><span>Urgentes ouvertes</span></div>
          <div className="kpi"><Pico nom="stock" /><b>{t.cout_total.toLocaleString("fr-FR")}</b><span>Coût total ({devise})</span></div>
          <div className="kpi"><Pico nom="preventif" /><b>{t.preventif_en_retard}</b><span>Préventif en retard</span></div>
        </div>
        <h2>Pièces sous le seuil d'alerte</h2>
        <Tableau vide="Aucune pièce sous le seuil." lignes={t.pieces_sous_seuil} colonnes={[
          { titre: "Code", valeur: (p) => p.code }, { titre: "Pièce", valeur: (p) => p.nom },
          { titre: "Stock", valeur: (p) => p.stock, nombre: true }, { titre: "Seuil", valeur: (p) => p.seuil, nombre: true }]} />
      </>}
      {!t && !erreur && <Entete titre="Tableau De Bord" />}
    </>
  );
}
