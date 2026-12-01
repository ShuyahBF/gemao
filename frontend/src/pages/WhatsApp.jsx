import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { useListe } from "../lib/useListe.js";
import { useToast } from "../components/Toasts.jsx";
import Entete from "../components/Entete.jsx";
import { BoutonIcone, Bouton, Pico } from "../components/Pico.jsx";
import Tableau from "../components/Tableau.jsx";
import { useMoi } from "../App.jsx";

const STATUTS = { envoye: "Envoyé", remis: "Remis", lu: "Lu", echec: "Échec", sans_cle: "Clé HMAC manquante", non_configure: "Passerelle non configurée", sans_numero: "Sans numéro", recu: "Reçu", desinscrit: "Désinscrit (STOP)" };

export default function WhatsApp({ integre = false }) {
  const { lignes, charger, erreur } = useListe("/whatsapp/messages");
  const moi = useMoi(); const toast = useToast();
  const [tel, setTel] = useState("");
  const [destinataire, setDestinataire] = useState("");   // identifiant d'un utilisateur du client, ou « autre » pour saisir un numéro
  const [texte, setTexte] = useState("");
  const [utilisateurs, setUtilisateurs] = useState([]);
  useEffect(() => { api("/utilisateurs").then((l) => setUtilisateurs(l.filter((u) => u.telephone && u.actif !== false))).catch(() => {}); }, []);
  const envoyer = async (e) => {
    e.preventDefault();
    const numero = destinataire === "autre" ? tel : utilisateurs.find((u) => u.id === destinataire)?.telephone;
    if (!numero) { toast("Choisissez un destinataire (ou saisissez un numéro).", "erreur"); return; }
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
      <p className="aide">Les messages passent par SAWALI, signés avec la clé HMAC de votre société (clé générée par SAWALI pour votre émetteur). Pour signaler une panne, un utilisateur enregistré envoie en réponse à un message de GeMAO (dans les 72 h) : <code>PANNE &lt;code équipement&gt; &lt;description&gt;</code>.</p>
      {erreur && <p className="erreur">{erreur}</p>}
      {["admin", "super_admin"].includes(moi.role) && <form className="carte" onSubmit={envoyer}>
        <h3><Pico nom="whatsapp" /> Envoyer un message WhatsApp</h3>
        <select value={destinataire} onChange={(e) => setDestinataire(e.target.value)} required>
          <option value="">— Destinataire —</option>
          {utilisateurs.map((u) => <option key={u.id} value={u.id}>{u.nom} (+{u.telephone})</option>)}
          <option value="autre">Autre numéro…</option></select>
        {destinataire === "autre" && <input placeholder="Numéro (avec ou sans +indicatif du pays)" value={tel} onChange={(e) => setTel(e.target.value)} required />}
        <textarea placeholder="Votre message (1000 caractères au plus ; vide = message d'essai)" maxLength={1000} value={texte} onChange={(e) => setTexte(e.target.value)} />
        <div className="actions"><Bouton type="submit" variante="primaire" nom="envoyer">Envoyer</Bouton></div></form>}
      <Tableau lignes={lignes} vide="Aucun message." colonnes={[
        { titre: "Date", valeur: (m) => m.le, rendu: (m) => m.le.replace("T", " ").slice(0, 16) }, { titre: "Sens", valeur: (m) => m.sens },
        { titre: "Numéro", valeur: (m) => m.telephone }, { titre: "Message", valeur: (m) => m.texte }, { titre: "Statut", valeur: (m) => STATUTS[m.statut] || m.statut }]} />
    </>
  );
}
