import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes, useNavigate } from "react-router-dom";
import { api, session } from "./lib/api.js";
import { titreMenu } from "./lib/tri.js";
import { FournisseurToasts } from "./components/Toasts.jsx";
import Connexion from "./pages/Connexion.jsx";
import TableauDeBord from "./pages/TableauDeBord.jsx";
import Equipements from "./pages/Equipements.jsx";
import Interventions from "./pages/Interventions.jsx";
import Stock from "./pages/Stock.jsx";
import Preventif from "./pages/Preventif.jsx";
import Utilisateurs from "./pages/Utilisateurs.jsx";
import WhatsApp from "./pages/WhatsApp.jsx";
import Clients from "./pages/Clients.jsx";
import Parametres from "./pages/Parametres.jsx";
import NouveauMotDePasse from "./pages/NouveauMotDePasse.jsx";
import Version from "./components/Version.jsx";
import { installerSecuriteEcran } from "./lib/securiteEcran.js";

const Moi = createContext(null);
export const useMoi = () => useContext(Moi);

// Menu selon le rôle ; libellés en « Majuscule À Chaque Mot » (règle 18) via titreMenu.
const MENU = [
  ["/", "tableau de bord", ["admin", "technicien"]],
  ["/interventions", "interventions", ["admin", "technicien", "demandeur"]],
  ["/equipements", "équipements", ["admin", "technicien", "demandeur"]],
  ["/stock", "pièces et stock", ["admin", "technicien"]],
  ["/preventif", "maintenance préventive", ["admin", "technicien"]],
  ["/utilisateurs", "utilisateurs", ["admin"]],
  ["/whatsapp", "WhatsApp", ["admin", "technicien"]],
  ["/parametres", "paramètres", ["admin"]],
  ["/clients", "clients et clés HMAC", ["super_admin"]],
];

function Cadre() {
  const [moi, setMoi] = useState(null);
  const [clients, setClients] = useState([]);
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
  if (!moi) return <p className="vide">Chargement…</p>;
  const superAdmin = moi.role === "super_admin";
  // Devise affichée = celle du pays du client (super-administrateur : du client choisi)
  const devise = moi.client?.devise || clients.find((c) => c.id === session.client())?.devise || "FCFA";
  const sortir = () => { session.definir(""); session.choisirClient(""); nav("/connexion"); };
  return (
    <Moi.Provider value={{ ...moi, devise, rechargerClients }}>
      <div className="mise-en-page">
        <aside>
          <div className="logo">GeMAO</div>
          <div className="client">{!superAdmin && moi.client && <span title="Pays du client">🌍 {moi.client.pays} · </span>}{superAdmin ? (
            // Liste déroulante des clients : le super-administrateur choisit celui dont il voit les données
            <select value={session.client()} onChange={(e) => { session.choisirClient(e.target.value); window.location.assign(e.target.value ? "/" : "/clients"); }}>
              <option value="">— Choisir un client —</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.nom} ({c.pays})</option>)}
            </select>) : moi.client?.nom}</div>
          <nav>{MENU.filter(([a, , roles]) => superAdmin ? (a === "/clients" || a === "/parametres" || (session.client() && roles.includes("admin"))) : roles.includes(moi.role)).map(([a, l]) =>
            <NavLink key={a} to={a} end={a === "/"}>{titreMenu(l)}</NavLink>)}</nav>
          <div className="pied"><div>{moi.nom}</div><button onClick={() => nav("/nouveau-mot-de-passe")}>🔑 Mon mot de passe</button><Version /><button onClick={sortir}>Déconnexion</button></div>
        </aside>
        <main><Outlet /></main>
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
          <Route path="/nouveau-mot-de-passe" element={<NouveauMotDePasse />} />
          <Route element={<Cadre />}>
            <Route index element={<TableauDeBord />} />
            <Route path="interventions" element={<Interventions />} />
            <Route path="equipements" element={<Equipements />} />
            <Route path="stock" element={<Stock />} />
            <Route path="preventif" element={<Preventif />} />
            <Route path="utilisateurs" element={<Utilisateurs />} />
            <Route path="whatsapp" element={<WhatsApp />} />
            <Route path="clients" element={<Clients />} />
            <Route path="parametres" element={<Parametres />} />
          </Route>
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </BrowserRouter>
    </FournisseurToasts>
  );
}
