import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { BrowserRouter, Link, Navigate, NavLink, Outlet, Route, Routes, useNavigate } from "react-router-dom";
import { api, session } from "./lib/api.js";
import { titreMenu } from "./lib/tri.js";
import { installerSecuriteEcran } from "./lib/securiteEcran.js";
import { FournisseurToasts } from "./components/Toasts.jsx";
import { BoutonIcone, Pico } from "./components/Pico.jsx";
import Version from "./components/Version.jsx";
import AvisMiseAJour from "./components/AvisMiseAJour.jsx";
import Connexion from "./pages/Connexion.jsx";
import ConnexionGoogle from "./pages/ConnexionGoogle.jsx";
import NouveauMotDePasse from "./pages/NouveauMotDePasse.jsx";
import MonCompte from "./pages/MonCompte.jsx";
import TableauDeBord from "./pages/TableauDeBord.jsx";
import Equipements from "./pages/Equipements.jsx";
import Catalogue from "./pages/Catalogue.jsx";
import Referentiel from "./pages/Referentiel.jsx";
import Interventions from "./pages/Interventions.jsx";
import Stock from "./pages/Stock.jsx";
import Preventif from "./pages/Preventif.jsx";
import Utilisateurs from "./pages/Utilisateurs.jsx";
import WhatsApp from "./pages/WhatsApp.jsx";
import Clients from "./pages/Clients.jsx";
import Clientele from "./pages/Clientele.jsx";
import Parametres from "./pages/Parametres.jsx";

const Moi = createContext(null);
export const useMoi = () => useContext(Moi);

// Menu selon le rôle ; libellés en « Majuscule À Chaque Mot » (règle 18) via titreMenu ; pictogramme à gauche de chaque entrée.
const MENU = [
  ["/", "tableau de bord", "tableau", ["admin", "technicien"]],
  ["/equipements", "équipements", "equipements", ["admin", "technicien", "demandeur"]],
  ["/clientele", "clientèle", "clientele", ["admin", "technicien"]],
  ["/catalogue", "catalogue", "photos", ["admin", "technicien", "demandeur"]],
  ["/stock", "pièces et stock", "stock", ["admin", "technicien"]],
  ["/utilisateurs", "utilisateurs", "utilisateurs", ["admin"]],
  ["/parametres", "paramètres", "parametres", ["admin"]],
  ["/clients", "clients et clés HMAC", "clients", ["super_admin"]],
  ["/referentiel", "référentiel", "liste", ["super_admin"]],
];

// Écrans d'accès rapide par BULLES FLOTTANTES (comme sur SAWALI) : retirés de la barre du haut pour l'alléger.
const BULLES = [
  ["/interventions", "Interventions", "interventions", "b-iv", ["admin", "technicien", "demandeur"]],
  ["/preventif", "Maintenance préventive et planning", "preventif", "b-prev", ["admin", "technicien"]],
  ["/whatsapp", "WhatsApp", "whatsapp", "b-wa", ["admin", "technicien"]],
];

// Bulles flottantes à droite de l'écran : un geste pour atteindre Interventions, Maintenance préventive (liste, calendrier, Gantt) et WhatsApp.
// La bulle des interventions porte le nombre d'interventions ouvertes (relu toutes les 2 minutes).
function BullesFlottantes({ moi }) {
  const [ouvertes, setOuvertes] = useState(null);
  const superAdmin = moi.role === "super_admin";
  const visibles = BULLES.filter(([, , , , roles]) => superAdmin ? (session.client() && roles.includes("admin")) : roles.includes(moi.role));
  useEffect(() => {
    if (!visibles.length) return undefined;
    const lire = () => api("/interventions").then((l) => setOuvertes(l.filter((o) => o.statut !== "terminee" && o.statut !== "annulee").length)).catch(() => {});
    lire(); const t = setInterval(lire, 120000);
    return () => clearInterval(t);
  }, [visibles.length]);
  if (!visibles.length) return null;
  return (
    <nav className="bulles" aria-label="Accès rapides">
      {visibles.map(([a, l, ico, classe]) => (
        <NavLink key={a} to={a} className={`bulle ${classe}`} aria-label={l} title={l}>
          <Pico nom={ico} taille={22} /><span className="etiquette">{l}</span>
          {a === "/interventions" && ouvertes > 0 && <span className="pastille-n" title="Interventions ouvertes">{ouvertes}</span>}
        </NavLink>))}
    </nav>
  );
}

function initiales(nom = "") { return nom.split(/\s+/).filter(Boolean).slice(0, 2).map((m) => m[0].toUpperCase()).join("") || "?"; }

function Cadre() {
  const [moi, setMoi] = useState(null);
  const [clients, setClients] = useState([]);
  const [menuOuvert, setMenuOuvert] = useState(false);      // menu du compte (avatar)
  const [tiroir, setTiroir] = useState(false);              // navigation sur téléphone
  const zone = useRef(null);
  const nav = useNavigate();
  // Liste des clients du menu (super-administrateur) : relue à la demande, par exemple après la création d'un client
  const rechargerClients = useCallback(async () => { setClients(await api("/clients")); }, []);
  useEffect(() => {
    if (!session.jeton()) { nav("/connexion"); return; }
    api("/auth/moi").then(async (u) => {
      if (u.doit_changer_mdp) { nav("/nouveau-mot-de-passe"); return; }   // mot de passe temporaire : changement obligatoire
      setMoi(u);
      if (u.role === "super_admin") await rechargerClients();
    }).catch(() => nav("/connexion"));
  }, [nav, rechargerClients]);
  // Ferme le menu du compte quand on clique ailleurs
  useEffect(() => {
    const hors = (e) => { if (zone.current && !zone.current.contains(e.target)) setMenuOuvert(false); };
    document.addEventListener("mousedown", hors);
    return () => document.removeEventListener("mousedown", hors);
  }, []);
  if (!moi) return <p className="vide">Chargement…</p>;
  const superAdmin = moi.role === "super_admin";
  // Devise affichée = celle du pays du client (super-administrateur : du client choisi)
  const devise = moi.client?.devise || clients.find((c) => c.id === session.client())?.devise || "FCFA";
  const sortir = () => { session.definir(""); session.choisirClient(""); nav("/connexion"); };
  const entrees = MENU.filter(([a, , , roles]) => superAdmin ? (a === "/clients" || a === "/referentiel" || a === "/parametres" || (session.client() && roles.includes("admin"))) : roles.includes(moi.role));
  const aller = (a) => { setMenuOuvert(false); nav(a); };
  const lien = (a, l, ico, classe) => (
    <NavLink key={a} to={a} end={a === "/"} className={classe} onClick={() => setTiroir(false)} title={titreMenu(l)}>
      <Pico nom={ico} taille={classe ? 20 : 17} /><span className="texte">{titreMenu(l)}</span>
    </NavLink>);
  return (
    <Moi.Provider value={{ ...moi, devise, rechargerClients }}>
      <div className="page">
        <AvisMiseAJour />
        <header className="barre">
          <BoutonIcone nom="menu" titre="Ouvrir le menu" className="burger" onClick={() => setTiroir(true)} />
          <NavLink to="/" className="logo" aria-label="GeMAO, accueil"><span className="marque"><Pico nom="equipements" taille={18} /></span><span>Ge<b>MAO</b></span></NavLink>
          <nav className="nav" aria-label="Navigation principale">{entrees.map(([a, l, ico]) => lien(a, l, ico))}</nav>
          <div className="outils">
            {superAdmin ? (
              // Liste déroulante des clients : le super-administrateur choisit celui dont il voit les données
              <select value={session.client()} aria-label="Client" onChange={(e) => { session.choisirClient(e.target.value); window.location.assign(e.target.value ? "/" : "/clients"); }}>
                <option value="">— Choisir un client —</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.nom} ({c.pays})</option>)}
              </select>
            ) : moi.client && <span className="chip" title="Pays du client"><Pico nom="monde" taille={14} /> {moi.client.pays} · {moi.client.nom}</span>}
            <div className="relatif" ref={zone}>
              <button className="avatar" title="Mon compte" aria-label="Menu du compte" onClick={() => setMenuOuvert(!menuOuvert)}>{initiales(moi.nom)}</button>
              {menuOuvert && <div className="menu-flottant" role="menu">
                <div className="qui"><b>{moi.nom}</b><small>{moi.email}</small></div>
                <button className="ligne" onClick={() => aller("/mon-compte")}><Pico nom="compte" /> Mon compte</button>
                <button className="ligne" onClick={sortir}><Pico nom="sortir" /> Déconnexion</button>
              </div>}
            </div>
          </div>
        </header>
        {tiroir && <>
          <div className="tiroir-fond" onClick={() => setTiroir(false)} />
          <aside className="tiroir"><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <span className="logo"><span className="marque"><Pico nom="equipements" taille={18} /></span><span>Ge<b>MAO</b></span></span>
            <BoutonIcone nom="fermer" titre="Fermer le menu" onClick={() => setTiroir(false)} /></div>
            {superAdmin && <select value={session.client()} aria-label="Client" onChange={(e) => { session.choisirClient(e.target.value); window.location.assign(e.target.value ? "/" : "/clients"); }}>
              <option value="">— Choisir un client —</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.nom} ({c.pays})</option>)}</select>}
            {entrees.map(([a, l, ico]) => lien(a, l, ico, "tiroir-lien"))}
          </aside></>}
        <main className="contenu"><Outlet /></main>
        <BullesFlottantes moi={moi} />
        <footer className="pied-site">
          <div className="pied-grille">
            <div><span className="logo"><span className="marque"><Pico nom="equipements" taille={18} /></span><span>Ge<b>MAO</b></span></span>
              <p style={{ maxWidth: "34ch", marginTop: 14 }}>Gestion de la maintenance assistée par ordinateur : interventions, équipements, stock et alertes WhatsApp, pour chaque société et chaque pays.</p></div>
            <div><h4>Maintenance</h4><Link to="/interventions">Interventions</Link><Link to="/equipements">Équipements</Link><Link to="/preventif">Préventif</Link></div>
            <div><h4>Stock</h4><Link to="/stock">Pièces et stock</Link><Link to="/whatsapp">WhatsApp</Link></div>
            <div><h4>Compte</h4><Link to="/mon-compte">Mon compte</Link><Link to="/nouveau-mot-de-passe">Mot de passe</Link></div>
          </div>
          <div className="pied-bas"><span>© GeMAO — tous droits réservés</span><Version /></div>
        </footer>
      </div>
    </Moi.Provider>
  );
}

export default function App() {
  useEffect(() => { installerSecuriteEcran(); }, []);
  return (
    <FournisseurToasts>
      <BrowserRouter>
        <Routes>
          <Route path="/connexion" element={<Connexion />} />
          <Route path="/connexion-google" element={<ConnexionGoogle />} />
          <Route path="/nouveau-mot-de-passe" element={<NouveauMotDePasse />} />
          <Route element={<Cadre />}>
            <Route index element={<TableauDeBord />} />
            <Route path="interventions" element={<Interventions />} />
            <Route path="equipements" element={<Equipements />} />
            <Route path="catalogue" element={<Catalogue />} />
            <Route path="stock" element={<Stock />} />
            <Route path="preventif" element={<Preventif />} />
            <Route path="utilisateurs" element={<Utilisateurs />} />
            <Route path="whatsapp" element={<WhatsApp />} />
            <Route path="clientele" element={<Clientele />} />
            <Route path="clients" element={<Clients />} />
            <Route path="referentiel" element={<Referentiel />} />
            <Route path="parametres" element={<Parametres />} />
            <Route path="mon-compte" element={<MonCompte />} />
          </Route>
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </BrowserRouter>
    </FournisseurToasts>
  );
}
