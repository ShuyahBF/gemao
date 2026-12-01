import { useState } from "react";
import { api } from "../lib/api.js";
import { useListe } from "../lib/useListe.js";
import { useToast } from "../components/Toasts.jsx";
import Entete from "../components/Entete.jsx";
import { BoutonIcone, Bouton } from "../components/Pico.jsx";
import Tableau from "../components/Tableau.jsx";
import { EXEMPLE_EMAIL, EXEMPLE_NOM } from "../lib/exemplesIdentite.js";
import ChampMotDePasse from "../components/ChampMotDePasse.jsx";
import { Fenetre, PiedEnregistrer, Section, Champ } from "../components/Formulaire.jsx";
import { useMoi } from "../App.jsx";

const ROLES = { admin: "Administrateur", technicien: "Technicien", demandeur: "Demandeur" };

export default function Utilisateurs() {
  const { lignes, charger, erreur } = useListe("/utilisateurs");
  const toast = useToast();
  const moi = useMoi();
  const [temporaire, setTemporaire] = useState(null);   // mot de passe temporaire affiché UNE seule fois
  const [edition, setEdition] = useState(null);   // { id?, initial, f } ; id absent = création
  const VIERGE = { nom: "", email: "", telephone: "", role: "technicien", mot_de_passe: "", actif: true };
  const ouvrir = (u) => { const base = { ...VIERGE, ...Object.fromEntries(Object.entries(u || {}).filter(([k]) => k in VIERGE).map(([k, v]) => [k, v ?? ""])) }; setEdition({ id: u?.id, initial: base, f: base }); };
  const maj = (k) => (e) => setEdition({ ...edition, f: { ...edition.f, [k]: e.target.value } });
  const modifie = edition && JSON.stringify(edition.f) !== JSON.stringify(edition.initial);
  // Création (POST) ou modification (PATCH : nom, e-mail, téléphone, rôle, actif / inactif).
  const enregistrer = async (e) => {
    e.preventDefault(); const { nom, email, telephone, role, mot_de_passe, actif } = edition.f;
    toast(edition.id ? "Enregistrement de l'utilisateur en cours…" : "Création de l'utilisateur en cours…");
    try {
      if (edition.id) await api(`/utilisateurs/${edition.id}`, { methode: "PATCH", corps: { nom, email, telephone: telephone || "", role, actif: actif !== false } });
      else await api("/utilisateurs", { methode: "POST", corps: { nom, email, telephone: telephone || null, role, mot_de_passe } });
      toast(edition.id ? "Utilisateur modifié." : "Utilisateur créé.", "ok"); setEdition(null); charger();
    } catch (err) { toast(err.message, "erreur"); }
  };
  // Suppression : super-administrateur seulement, et seulement sans donnée (sinon le serveur dit d'inactiver).
  const supprimer = async (u) => {
    if (!window.confirm(`Supprimer définitivement ${u.nom} ?`)) return;
    try { await api(`/utilisateurs/${u.id}/definitif`, { methode: "DELETE" }); toast("Utilisateur supprimé.", "ok"); setEdition(null); charger(); }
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
      <Entete titre="Utilisateurs" charger={charger} unite="utilisateur(s)">
        <Bouton nom="ajouter" variante="accent" onClick={() => ouvrir(null)}>Nouvel utilisateur</Bouton></Entete>
      {erreur && <p className="erreur">{erreur}</p>}
      <Tableau lignes={lignes} vide="Aucun utilisateur." colonnes={[
        { titre: "Nom", valeur: (u) => u.nom }, { titre: "E-mail", valeur: (u) => u.email }, { titre: "Téléphone", valeur: (u) => u.telephone },
        { titre: "Rôle", valeur: (u) => ROLES[u.role] }, { titre: "Statut", valeur: (u) => (u.actif === false ? "Inactif" : "Actif") }, { titre: "Actions", action: true, valeur: () => null, rendu: (u) => <span className="actions">
          <BoutonIcone nom="modifier" titre="Modifier l'utilisateur" onClick={() => ouvrir(u)} />
          {u.id !== moi.id && u.actif !== false && <BoutonIcone nom="cle" titre="Mot de passe perdu : générer un mot de passe temporaire" onClick={() => reinitialiser(u)} />}
          {u.id !== moi.id && u.actif !== false && <BoutonIcone nom="supprimer" titre="Désactiver l'utilisateur" variante="danger" onClick={() => retirer(u)} />}</span> }]} />
      {edition && <Fenetre titre={edition.id ? `Modifier ${edition.initial.nom}` : "Nouvel utilisateur"} sousTitre={edition.id ? edition.initial.email : "Administrateur, technicien ou demandeur"}
        icone="utilisateurs" couleur="#7c3aed" large onFermer={() => setEdition(null)} onSubmit={enregistrer}
        pied={<PiedEnregistrer modifie={modifie} onAnnuler={() => setEdition(null)} desactive={!modifie} libelle={edition.id ? "Enregistrer" : "Créer l'utilisateur"}
          extra={moi.role === "super_admin" && edition.id && edition.id !== moi.id && <Bouton nom="supprimer" onClick={() => supprimer({ id: edition.id, nom: edition.initial.nom })}>Supprimer</Bouton>} />}>
        <Section titre="Identité" icone="personne" couleur="#7c3aed">
          <Champ libelle="Nom complet" icone="personne" requis large><input value={edition.f.nom} onChange={maj("nom")} required placeholder={EXEMPLE_NOM} /></Champ>
          <Champ libelle="E-mail" icone="arobase" requis><input type="email" value={edition.f.email} onChange={maj("email")} required placeholder={EXEMPLE_EMAIL} /></Champ>
          <Champ libelle="Téléphone WhatsApp" icone="telephone" aide="Avec ou sans +indicatif."><input value={edition.f.telephone} onChange={maj("telephone")} placeholder="70 00 00 01" /></Champ>
        </Section>
        <Section titre="Accès" icone="verrou" couleur="var(--accent)">
          <Champ libelle="Rôle" icone="bouclier"><select value={edition.f.role} disabled={edition.id === moi.id} onChange={maj("role")}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Champ>
          {edition.id ? <Champ libelle="Statut" icone="etat"><select value={edition.f.actif === false ? "non" : "oui"} disabled={edition.id === moi.id} onChange={(e) => setEdition({ ...edition, f: { ...edition.f, actif: e.target.value === "oui" } })}>
              <option value="oui">Actif</option><option value="non">Inactif (ne peut plus se connecter)</option></select></Champ>
            : <Champ libelle="Mot de passe" icone="cle" requis aide="8 caractères au moins."><ChampMotDePasse valeur={edition.f.mot_de_passe} onChange={(v) => setEdition({ ...edition, f: { ...edition.f, mot_de_passe: v } })} placeholder="Mot de passe" autoComplete="new-password" /></Champ>}
        </Section>
      </Fenetre>}
      {temporaire && <Fenetre titre="Mot de passe temporaire" sousTitre={`${temporaire.nom} · ${temporaire.email}`} icone="cle" couleur="var(--accent)" onFermer={() => setTemporaire(null)}
        pied={<><span className="etat-modif oui">Affiché une seule fois</span><div className="actions"><Bouton nom="copier" onClick={copier}>Copier</Bouton><Bouton nom="ok" variante="accent" onClick={() => setTemporaire(null)}>J'ai transmis le mot de passe</Bouton></div></>}>
        <Section titre="À transmettre à la personne" icone="cle" couleur="var(--accent)" colonnes={1}>
          <p className="cle">{temporaire.mot_de_passe_temporaire}</p>
          <p className="erreur">Notez-le ou copiez-le maintenant : il ne sera plus jamais affiché. La personne devra en choisir un nouveau à sa prochaine connexion.</p>
        </Section>
      </Fenetre>}
    </>
  );
}
