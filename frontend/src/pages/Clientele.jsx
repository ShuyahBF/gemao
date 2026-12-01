import { useState } from "react";
import { api } from "../lib/api.js";
import { useListe } from "../lib/useListe.js";
import { useToast } from "../components/Toasts.jsx";
import Entete from "../components/Entete.jsx";
import { Bouton, BoutonIcone, Pico } from "../components/Pico.jsx";
import Tableau from "../components/Tableau.jsx";
import { Fenetre, PiedEnregistrer, Section, Champ } from "../components/Formulaire.jsx";
import { analyserClientele, MODELE_CSV } from "../lib/importClientele.js";
import { useMoi } from "../App.jsx";

// Liste finie (règle 10) : types de clients finaux d'une entité.
export const TYPES = { entreprise: "Entreprise", sante: "Établissement de santé", laboratoire: "Laboratoire", administration: "Administration", particulier: "Particulier", autre: "Autre" };
const VIERGE = { nom: "", type: "entreprise", adresse: "", ville: "", latitude: "", longitude: "", contact_nom: "", contact_fonction: "", telephone: "", whatsapp: "", email: "", notes: "", actif: true };

// Adresse OpenStreetMap d'un point (ouverte dans un nouvel onglet) : pas de clé d'API, pas de compte.
export const lienCarte = (c) => (c.latitude !== "" && c.latitude != null && c.longitude !== "" && c.longitude != null ? `https://www.openstreetmap.org/?mlat=${c.latitude}&mlon=${c.longitude}#map=16/${c.latitude}/${c.longitude}` : null);

// Fenêtre d'IMPORT EN LOT en trois temps : 1) choisir le fichier CSV, 2) vérifier l'aperçu ligne par ligne, 3) importer.
// Le fichier est lu dans le navigateur ; seules les lignes valides sont envoyées. Résultat détaillé affiché (règle 17).
function Import({ onFermer, onFait }) {
  const toast = useToast();
  const [analyse, setAnalyse] = useState(null);       // résultat de analyserClientele
  const [nomFichier, setNomFichier] = useState("");
  const [majExistants, setMajExistants] = useState(false);
  const [resultat, setResultat] = useState(null);
  const [enCours, setEnCours] = useState(false);
  const choisir = async (e) => {
    const fichier = e.target.files?.[0]; if (!fichier) return;
    setResultat(null); setNomFichier(fichier.name);
    const a = analyserClientele(await fichier.text());
    setAnalyse(a);
    if (a.erreurGlobale) toast(a.erreurGlobale, "erreur"); else toast(`${a.lignes.length} ligne(s) lue(s) : ${a.valides} valide(s).`, "ok");
  };
  const modele = () => {   // fichier modèle (CSV ; avec BOM pour qu'Excel lise bien les accents)
    const url = URL.createObjectURL(new Blob(["\uFEFF" + MODELE_CSV], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = "modele-clientele.csv"; a.click(); URL.revokeObjectURL(url);
  };
  const importer = async () => {
    const lignes = analyse.lignes.filter((l) => !l.erreur).map((l) => l.donnees);
    setEnCours(true); toast(`Import de ${lignes.length} client(s) en cours…`);
    try {
      const r = await api("/clientele/import", { methode: "POST", corps: { lignes, mettre_a_jour: majExistants } });
      setResultat(r); onFait();
      toast(`Import terminé : ${r.crees} créé(s), ${r.mis_a_jour} mis à jour, ${r.rejetes} rejeté(s).`, r.rejetes ? "erreur" : "ok");
    } catch (err) { toast(err.message, "erreur"); }
    setEnCours(false);
  };
  const aImporter = analyse?.valides || 0;
  return (
    <Fenetre titre="Importer des clients" sousTitre="Depuis un fichier CSV (export d'Excel)" icone="televerser" couleur="#2563eb" large onFermer={onFermer}
      pied={<><span className="etat-modif">{analyse ? `${aImporter} ligne(s) prête(s) sur ${analyse.lignes.length}` : "Aucun fichier choisi"}</span>
        <div className="actions"><Bouton nom="fermer" onClick={onFermer}>Fermer</Bouton>
          <Bouton nom="televerser" variante="accent" disabled={!aImporter || enCours || !!resultat} onClick={importer}>Importer {aImporter || ""} client(s)</Bouton></div></>}>
      <Section titre="1. Choisir le fichier" icone="document" couleur="#2563eb" colonnes={1}>
        <p className="aide">Enregistrez votre tableau Excel au format « CSV ». Première ligne = titres : <b>nom</b> (obligatoire), type, adresse, ville, latitude, longitude, contact, fonction, telephone, whatsapp, email, notes. Un modèle prêt à remplir est proposé ci-dessous.</p>
        <div className="actions"><label className="btn accent"><Pico nom="televerser" taille={16} /> {nomFichier || "Choisir un fichier CSV"}<input type="file" accept=".csv,.txt,text/csv" hidden onChange={choisir} /></label>
          <Bouton nom="telecharger" onClick={modele}>Télécharger le modèle</Bouton></div>
      </Section>
      {analyse?.erreurGlobale && <p className="erreur">{analyse.erreurGlobale}</p>}
      {analyse && !analyse.erreurGlobale && <>
        <Section titre="2. Vérifier l'aperçu" icone="voir" couleur="#12805c" colonnes={1}>
          {!!analyse.ignorees.length && <p className="aide">Colonnes non reconnues (ignorées) : {analyse.ignorees.join(", ")}.</p>}
          <label className="case"><input type="checkbox" checked={majExistants} onChange={(e) => setMajExistants(e.target.checked)} /> <span><b>Mettre à jour les clients qui existent déjà</b> (même nom) — sinon ils sont ignorés ; une cellule vide n'efface rien.</span></label>
          <div className="defile-apercu"><table className="tableau"><thead><tr><th>#</th><th>Nom</th><th>Type</th><th>Ville</th><th>Téléphone</th><th>État</th></tr></thead>
            <tbody>{analyse.lignes.slice(0, 200).map((l) => (
              <tr key={l.n}><td className="nombre">{l.n}</td><td>{l.donnees.nom}</td><td>{TYPES[l.donnees.type] || l.donnees.type || "—"}</td><td>{l.donnees.ville || "—"}</td><td>{l.donnees.telephone || "—"}</td>
                <td>{l.erreur ? <span className="badge e-hors_service"><Pico nom="attention" taille={13} /> {l.erreur}</span> : <span className="badge actif-ok"><Pico nom="ok" taille={13} /> Prête</span>}</td></tr>))}</tbody></table></div>
          {analyse.lignes.length > 200 && <p className="aide">Aperçu limité aux 200 premières lignes ; toutes les lignes valides seront importées (500 au plus par fichier).</p>}
        </Section></>}
      {resultat && <Section titre="3. Résultat" icone="ok" couleur="var(--ok)" colonnes={1}>
        <p><b>{resultat.crees}</b> créé(s) · <b>{resultat.mis_a_jour}</b> mis à jour · <b>{resultat.rejetes}</b> rejeté(s)</p>
        {resultat.details.map((d) => <p key={d.ligne} className="aide">Ligne {d.ligne}{d.nom ? ` (${d.nom})` : ""} : {d.raison}</p>)}</Section>}
    </Fenetre>
  );
}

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
      {importer && <Import onFermer={() => setImporter(false)} onFait={charger} />}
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
