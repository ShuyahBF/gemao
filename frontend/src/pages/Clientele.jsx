import { useState } from "react";
import { api } from "../lib/api.js";
import { useListe } from "../lib/useListe.js";
import { useToast } from "../components/Toasts.jsx";
import Entete from "../components/Entete.jsx";
import { Bouton, BoutonIcone, Pico } from "../components/Pico.jsx";
import Tableau from "../components/Tableau.jsx";
import { Fenetre, PiedEnregistrer, Section, Champ } from "../components/Formulaire.jsx";
import { analyserClientele, MODELE_CSV } from "../lib/importClientele.js";
import ImportCsv from "../components/ImportCsv.jsx";
import { useMoi } from "../App.jsx";

// Liste finie (règle 10) : types de clients finaux d'une entité.
export const TYPES = { entreprise: "Entreprise", sante: "Établissement de santé", laboratoire: "Laboratoire", administration: "Administration", particulier: "Particulier", autre: "Autre" };
const VIERGE = { nom: "", type: "entreprise", adresse: "", ville: "", latitude: "", longitude: "", contact_nom: "", contact_fonction: "", telephone: "", whatsapp: "", email: "", notes: "", actif: true };

// Adresse OpenStreetMap d'un point (ouverte dans un nouvel onglet) : pas de clé d'API, pas de compte.
export const lienCarte = (c) => (c.latitude !== "" && c.latitude != null && c.longitude !== "" && c.longitude != null ? `https://www.openstreetmap.org/?mlat=${c.latitude}&mlon=${c.longitude}#map=16/${c.latitude}/${c.longitude}` : null);

// CLIENTÈLE de l'entité : ses clients finaux (nom, adresse, géolocalisation, contact, téléphone, WhatsApp…), chacun avec ses équipements.
export default function Clientele() {
  const { lignes, charger, erreur } = useListe("/clientele");
  const toast = useToast(); const moi = useMoi();
  const peutEcrire = moi.role === "admin" || moi.role === "technicien" || moi.role === "super_admin";
  const [edition, setEdition] = useState(null);       // { id?, initial, f }
  const [importer, setImporter] = useState(false);    // fenêtre d'import en lot
  const ouvrir = (c) => { const base = { ...VIERGE, ...Object.fromEntries(Object.entries(c || {}).filter(([k]) => k in VIERGE).map(([k, v]) => [k, v ?? ""])) }; setEdition({ id: c?.id, initial: base, f: base }); };
  const maj = (k) => (e) => setEdition({ ...edition, f: { ...edition.f, [k]: e.target.value } });
  const modifie = edition && JSON.stringify(edition.f) !== JSON.stringify(edition.initial);
  // Géolocalisation : position actuelle de l'appareil (le technicien est sur le site du client) ; refusée = message clair, saisie manuelle possible.
  const positionner = () => {
    if (!navigator.geolocation) { toast("Ce navigateur ne sait pas donner la position.", "erreur"); return; }
    toast("Recherche de la position en cours…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setEdition((e) => ({ ...e, f: { ...e.f, latitude: p.coords.latitude.toFixed(6), longitude: p.coords.longitude.toFixed(6) } })); toast("Position relevée : vérifiez-la puis enregistrez.", "ok"); },
      () => toast("Position refusée ou indisponible : saisissez la latitude et la longitude.", "erreur"), { enableHighAccuracy: true, timeout: 15000 });
  };
  const enregistrer = async (e) => {
    e.preventDefault();
    const { f } = edition;
    const corps = { ...f, latitude: f.latitude === "" ? null : Number(f.latitude), longitude: f.longitude === "" ? null : Number(f.longitude), actif: f.actif !== false };
    toast(edition.id ? "Enregistrement du client en cours…" : "Création du client en cours…");
    try {
      if (edition.id) await api(`/clientele/${edition.id}`, { methode: "PATCH", corps }); else await api("/clientele", { methode: "POST", corps });
      toast(edition.id ? "Client modifié." : "Client créé.", "ok"); setEdition(null); charger();
    } catch (err) { toast(err.message, "erreur"); }
  };
  const carte = (c) => lienCarte(c);
  return (
    <>
      <Entete titre="Clientèle" charger={charger} unite="client(s)">
        {peutEcrire && <Bouton nom="televerser" onClick={() => setImporter(true)}>Importer</Bouton>}
        {peutEcrire && <Bouton nom="ajouter" variante="accent" onClick={() => ouvrir(null)}>Nouveau client</Bouton>}</Entete>
      {importer && <ImportCsv titre="Importer des clients" url="/clientele/import" analyser={analyserClientele} modele={MODELE_CSV} fichierModele="modele-clientele.csv" unite="client(s)"
        aide={<>Première ligne = titres : <b>nom</b> (obligatoire), type, adresse, ville, latitude, longitude, contact, fonction, telephone, whatsapp, email, notes.</>}
        colonnes={[["Nom", (d) => d.nom], ["Type", (d) => TYPES[d.type] || d.type], ["Ville", (d) => d.ville], ["Téléphone", (d) => d.telephone]]}
        existants="clients" onFermer={() => setImporter(false)} onFait={charger} />}
      {erreur && <p className="erreur">{erreur}</p>}
      <Tableau lignes={lignes} vide="Aucun client : ajoutez les établissements dont vous entretenez les équipements." onClic={peutEcrire ? ouvrir : undefined} colonnes={[
        { titre: "Client", valeur: (c) => c.nom, rendu: (c) => <b className="ref">{c.nom}</b> }, { titre: "Type", valeur: (c) => TYPES[c.type] },
        { titre: "Ville", valeur: (c) => c.ville }, { titre: "Contact", valeur: (c) => c.contact_nom },
        { titre: "Téléphone", valeur: (c) => c.telephone, rendu: (c) => c.telephone ? <a href={`tel:+${c.telephone}`} onClick={(x) => x.stopPropagation()}>+{c.telephone}</a> : "—" },
        { titre: "WhatsApp", valeur: (c) => c.whatsapp, rendu: (c) => c.whatsapp ? <a href={`https://wa.me/${c.whatsapp}`} target="_blank" rel="noreferrer" onClick={(x) => x.stopPropagation()}>+{c.whatsapp}</a> : "—" },
        { titre: "Équipements", valeur: (c) => c.nb_equipements, nombre: true },
        { titre: "Carte", action: true, valeur: () => null, rendu: (c) => carte(c) ? <a className="bi" href={carte(c)} target="_blank" rel="noreferrer" title="Voir sur la carte" aria-label="Voir sur la carte" onClick={(x) => x.stopPropagation()}><Pico nom="carte" /></a> : "—" },
        { titre: "Statut", valeur: (c) => (c.actif === false ? "Inactif" : "Actif"), rendu: (c) => <span className={`badge ${c.actif === false ? "inactif" : "actif-ok"}`}>{c.actif === false ? "Inactif" : "Actif"}</span> },
        ...(peutEcrire ? [{ titre: "Modifier", action: true, valeur: () => null, rendu: (c) => <BoutonIcone nom="modifier" titre="Modifier le client" onClick={(x) => { x.stopPropagation(); ouvrir(c); }} /> }] : [])]} />
      {edition && <Fenetre titre={edition.id ? "Modifier le client" : "Nouveau client"} sousTitre={edition.id ? edition.initial.nom : "Un client final dont vous entretenez les équipements"}
        icone="clientele" couleur="#2563eb" large onFermer={() => setEdition(null)} onSubmit={enregistrer}
        pied={<PiedEnregistrer modifie={modifie} onAnnuler={() => setEdition(null)} desactive={!modifie} libelle={edition.id ? "Enregistrer" : "Créer le client"} />}>
        <Section titre="Identité" icone="clientele" couleur="#2563eb">
          <Champ libelle="Nom du client" icone="clientele" requis large><input value={edition.f.nom} required minLength={2} maxLength={120} onChange={maj("nom")} placeholder="Clinique Wend Panga" /></Champ>
          <Champ libelle="Type" icone="categories"><select value={edition.f.type} onChange={maj("type")}>{Object.entries(TYPES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Champ>
          {edition.id && <label className="case"><input type="checkbox" checked={edition.f.actif !== false} onChange={(e) => setEdition({ ...edition, f: { ...edition.f, actif: e.target.checked } })} /> <span><b>Client actif</b></span></label>}
        </Section>
        <Section titre="Adresse et géolocalisation" icone="lieu" couleur="#12805c">
          <Champ libelle="Adresse" icone="lieu" large><input value={edition.f.adresse} maxLength={300} onChange={maj("adresse")} placeholder="Avenue Kwame N'Krumah, secteur 4" /></Champ>
          <Champ libelle="Ville" icone="lieu"><input value={edition.f.ville} maxLength={80} onChange={maj("ville")} placeholder="Ouagadougou" /></Champ>
          <span />
          <Champ libelle="Latitude" icone="cible" aide="Degrés décimaux, de -90 à 90."><input type="number" step="any" min="-90" max="90" value={edition.f.latitude} onChange={maj("latitude")} placeholder="12.371400" /></Champ>
          <Champ libelle="Longitude" icone="cible" aide="Degrés décimaux, de -180 à 180."><input type="number" step="any" min="-180" max="180" value={edition.f.longitude} onChange={maj("longitude")} placeholder="-1.519700" /></Champ>
          <div className="large actions"><Bouton nom="cible" onClick={positionner}>Utiliser ma position</Bouton>
            {lienCarte(edition.f) && <a className="btn" href={lienCarte(edition.f)} target="_blank" rel="noreferrer"><Pico nom="carte" taille={16} /> Voir sur la carte</a>}</div>
        </Section>
        <Section titre="Contact" icone="personne" couleur="var(--accent)">
          <Champ libelle="Personne à contacter" icone="personne"><input value={edition.f.contact_nom} maxLength={120} onChange={maj("contact_nom")} placeholder="BADINI Awa" /></Champ>
          <Champ libelle="Fonction" icone="note"><input value={edition.f.contact_fonction} maxLength={80} onChange={maj("contact_fonction")} placeholder="Responsable technique" /></Champ>
          <Champ libelle="Téléphone" icone="telephone" aide="Format du pays de l'entité ; l'indicatif est ajouté tout seul."><input value={edition.f.telephone} maxLength={30} onChange={maj("telephone")} placeholder="70 11 22 33" /></Champ>
          <Champ libelle="WhatsApp" icone="envoyer"><input value={edition.f.whatsapp} maxLength={30} onChange={maj("whatsapp")} placeholder="70 11 22 33" /></Champ>
          <Champ libelle="E-mail" icone="arobase" large><input type="email" value={edition.f.email} maxLength={120} onChange={maj("email")} placeholder="awa.badini@gmail.com" /></Champ>
          <Champ libelle="Notes" icone="note" large><textarea rows={3} maxLength={2000} value={edition.f.notes} onChange={maj("notes")} placeholder="Horaires d'accès, consignes de sécurité…" /></Champ>
        </Section>
      </Fenetre>}
    </>
  );
}
