import { useState } from "react";
import { api } from "../lib/api.js";
import { useListe } from "../lib/useListe.js";
import { useToast } from "../components/Toasts.jsx";
import Entete from "../components/Entete.jsx";
import { BoutonIcone, Bouton, Pico } from "../components/Pico.jsx";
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
  const [edition, setEdition] = useState(null);   // utilisateur en cours de modification
  // Enregistre la modification (nom, e-mail, téléphone, rôle, actif / inactif).
  const enregistrer = async (e) => {
    e.preventDefault();
    const { id, nom, email, telephone, role, actif } = edition;
    try { await api(`/utilisateurs/${id}`, { methode: "PATCH", corps: { nom, email, telephone: telephone || "", role, actif: actif !== false } });
      toast("Utilisateur modifié.", "ok"); setEdition(null); charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  // Suppression : super-administrateur seulement, et seulement sans donnée (sinon le serveur dit d'inactiver).
  const supprimer = async (u) => {
    if (!window.confirm(`Supprimer définitivement ${u.nom} ?`)) return;
    try { await api(`/utilisateurs/${u.id}/definitif`, { methode: "DELETE" }); toast("Utilisateur supprimé.", "ok"); setEdition(null); charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };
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
        <BoutonIcone type="submit" nom="ajouter" titre="Créer l'utilisateur" variante="primaire" />
      </form>
      <Tableau lignes={lignes} vide="Aucun utilisateur." colonnes={[
        { titre: "Nom", valeur: (u) => u.nom }, { titre: "E-mail", valeur: (u) => u.email }, { titre: "Téléphone", valeur: (u) => u.telephone },
        { titre: "Rôle", valeur: (u) => ROLES[u.role] }, { titre: "Statut", valeur: (u) => (u.actif === false ? "Inactif" : "Actif") }, { titre: "Actions", action: true, valeur: () => null, rendu: (u) => <span className="actions">
          <BoutonIcone nom="modifier" titre="Modifier l'utilisateur" onClick={() => setEdition({ ...u })} />
          {u.id !== moi.id && u.actif !== false && <BoutonIcone nom="cle" titre="Mot de passe perdu : générer un mot de passe temporaire" onClick={() => reinitialiser(u)} />}
          {u.id !== moi.id && u.actif !== false && <BoutonIcone nom="supprimer" titre="Désactiver l'utilisateur" variante="danger" onClick={() => retirer(u)} />}</span> }]} />
      {edition && <Modal onFermer={() => setEdition(null)}><form className="carte" onSubmit={enregistrer}>
        <h3>Modifier l'utilisateur</h3>
        <label>Nom<input value={edition.nom} required onChange={(e) => setEdition({ ...edition, nom: e.target.value })} /></label>
        <label>E-mail<input type="email" value={edition.email} required onChange={(e) => setEdition({ ...edition, email: e.target.value })} /></label>
        <label>Téléphone WhatsApp<input value={edition.telephone || ""} onChange={(e) => setEdition({ ...edition, telephone: e.target.value })} /></label>
        <label>Rôle<select value={edition.role} disabled={edition.id === moi.id} onChange={(e) => setEdition({ ...edition, role: e.target.value })}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label>Statut<select value={edition.actif === false ? "non" : "oui"} disabled={edition.id === moi.id} onChange={(e) => setEdition({ ...edition, actif: e.target.value === "oui" })}><option value="oui">Actif</option><option value="non">Inactif (ne peut plus se connecter)</option></select></label>
        <div className="actions"><Bouton type="submit" variante="primaire" nom="enregistrer">Enregistrer</Bouton>
          {moi.role === "super_admin" && edition.id !== moi.id && <Bouton nom="supprimer" onClick={() => supprimer(edition)}>Supprimer</Bouton>}</div>
      </form></Modal>}
      {temporaire && <Modal onFermer={() => setTemporaire(null)}><div className="carte">
        <h3><Pico nom="cle" /> Mot de passe temporaire</h3>
        <p>{temporaire.nom} · <code>{temporaire.email}</code></p>
        <p className="cle">{temporaire.mot_de_passe_temporaire}</p>
        <p className="erreur">Notez-le ou copiez-le maintenant : il ne sera plus jamais affiché. La personne devra en choisir un nouveau à sa prochaine connexion.</p>
        <div className="actions"><Bouton nom="copier" onClick={copier}>Copier</Bouton><Bouton nom="ok" variante="primaire" onClick={() => setTemporaire(null)}>J'ai transmis le mot de passe</Bouton></div>
      </div></Modal>}
    </>
  );
}
