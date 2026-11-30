import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { useListe } from "../lib/useListe.js";
import { useToast } from "../components/Toasts.jsx";
import Entete from "../components/Entete.jsx";
import { BoutonIcone, Bouton, Pico } from "../components/Pico.jsx";
import Tableau from "../components/Tableau.jsx";
import { EXEMPLE_EMAIL, EXEMPLE_NOM } from "../lib/exemplesIdentite.js";
import Modal from "../components/Modal.jsx";
import { useMoi } from "../App.jsx";
import ChampMotDePasse from "../components/ChampMotDePasse.jsx";

export default function Clients() {
  const { lignes, charger, erreur } = useListe("/clients");
  const toast = useToast();
  const { rechargerClients } = useMoi();
  // Relit le tableau ET le menu des clients de la barre latérale
  const tout = async () => { const n = await charger(); await rechargerClients(); return n; };
  const [pays, setPays] = useState([]);        // catalogue des pays (liste déroulante)
  const [filtrePays, setFiltrePays] = useState("");
  useEffect(() => { api("/pays").then(setPays).catch(() => {}); }, []);
  const vierge = { nom: "", pays: "BF", admin_nom: "", admin_email: "", admin_mot_de_passe: "", admin_telephone: "", emetteur: "", cle_hmac: "" };
  const [f, setF] = useState(vierge);
  const [cle, setCle] = useState(null);   // fenêtre « Raccordement SAWALI » : client + éventuelle clé générée par GeMAO (montrée UNE seule fois)
  const [cleSawali, setCleSawali] = useState("");   // clé générée par SAWALI, collée par l'utilisateur
  // Adresse de retour à saisir dans SAWALI (« URL de retour » de l'émetteur) : propre à chaque client, la clé identifie le client
  const urlRetour = (code) => `${import.meta.env.VITE_API_URL || `${window.location.origin}/api`}/webhooks/sawali/${code}`;
  const creer = async (e) => {
    e.preventDefault();
    try { const r = await api("/clients", { methode: "POST", corps: { ...f, admin_telephone: f.admin_telephone || null, emetteur: f.emetteur || null, cle_hmac: f.cle_hmac || null } }); setCle(r); setCleSawali(""); setF(vierge); await tout(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  const rotation = async (c) => {
    if (!window.confirm(`Remplacer la clé HMAC de ${c.nom} ? L'ancienne cessera de fonctionner immédiatement.`)) return;
    toast("Rotation de la clé en cours…");
    try { setCle(await api(`/clients/${c.id}/rotation-cle`, { methode: "POST" })); setCleSawali(""); await tout(); } catch (err) { toast(err.message, "erreur"); }
  };
  const [edition, setEdition] = useState(null);   // client en cours de modification (nom, pays, émetteur)
  const enregistrerClient = async (e) => {
    e.preventDefault(); const { id, nom, pays: pa, emetteur } = edition;
    try { await api(`/clients/${id}`, { methode: "PATCH", corps: { nom, pays: pa, emetteur } }); toast("Client modifié.", "ok"); setEdition(null); await tout(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  // Suppression (super-administrateur) : refusée par le serveur si le client a des données ; on le suspend alors.
  const supprimerClient = async (c) => {
    if (!window.confirm(`Supprimer définitivement le client « ${c.nom} » ?`)) return;
    try { await api(`/clients/${c.id}`, { methode: "DELETE" }); toast("Client supprimé.", "ok"); setEdition(null); await tout(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  const basculer = async (c, champ) => { try { await api(`/clients/${c.id}`, { methode: "PATCH", corps: { [champ]: !c[champ] } }); await tout(); } catch (err) { toast(err.message, "erreur"); } };
  const copier = async (texte, quoi = "Texte") => { try { await navigator.clipboard.writeText(texte); toast(`${quoi} copié.`, "ok"); } catch { toast("Copie impossible : sélectionnez le texte à la main.", "erreur"); } };
  // Enregistre la clé GÉNÉRÉE PAR SAWALI pour l'émetteur de ce client
  const enregistrerCle = async (e) => {
    e.preventDefault(); toast("Enregistrement de la clé SAWALI en cours…");
    try { await api(`/clients/${cle.id}/cle-hmac`, { methode: "PUT", corps: { cle: cleSawali } }); toast("Clé SAWALI enregistrée : WhatsApp prêt pour ce client.", "ok"); setCle(null); setCleSawali(""); await tout(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  return (
    <>
      <Entete titre="Clients Et Clés HMAC" charger={tout} unite="client(s)" />
      {erreur && <p className="erreur">{erreur}</p>}
      <form className="ligne-form" onSubmit={creer}>
        <input placeholder="Nom du client (Alpha)" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} required />
        <select value={f.pays} onChange={(e) => setF({ ...f, pays: e.target.value })} title="Pays du client : indicatif, devise et fuseau">
          {pays.map((p) => <option key={p.code} value={p.code}>🌍 {p.nom} (+{p.indicatif}, {p.symbole})</option>)}</select>
        <input placeholder={`Administrateur : ${EXEMPLE_NOM}`} value={f.admin_nom} onChange={(e) => setF({ ...f, admin_nom: e.target.value })} required />
        <input type="email" placeholder={EXEMPLE_EMAIL} value={f.admin_email} onChange={(e) => setF({ ...f, admin_email: e.target.value })} required />
        <input placeholder="Téléphone WhatsApp" value={f.admin_telephone} onChange={(e) => setF({ ...f, admin_telephone: e.target.value })} />
        <ChampMotDePasse valeur={f.admin_mot_de_passe} onChange={(v) => setF({ ...f, admin_mot_de_passe: v })} placeholder="Mot de passe de l'admin (8 car. min.)" autoComplete="new-password" />
        <input placeholder="Code émetteur SAWALI (facultatif, sinon gemao-<client>)" value={f.emetteur} onChange={(e) => setF({ ...f, emetteur: e.target.value })} />
        <ChampMotDePasse valeur={f.cle_hmac} onChange={(v) => setF({ ...f, cle_hmac: v })} placeholder="Clé générée par SAWALI (facultatif)" autoComplete="off" required={false} />
        <BoutonIcone type="submit" nom="ajouter" titre="Créer le client" variante="primaire" />
      </form>
      <div className="ligne-form"><select value={filtrePays} onChange={(e) => setFiltrePays(e.target.value)}>
        <option value="">Tous les pays</option>{pays.filter((p) => lignes.some((c) => c.pays === p.code)).map((p) => <option key={p.code} value={p.code}>{p.nom}</option>)}</select></div>
      <Tableau lignes={lignes.filter((c) => !filtrePays || c.pays === filtrePays)} vide="Aucun client." colonnes={[
        { titre: "Client", valeur: (c) => c.nom }, { titre: "Pays", valeur: (c) => pays.find((p) => p.code === c.pays)?.nom ?? c.pays }, { titre: "Devise", valeur: (c) => c.devise }, { titre: "Code", valeur: (c) => c.code }, { titre: "Émetteur SAWALI", valeur: (c) => c.emetteur },
        { titre: "Empreinte clé", valeur: (c) => c.cle_hmac_empreinte, rendu: (c) => c.cle_hmac_empreinte ? `…${c.cle_hmac_empreinte}` : "—" },
        { titre: "Actif", valeur: (c) => (c.actif ? "Oui" : "Non") }, { titre: "WhatsApp", valeur: (c) => (c.wa_actif ? "Oui" : "Non") },
        { titre: "Actions", action: true, valeur: () => null, rendu: (c) => <span className="actions">
          <BoutonIcone nom="modifier" titre="Modifier le client" onClick={() => setEdition({ ...c })} />
          <BoutonIcone nom="lien" titre="Raccordement SAWALI (code, URL de retour, clé)" variante="accent" onClick={() => { setCle({ ...c, nom: c.nom }); setCleSawali(""); }} />
          <BoutonIcone nom="cle" titre="Générer une nouvelle clé HMAC (remplace l'ancienne)" onClick={() => rotation(c)} /><BoutonIcone nom={c.actif ? "pause" : "demarrer"} titre={c.actif ? "Suspendre le client" : "Réactiver le client"} variante={c.actif ? "" : "accent"} onClick={() => basculer(c, "actif")} />
          <BoutonIcone nom="whatsapp" titre={c.wa_actif ? "Couper WhatsApp pour ce client" : "Activer WhatsApp pour ce client"} variante={c.wa_actif ? "" : "danger"} onClick={() => basculer(c, "wa_actif")} /></span> }]} />
      {edition && <Modal onFermer={() => setEdition(null)}><form className="carte" onSubmit={enregistrerClient}>
        <h3>Modifier le client</h3>
        <label>Nom<input value={edition.nom} minLength={2} required onChange={(e) => setEdition({ ...edition, nom: e.target.value })} /></label>
        <label>Pays<select value={edition.pays} onChange={(e) => setEdition({ ...edition, pays: e.target.value })}>{pays.map((p) => <option key={p.code} value={p.code}>{p.nom} (+{p.indicatif}, {p.symbole})</option>)}</select></label>
        <label>Émetteur SAWALI<input value={edition.emetteur || ""} required onChange={(e) => setEdition({ ...edition, emetteur: e.target.value })} /></label>
        <p className="aide">Suspendre le client : bouton pause du tableau. La suppression n'est possible que sans aucune donnée.</p>
        <div className="actions"><Bouton type="submit" variante="primaire" nom="enregistrer">Enregistrer</Bouton><Bouton nom="supprimer" onClick={() => supprimerClient(edition)}>Supprimer</Bouton></div>
      </form></Modal>}
      {cle && <Modal large onFermer={() => setCle(null)}><form className="carte" onSubmit={enregistrerCle}>
        <h3><Pico nom="lien" /> Raccordement SAWALI — {cle.nom}</h3>
        <p><b>1.</b> Dans SAWALI (Transmission WA Universelle → Émetteurs), créez l'émetteur avec :</p>
        <p>Code : <code>{cle.emetteur}</code></p>
        <p>URL de retour : <code className="cle">{urlRetour(cle.code)}</code> <BoutonIcone nom="copier" titre="Copier l'URL de retour" onClick={() => copier(urlRetour(cle.code), "URL de retour")} /></p>
        {cle.cle_hmac && <>
          <p className="aide">Clé générée par GeMAO (à utiliser seulement si SAWALI vous laisse saisir la clé) :</p>
          <p className="cle">{cle.cle_hmac}</p><p className="erreur">{cle.avertissement}</p>
          <Bouton nom="copier" onClick={() => copier(cle.cle_hmac, "Clé")}>Copier la clé</Bouton></>}
        <p><b>2.</b> SAWALI génère la clé de l'émetteur : copiez-la et collez-la ici.</p>
        <ChampMotDePasse valeur={cleSawali} onChange={setCleSawali} placeholder="Clé générée par SAWALI" autoComplete="off" />
        <div className="actions"><Bouton type="submit" variante="primaire" nom="enregistrer">Enregistrer la clé</Bouton><Bouton onClick={() => setCle(null)}>Fermer</Bouton></div>
      </form></Modal>}
    </>
  );
}
