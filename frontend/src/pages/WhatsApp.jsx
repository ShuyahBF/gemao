import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { useListe } from "../lib/useListe.js";
import { useToast } from "../components/Toasts.jsx";
import Entete from "../components/Entete.jsx";
import { BoutonIcone, Bouton, Pico } from "../components/Pico.jsx";
import Tableau from "../components/Tableau.jsx";
import { Fenetre, PiedEnregistrer, Section, Champ } from "../components/Formulaire.jsx";
import { TYPES } from "./Clientele.jsx";
import { useMoi } from "../App.jsx";

const STATUTS = { envoye: "Envoyé", remis: "Remis", lu: "Lu", echec: "Échec", sans_cle: "Clé HMAC manquante", non_configure: "Passerelle non configurée", sans_numero: "Sans numéro", recu: "Reçu", desinscrit: "Désinscrit (STOP)", refuse_hors_clientele: "Refusé : numéro hors clientèle" };

export default function WhatsApp({ integre = false }) {
  const { lignes, charger, erreur } = useListe("/whatsapp/messages");
  const moi = useMoi(); const toast = useToast();
  const [destinataire, setDestinataire] = useState("");   // identifiant d'un utilisateur du client, ou « autre » pour saisir un numéro
  const [texte, setTexte] = useState("");
  const [utilisateurs, setUtilisateurs] = useState([]);
  const [clientele, setClientele] = useState([]);
  const [aEnregistrer, setAEnregistrer] = useState(null);   // message reçu d'un numéro inconnu : { msg, f }
  const peutEcrire = ["admin", "technicien", "super_admin"].includes(moi.role);
  useEffect(() => {
    api("/utilisateurs").then((l) => setUtilisateurs(l.filter((u) => u.telephone && u.actif !== false))).catch(() => {});
    api("/clientele").then((l) => setClientele(l.filter((c) => (c.whatsapp || c.telephone) && c.actif !== false))).catch(() => {});
  }, []);
  const enregistrerClient = async (e) => {
    e.preventDefault();
    toast("Enregistrement du client en cours…");
    try { await api(`/whatsapp/messages/${aEnregistrer.msg.id}/enregistrer-client`, { methode: "POST", corps: aEnregistrer.f }); toast("Client enregistré : GeMAO peut maintenant lui répondre.", "ok"); setAEnregistrer(null); charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  const envoyer = async (e) => {
    e.preventDefault();
    // Destinataires : clients de la clientèle ou équipe de l'entité (« c:<id> » / « u:<id> »). Un numéro hors base serait refusé par le serveur.
    const [genre, ident] = destinataire.split(":");
    const numero = genre === "c" ? clientele.find((c) => c.id === ident)?.whatsapp || clientele.find((c) => c.id === ident)?.telephone : utilisateurs.find((u) => u.id === ident)?.telephone;
    if (!numero) { toast("Choisissez un destinataire de votre clientèle ou de votre équipe.", "erreur"); return; }
    toast("Envoi du message WhatsApp en cours…");
    try {
      const r = await api("/whatsapp/test", { methode: "POST", corps: { telephone: numero, texte: texte || undefined } });
      toast(`Résultat : ${STATUTS[r.statut] || r.statut}.`, r.statut === "envoye" ? "ok" : "erreur"); charger();
    } catch (err) { toast(err.message, "erreur"); }
  };
  return (
    <>
      {!integre && <Entete titre="WhatsApp" charger={charger} unite="message(s)" />}
      {integre && <div className="actions"><BoutonIcone nom="actualiser" titre="Actualiser" variante="contour" onClick={async () => { toast("Actualisation de « WhatsApp » en cours…"); try { toast(`WhatsApp : ${await charger()} message(s) relu(s).`, "ok"); } catch (e) { toast(e.message, "erreur"); } }} /></div>}
      <p className="aide">Les messages passent par SAWALI, signés avec la clé HMAC de votre société. <b>Tout numéro peut vous écrire, mais GeMAO n'écrit qu'aux numéros de votre clientèle</b> (et de votre équipe) : un message reçu d'un numéro inconnu est gardé sans réponse ; utilisez « Enregistrer comme client » pour pouvoir lui répondre. Pour signaler une panne : <code>PANNE &lt;code équipement&gt; &lt;description&gt;</code> (un client ne signale que ses équipements).</p>
      {erreur && <p className="erreur">{erreur}</p>}
      {["admin", "super_admin"].includes(moi.role) && <form className="carte" onSubmit={envoyer}>
        <h3><Pico nom="whatsapp" /> Envoyer un message WhatsApp</h3>
        <select value={destinataire} onChange={(e) => setDestinataire(e.target.value)} required>
          <option value="">— Destinataire —</option>
          <optgroup label="Clientèle">{clientele.map((c) => <option key={c.id} value={`c:${c.id}`}>{c.nom} (+{c.whatsapp || c.telephone})</option>)}</optgroup>
          <optgroup label="Équipe">{utilisateurs.map((u) => <option key={u.id} value={`u:${u.id}`}>{u.nom} (+{u.telephone})</option>)}</optgroup></select>
        <textarea placeholder="Votre message (1000 caractères au plus ; vide = message d'essai)" maxLength={1000} value={texte} onChange={(e) => setTexte(e.target.value)} />
        <div className="actions"><Bouton type="submit" variante="primaire" nom="envoyer">Envoyer</Bouton></div></form>}
      <Tableau lignes={lignes} vide="Aucun message." colonnes={[
        { titre: "Date", valeur: (m) => m.le, rendu: (m) => m.le.replace("T", " ").slice(0, 16) }, { titre: "Sens", valeur: (m) => m.sens },
        { titre: "Numéro", valeur: (m) => m.telephone }, { titre: "Client", valeur: (m) => (m.sens === "entrant" ? (m.connu ? m.client_nom : "Inconnu") : ""), rendu: (m) => m.sens !== "entrant" ? "" : m.connu ? m.client_nom : <span className="badge e-hors_service"><Pico nom="attention" taille={13} /> Inconnu</span> }, { titre: "Message", valeur: (m) => m.texte }, { titre: "Statut", valeur: (m) => STATUTS[m.statut] || m.statut },
        ...(peutEcrire ? [{ titre: "Action", action: true, valeur: () => null, rendu: (m) => m.sens === "entrant" && m.connu === false ? <Bouton nom="clientele" onClick={() => setAEnregistrer({ msg: m, f: { nom: "", type: "entreprise", contact_nom: "" } })}>Enregistrer comme client</Bouton> : null }] : [])]} />
      {aEnregistrer && <Fenetre titre="Enregistrer comme client" sousTitre={`Numéro +${aEnregistrer.msg.telephone}`} icone="clientele" couleur="#2563eb" onFermer={() => setAEnregistrer(null)} onSubmit={enregistrerClient}
        pied={<PiedEnregistrer modifie={!!aEnregistrer.f.nom} desactive={!aEnregistrer.f.nom} onAnnuler={() => setAEnregistrer(null)} libelle="Enregistrer le client" />}>
        <Section titre="Qui est-ce ?" icone="clientele" couleur="#2563eb" colonnes={1}>
          <p className="aide">Message reçu : « {aEnregistrer.msg.texte.slice(0, 120)} ». Après l'enregistrement, GeMAO pourra répondre à ce numéro.</p>
          <Champ libelle="Nom du client" icone="clientele" requis><input value={aEnregistrer.f.nom} required minLength={2} maxLength={120} onChange={(e) => setAEnregistrer({ ...aEnregistrer, f: { ...aEnregistrer.f, nom: e.target.value } })} placeholder="Dispensaire Zongo" /></Champ>
          <Champ libelle="Type" icone="categories"><select value={aEnregistrer.f.type} onChange={(e) => setAEnregistrer({ ...aEnregistrer, f: { ...aEnregistrer.f, type: e.target.value } })}>{Object.entries(TYPES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Champ>
          <Champ libelle="Personne à contacter" icone="personne"><input value={aEnregistrer.f.contact_nom} maxLength={120} onChange={(e) => setAEnregistrer({ ...aEnregistrer, f: { ...aEnregistrer.f, contact_nom: e.target.value } })} placeholder="BADINI Awa" /></Champ>
        </Section></Fenetre>}
    </>
  );
}
