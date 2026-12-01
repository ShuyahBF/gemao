import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { useToast } from "./Toasts.jsx";
import { Bouton, Pico } from "./Pico.jsx";

const LIBELLES = { clientele: "Clients", equipements: "Équipements", pieces: "Pièces", plans: "Plans préventifs", interventions: "Interventions", wa_messages: "Messages WhatsApp" };

// Rubrique « Données De Démonstration » (super-administrateur) : générer deux entités fictives complètes, les consulter, puis TOUT supprimer en un clic.
// Les mots de passe des comptes de démonstration ne sont affichés qu'une seule fois, juste après la génération.
export default function DonneesDemo() {
  const toast = useToast();
  const [etat, setEtat] = useState(null);
  const [resultat, setResultat] = useState(null);       // réponse de la génération (mots de passe)
  const [occupe, setOccupe] = useState(false);
  const charger = useCallback(async () => { setEtat(await api("/demo/etat")); }, []);
  useEffect(() => { charger().catch((e) => toast(e.message, "erreur")); }, [charger, toast]);
  const generer = async () => {
    setOccupe(true); toast("Génération des données de démonstration en cours…");
    try { const r = await api("/demo/generer", { methode: "POST" }); setResultat(r); await charger(); toast("Données de démonstration créées : notez les mots de passe affichés.", "ok"); }
    catch (e) { toast(e.message, "erreur"); }
    setOccupe(false);
  };
  const supprimer = async () => {
    if (!window.confirm("Supprimer TOUTES les données de démonstration (entités, utilisateurs, clients, équipements, interventions, messages…) ? Les vraies données ne sont pas touchées.")) return;
    setOccupe(true); toast("Suppression des données de démonstration en cours…");
    try { const r = await api("/demo", { methode: "DELETE" }); setResultat(null); await charger(); toast(`Suppression terminée : ${r.total} élément(s) retiré(s).`, "ok"); }
    catch (e) { toast(e.message, "erreur"); }
    setOccupe(false);
  };
  return (
    <>
      <p className="aide">Deux entités fictives complètes (Burkina Faso et Côte d'Ivoire) pour essayer GeMAO : clientèle géolocalisée, équipements, pièces, plans préventifs (calendrier et Gantt), interventions à tous les statuts avec diagnostics et résolutions, messages WhatsApp de déclaration de pannes, numéro inconnu à enregistrer… Rien n'est envoyé à l'extérieur (WhatsApp coupé) et tout se supprime en un clic.</p>
      {etat && <p><span className={`badge ${etat.presentes ? "s-terminee" : "s-annulee"}`}><Pico nom={etat.presentes ? "ok" : "interdit"} taille={13} /> {etat.presentes ? "Données de démonstration présentes" : "Aucune donnée de démonstration"}</span></p>}
      {etat?.presentes && <ul className="aide">{etat.entites.map((e) => <li key={e.code}><b>{e.nom}</b> ({e.pays}) — code <code>{e.code}</code></li>)}
        <li>{Object.entries(etat.comptes).map(([k, n]) => `${n} ${LIBELLES[k].toLowerCase()}`).join(" · ")}</li></ul>}
      <div className="actions">
        <Bouton nom="ajouter" variante="accent" disabled={occupe || etat?.presentes} onClick={generer}>Générer les données de démonstration</Bouton>
        <Bouton nom="supprimer" disabled={occupe || !etat?.presentes} onClick={supprimer}>Supprimer toutes les données de démonstration</Bouton>
        <Bouton nom="actualiser" onClick={async () => { toast("Actualisation de l'état des données de démonstration en cours…"); try { await charger(); toast("État relu.", "ok"); } catch (e) { toast(e.message, "erreur"); } }}>Actualiser</Bouton>
      </div>
      {resultat && <div className="carte"><h3><Pico nom="cle" /> Comptes de démonstration — à noter maintenant</h3>
        <p className="aide">{resultat.avertissement} Le mot de passe est commun à tous les comptes d'une même entité.</p>
        {resultat.entites.map((e) => <div key={e.code}><b>{e.nom}</b> — mot de passe : <code>{e.mot_de_passe}</code>
          <ul>{e.comptes.map((c) => <li key={c}><code>{c}</code></li>)}</ul></div>)}</div>}
    </>
  );
}
