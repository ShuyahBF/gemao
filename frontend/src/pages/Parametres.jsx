import { useEffect, useState } from "react";
import { api, session } from "../lib/api.js";
import { useToast } from "../components/Toasts.jsx";
import Entete from "../components/Entete.jsx";
import Tableau from "../components/Tableau.jsx";
import Version from "../components/Version.jsx";
import { BoutonIcone, Bouton, Pico } from "../components/Pico.jsx";
import { useMoi } from "../App.jsx";
import WhatsApp from "./WhatsApp.jsx";
import DonneesDemo from "../components/DonneesDemo.jsx";

// Page Paramètres : rubriques dépliables ; chaque carte « Nouveautés » ouvre la rubrique où se règle la nouveauté (règle 5).
export default function Parametres() {
  const [nv, setNv] = useState(null);
  const [perf, setPerf] = useState([]);
  const [pays, setPays] = useState([]);
  const [domaine, setDomaine] = useState("");           // domaine des clés d'accès (super-administrateur) ; vide = désactivées
  const [domaineActif, setDomaineActif] = useState(null);
  const [ouverte, setOuverte] = useState("Version Et Nouveautés");
  const moi = useMoi(); const toast = useToast();
  const superAdmin = moi.role === "super_admin";
  const charger = async () => {
    const [n, p, c, e] = await Promise.all([api("/nouveautes"), api("/performances"), api("/pays"), api("/auth/passkey/etat")]);
    setNv(n); setPerf(p); setPays(c); setDomaineActif(e.domaine); setDomaine(e.domaine || "");
    return n.cartes.length + p.length + c.length;
  };
  useEffect(() => { charger().catch((e) => toast(e.message, "erreur")); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const enregistrerDomaine = async (e) => {
    e.preventDefault();
    toast("Enregistrement du domaine en cours…");
    try { const r = await api("/parametres/domaine-webauthn", { methode: "PUT", corps: { domaine } }); setDomaineActif(r.domaine); setDomaine(r.domaine || "");
      toast(r.domaine ? `Clés d'accès activées pour ${r.domaine}.` : "Clés d'accès désactivées.", "ok"); }
    catch (err) { toast(err.message, "erreur"); }
  };
  const rubrique = (titre, icone, contenu) => (
    <section className="rubrique" id={titre}>
      <button className="rubrique-titre" onClick={() => setOuverte(ouverte === titre ? "" : titre)}>
        <Pico nom={icone} /> <span style={{ flex: 1 }}>{titre}</span><Pico nom="bas" style={{ transform: ouverte === titre ? "rotate(180deg)" : "none", transition: "transform .2s" }} /></button>
      {ouverte === titre && <div className="rubrique-corps">{contenu}</div>}
    </section>);
  return (
    <>
      <Entete titre="Paramètres" charger={charger} unite="ligne(s)" />
      {rubrique("Version Et Nouveautés", "liste", <>
        <p><Version complet /></p>
        <div className="cartes-nouveautes">{nv?.cartes.map((c) => (
          <div className="carte-nv" key={c.lot}>
            <b>Lot {c.lot} — {c.titre}</b><p>{c.description}</p><small className="aide">{c.date}</small>
            <div><Bouton nom="parametres" onClick={() => { setOuverte(c.rubrique); document.getElementById(c.rubrique)?.scrollIntoView(); }}>Ouvrir « {c.rubrique} »</Bouton></div>
          </div>))}</div></>)}
      {rubrique("WhatsApp Et Clés HMAC", "whatsapp", moi.role === "super_admin" && !session.client() ? <p className="aide">Choisissez d'abord un client dans le menu du haut.</p> : <WhatsApp integre />)}
      {rubrique("Connexion Sécurisée", "empreinte", <>
        <p className="aide">Clés d'accès (empreinte, visage, code du téléphone) : elles sont liées à un domaine, que le super-administrateur définit ici. <b>Tant qu'aucun domaine n'est défini, les clés d'accès sont désactivées.</b> Changer de domaine rend inutilisables les clés enregistrées sous l'ancien.</p>
        <p><span className={`badge ${domaineActif ? "s-terminee" : "s-annulee"}`}><Pico nom={domaineActif ? "ok" : "interdit"} taille={13} /> {domaineActif ? `Activées pour ${domaineActif}` : "Désactivées (aucun domaine)"}</span></p>
        {superAdmin ? <form className="ligne-form" onSubmit={enregistrerDomaine}>
          <input placeholder="Domaine du site (ex. gemao.exemple.bf), vide pour désactiver" value={domaine} onChange={(e) => setDomaine(e.target.value)} aria-label="Domaine des clés d'accès" />
          <BoutonIcone type="submit" nom="enregistrer" titre="Enregistrer le domaine" variante="primaire" />
        </form> : <p className="aide">Seul le super-administrateur peut définir le domaine.</p>}
        <p className="aide">Google : {" "}la connexion par compte Google est active dès que l'identifiant OAuth est saisi sur le serveur (mêmes variables que SAWALI et auRor).</p></>)}
      {rubrique("Pays Et Devises", "monde", <>
        <p className="aide">Le pays d'un client fixe l'indicatif des numéros WhatsApp, la devise des coûts et le fuseau horaire des échéances. Il se choisit à la création du client (menu « Clients Et Clés HMAC »). Un numéro peut commencer par 0 après l'indicatif (ex. +226 07 33 23 13) : ce 0 est toujours conservé.</p>
        <Tableau lignes={pays.map((p) => ({ ...p, id: p.code }))} vide="Aucun pays." colonnes={[
          { titre: "Pays", valeur: (p) => p.nom }, { titre: "Code", valeur: (p) => p.code }, { titre: "Indicatif", valeur: (p) => Number(p.indicatif), nombre: true, rendu: (p) => `+${p.indicatif}` },
          { titre: "Devise", valeur: (p) => p.devise }, { titre: "Symbole", valeur: (p) => p.symbole }, { titre: "Fuseau horaire", valeur: (p) => p.fuseau }]} /></>)}
      {superAdmin && rubrique("Données De Démonstration", "liste", <DonneesDemo />)}
      {rubrique("Performances", "bouclier", <>
        <p className="aide">Appels les plus lents (objectif : moins de 1 s côté serveur).</p>
        <Tableau lignes={perf.map((p) => ({ ...p, id: p.route }))} vide="Aucun appel mesuré." colonnes={[
          { titre: "Route", valeur: (p) => p.route }, { titre: "Appels", valeur: (p) => p.nombre, nombre: true },
          { titre: "Moyenne (ms)", valeur: (p) => p.moyenne_ms, nombre: true, rendu: (p) => <b className={p.lente ? "alerte-texte" : "ok-texte"}>{p.moyenne_ms}</b> },
          { titre: "Dernier (ms)", valeur: (p) => p.dernier_ms, nombre: true }, { titre: "Max (ms)", valeur: (p) => p.max_ms, nombre: true }]} /></>)}
    </>
  );
}
