import { useState } from "react";
import { api } from "../lib/api.js";
import { useListe } from "../lib/useListe.js";
import { useToast } from "../components/Toasts.jsx";
import Entete from "../components/Entete.jsx";
import Tableau from "../components/Tableau.jsx";
import { EXEMPLE_EMAIL, EXEMPLE_NOM } from "../lib/exemplesIdentite.js";
import ChampMotDePasse from "../components/ChampMotDePasse.jsx";
import Modal from "../components/Modal.jsx";
import { useMoi } from "../App.jsx";

const ROLES = { admin: "Administrateur", technicien: "Technicien", demandeur: "Demandeur" };

export default function Utilisateurs() {
  const { lignes, charger, erreur } = useListe("/utilisateurs");
  const toast = useToast();
  const moi = useMoi();
  const [temporaire, setTemporaire] = useState(null);   // mot de passe temporaire affiché UNE seule fois
  const vierge = { nom: "", email: "", telephone: "", role: "technicien", mot_de_passe: "" };
  const [f, setF] = useState(vierge);
  const ajouter = async (e) => {
    e.preventDefault();
    try { await api("/utilisateurs", { methode: "POST", corps: { ...f, telephone: f.telephone || null } }); toast("Utilisateur créé.", "ok"); setF(vierge); charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  const retirer = async (u) => {
    if (!window.confirm(`Désactiver ${u.nom} ?`)) return;
    try { await api(`/utilisateurs/${u.id}`, { methode: "DELETE" }); toast("Utilisateur désactivé.", "ok"); charger(); } catch (err) { toast(err.message, "erreur"); }
  };
  // Mot de passe perdu : un mot de passe temporaire est généré (l'ancien n'est pas récupérable), à transmettre à la personne
  const reinitialiser = async (u) => {
    if (!window.confirm(`Réinitialiser le mot de passe de ${u.nom} ? Ses sessions ouvertes seront fermées et il devra en choisir un nouveau à sa prochaine connexion.`)) return;
    toast("Réinitialisation du mot de passe en cours…");
    try { setTemporaire(await api(`/utilisateurs/${u.id}/reinitialiser-mot-de-passe`, { methode: "POST" })); toast("Mot de passe temporaire généré.", "ok"); }
    catch (err) { toast(err.message, "erreur"); }
  };
  const copier = async () => { try { await navigator.clipboard.writeText(temporaire.mot_de_passe_temporaire); toast("Mot de passe copié.", "ok"); } catch { toast("Copie impossible : sélectionnez le texte à la main.", "erreur"); } };
  return (
    <>
      <Entete titre="Utilisateurs" charger={charger} unite="utilisateur(s)" />
      {erreur && <p className="erreur">{erreur}</p>}
      <form className="ligne-form" onSubmit={ajouter}>
        <input placeholder={EXEMPLE_NOM} value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} required />
        <input type="email" placeholder={EXEMPLE_EMAIL} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
        <input placeholder="Téléphone WhatsApp (avec ou sans +indicatif)" value={f.telephone} onChange={(e) => setF({ ...f, telephone: e.target.value })} />
        <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <ChampMotDePasse valeur={f.mot_de_passe} onChange={(v) => setF({ ...f, mot_de_passe: v })} placeholder="Mot de passe (8 car. min.)" autoComplete="new-password" />
        <button className="primaire">➕ Créer</button>
      </form>
      <Tableau lignes={lignes} vide="Aucun utilisateur." colonnes={[
        { titre: "Nom", valeur: (u) => u.nom }, { titre: "E-mail", valeur: (u) => u.email }, { titre: "Téléphone", valeur: (u) => u.telephone },
        { titre: "Rôle", valeur: (u) => ROLES[u.role] }, { titre: "Actions", action: true, valeur: () => null, rendu: (u) => <span className="actions">
          {u.id !== moi.id && <button onClick={() => reinitialiser(u)} title="Mot de passe perdu : générer un mot de passe temporaire">🔑 Réinitialiser le mot de passe</button>}
          <button onClick={() => retirer(u)} title="Désactiver" aria-label="Désactiver">🗑️</button></span> }]} />
      {temporaire && <Modal onFermer={() => setTemporaire(null)}><div className="carte">
        <h2>🔑 Mot de passe temporaire</h2>
        <p>{temporaire.nom} · <code>{temporaire.email}</code></p>
        <p className="cle">{temporaire.mot_de_passe_temporaire}</p>
        <p className="erreur">Notez-le ou copiez-le maintenant : il ne sera plus jamais affiché. La personne devra en choisir un nouveau à sa prochaine connexion.</p>
        <div className="actions"><button onClick={copier}>📋 Copier</button><button className="primaire" onClick={() => setTemporaire(null)}>J'ai transmis le mot de passe</button></div>
      </div></Modal>}
    </>
  );
}
