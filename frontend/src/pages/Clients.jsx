import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { useListe } from "../lib/useListe.js";
import { useToast } from "../components/Toasts.jsx";
import Entete from "../components/Entete.jsx";
import { BoutonIcone, Bouton } from "../components/Pico.jsx";
import Tableau from "../components/Tableau.jsx";
import { EXEMPLE_EMAIL, EXEMPLE_NOM } from "../lib/exemplesIdentite.js";
import { Fenetre, PiedEnregistrer, Section, Champ } from "../components/Formulaire.jsx";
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
  const VIERGE = { nom: "", pays: "BF", emetteur: "", admin_nom: "", admin_email: "", admin_telephone: "", admin_mot_de_passe: "", cle_hmac: "" };
  const [edition, setEdition] = useState(null);   // { id?, initial, f } ; id absent = création d'un client
  const ouvrir = (c) => { const base = { ...VIERGE, ...Object.fromEntries(Object.entries(c || {}).filter(([k]) => ["nom", "pays", "emetteur"].includes(k)).map(([k, v]) => [k, v ?? ""])) }; setEdition({ id: c?.id, initial: base, f: base }); };
  const maj = (k) => (e) => setEdition({ ...edition, f: { ...edition.f, [k]: e.target.value } });
  const modifie = edition && JSON.stringify(edition.f) !== JSON.stringify(edition.initial);
  const [cle, setCle] = useState(null);   // fenêtre « Raccordement SAWALI » : client + éventuelle clé générée par GeMAO (montrée UNE seule fois)
  const [cleSawali, setCleSawali] = useState("");   // clé générée par SAWALI, collée par l'utilisateur
  // Adresse de retour à saisir dans SAWALI (« URL de retour » de l'émetteur) : propre à chaque client, la clé identifie le client
  const urlRetour = (code) => `${import.meta.env.VITE_API_URL || `${window.location.origin}/api`}/webhooks/sawali/${code}`;
  // Création (POST : client + administrateur + clé) ou modification (PATCH : nom, pays, émetteur).
  const enregistrer = async (e) => {
    e.preventDefault(); const f = edition.f;
    toast(edition.id ? "Enregistrement du client en cours…" : "Création du client en cours…");
    try {
      if (edition.id) { await api(`/clients/${edition.id}`, { methode: "PATCH", corps: { nom: f.nom, pays: f.pays, emetteur: f.emetteur } }); toast("Client modifié.", "ok"); setEdition(null); }
      else { const r = await api("/clients", { methode: "POST", corps: { ...f, admin_telephone: f.admin_telephone || null, emetteur: f.emetteur || null, cle_hmac: f.cle_hmac || null } }); setEdition(null); setCle(r); setCleSawali(""); toast("Client créé.", "ok"); }
      await tout();
    } catch (err) { toast(err.message, "erreur"); }
  };
  const rotation = async (c) => {
    if (!window.confirm(`Remplacer la clé HMAC de ${c.nom} ? L'ancienne cessera de fonctionner immédiatement.`)) return;
    toast("Rotation de la clé en cours…");
    try { setCle(await api(`/clients/${c.id}/rotation-cle`, { methode: "POST" })); setCleSawali(""); await tout(); } catch (err) { toast(err.message, "erreur"); }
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
      <Entete titre="Clients Et Clés HMAC" charger={tout} unite="client(s)">
        <Bouton nom="ajouter" variante="accent" onClick={() => ouvrir(null)}>Nouveau client</Bouton></Entete>
      {erreur && <p className="erreur">{erreur}</p>}
      <div className="ligne-form"><select value={filtrePays} onChange={(e) => setFiltrePays(e.target.value)}>
        <option value="">Tous les pays</option>{pays.filter((p) => lignes.some((c) => c.pays === p.code)).map((p) => <option key={p.code} value={p.code}>{p.nom}</option>)}</select></div>
      <Tableau lignes={lignes.filter((c) => !filtrePays || c.pays === filtrePays)} vide="Aucun client." colonnes={[
        { titre: "Client", valeur: (c) => c.nom }, { titre: "Pays", valeur: (c) => pays.find((p) => p.code === c.pays)?.nom ?? c.pays }, { titre: "Devise", valeur: (c) => c.devise }, { titre: "Code", valeur: (c) => c.code }, { titre: "Émetteur SAWALI", valeur: (c) => c.emetteur },
        { titre: "Empreinte clé", valeur: (c) => c.cle_hmac_empreinte, rendu: (c) => c.cle_hmac_empreinte ? `…${c.cle_hmac_empreinte}` : "—" },
        { titre: "Actif", valeur: (c) => (c.actif ? "Oui" : "Non") }, { titre: "WhatsApp", valeur: (c) => (c.wa_actif ? "Oui" : "Non") },
        { titre: "Actions", action: true, valeur: () => null, rendu: (c) => <span className="actions">
          <BoutonIcone nom="modifier" titre="Modifier le client" onClick={() => ouvrir(c)} />
          <BoutonIcone nom="lien" titre="Raccordement SAWALI (code, URL de retour, clé)" variante="accent" onClick={() => { setCle({ ...c, nom: c.nom }); setCleSawali(""); }} />
          <BoutonIcone nom="cle" titre="Générer une nouvelle clé HMAC (remplace l'ancienne)" onClick={() => rotation(c)} /><BoutonIcone nom={c.actif ? "pause" : "demarrer"} titre={c.actif ? "Suspendre le client" : "Réactiver le client"} variante={c.actif ? "" : "accent"} onClick={() => basculer(c, "actif")} />
          <BoutonIcone nom="whatsapp" titre={c.wa_actif ? "Couper WhatsApp pour ce client" : "Activer WhatsApp pour ce client"} variante={c.wa_actif ? "" : "danger"} onClick={() => basculer(c, "wa_actif")} /></span> }]} />
      {edition && <Fenetre titre={edition.id ? `Modifier ${edition.initial.nom}` : "Nouveau client"} sousTitre={edition.id ? "Nom, pays et émetteur SAWALI" : "Société, administrateur et raccordement WhatsApp"}
        icone="clients" couleur="#2563eb" large onFermer={() => setEdition(null)} onSubmit={enregistrer}
        pied={<PiedEnregistrer modifie={modifie} onAnnuler={() => setEdition(null)} desactive={!modifie} libelle={edition.id ? "Enregistrer" : "Créer le client"}
          extra={edition.id && <Bouton nom="supprimer" onClick={() => supprimerClient({ id: edition.id, nom: edition.initial.nom })}>Supprimer</Bouton>} />}>
        <Section titre="Société" icone="clients" couleur="#2563eb">
          <Champ libelle="Nom du client" icone="clients" requis large><input value={edition.f.nom} minLength={2} required onChange={maj("nom")} placeholder="Alpha" /></Champ>
          <Champ libelle="Pays" icone="monde" aide="Indicatif, devise et fuseau horaire."><select value={edition.f.pays} onChange={maj("pays")}>{pays.map((p) => <option key={p.code} value={p.code}>{p.nom} (+{p.indicatif}, {p.symbole})</option>)}</select></Champ>
          <Champ libelle="Code émetteur SAWALI" icone="lien" requis={!!edition.id} aide={edition.id ? undefined : "Vide : gemao-<client>."}><input value={edition.f.emetteur} required={!!edition.id} onChange={maj("emetteur")} placeholder="gemao-alpha" /></Champ>
        </Section>
        {!edition.id && <>
          <Section titre="Administrateur du client" icone="utilisateurs" couleur="#7c3aed">
            <Champ libelle="Nom complet" icone="personne" requis large><input value={edition.f.admin_nom} required onChange={maj("admin_nom")} placeholder={EXEMPLE_NOM} /></Champ>
            <Champ libelle="E-mail" icone="arobase" requis><input type="email" value={edition.f.admin_email} required onChange={maj("admin_email")} placeholder={EXEMPLE_EMAIL} /></Champ>
            <Champ libelle="Téléphone WhatsApp" icone="telephone"><input value={edition.f.admin_telephone} onChange={maj("admin_telephone")} placeholder="70 00 00 01" /></Champ>
            <Champ libelle="Mot de passe" icone="cle" requis large aide="8 caractères au moins."><ChampMotDePasse valeur={edition.f.admin_mot_de_passe} onChange={(v) => setEdition({ ...edition, f: { ...edition.f, admin_mot_de_passe: v } })} placeholder="Mot de passe de l'administrateur" autoComplete="new-password" /></Champ>
          </Section>
          <Section titre="Clé HMAC (facultatif)" icone="cle" couleur="var(--accent)" colonnes={1}>
            <Champ libelle="Clé générée par SAWALI" icone="cle" aide="Vide : GeMAO en génère une, ou collez celle de SAWALI plus tard (Raccordement SAWALI)."><ChampMotDePasse valeur={edition.f.cle_hmac} onChange={(v) => setEdition({ ...edition, f: { ...edition.f, cle_hmac: v } })} placeholder="Clé SAWALI" autoComplete="off" required={false} /></Champ>
          </Section></>}
      </Fenetre>}
      {cle && <Fenetre large titre={`Raccordement SAWALI — ${cle.nom}`} sousTitre="Code, URL de retour et clé de l'émetteur" icone="lien" couleur="#12805c" onFermer={() => setCle(null)} onSubmit={enregistrerCle}
        pied={<><span className="etat-modif oui">{cle.cle_hmac ? "Clé GeMAO affichée une seule fois" : "Collez la clé générée par SAWALI"}</span><div className="actions"><Bouton nom="fermer" onClick={() => setCle(null)}>Fermer</Bouton><Bouton type="submit" variante="accent" nom="enregistrer">Enregistrer la clé</Bouton></div></>}>
        <Section titre="1. Dans SAWALI : créer l'émetteur" icone="lien" couleur="#2563eb" colonnes={1}>
          <p style={{ margin: 0 }}>Transmission WA Universelle → Émetteurs, avec :</p>
          <p style={{ margin: 0 }}>Code : <code>{cle.emetteur}</code></p>
          <p style={{ margin: 0 }}>URL de retour : <code className="cle">{urlRetour(cle.code)}</code> <BoutonIcone nom="copier" titre="Copier l'URL de retour" onClick={() => copier(urlRetour(cle.code), "URL de retour")} /></p>
          {cle.cle_hmac && <><p className="aide" style={{ margin: 0 }}>Clé générée par GeMAO (à utiliser seulement si SAWALI vous laisse saisir la clé) :</p>
            <p className="cle">{cle.cle_hmac}</p><p className="erreur">{cle.avertissement}</p><Bouton nom="copier" onClick={() => copier(cle.cle_hmac, "Clé")}>Copier la clé</Bouton></>}
        </Section>
        <Section titre="2. Coller la clé générée par SAWALI" icone="cle" couleur="var(--accent)" colonnes={1}>
          <Champ libelle="Clé HMAC de l'émetteur" icone="cle" requis><ChampMotDePasse valeur={cleSawali} onChange={setCleSawali} placeholder="Clé générée par SAWALI" autoComplete="off" /></Champ>
        </Section>
      </Fenetre>}
    </>
  );
}
