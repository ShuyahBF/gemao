import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, session } from "../lib/api.js";
import { Bouton } from "../components/Pico.jsx";
import Attente from "../components/Attente.jsx";
import { useToast } from "../components/Toasts.jsx";

const MESSAGES = {
  etat: "La demande a expiré : recommencez.", refuse: "Connexion Google annulée.", google: "Google n'a pas pu confirmer votre identité.",
  aucun_compte: "Aucun compte GeMAO n'est lié à cette identité Google. Connectez-vous autrement puis liez Google depuis « Mon compte ».",
  deja_lie: "Cette identité Google est déjà liée à un autre compte.",
};

// Page d'arrivée après Google : échange le code à usage unique contre la session, ou confirme une liaison, ou explique l'erreur.
export default function ConnexionGoogle() {
  const [message, setMessage] = useState("");
  const nav = useNavigate();
  const toast = useToast();
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("lie")) { toast("Compte Google lié.", "ok"); nav("/mon-compte"); return; }
    if (q.get("erreur")) { setMessage(MESSAGES[q.get("erreur")] || "Connexion Google impossible."); return; }
    const code = q.get("code");
    if (!code) { nav("/connexion"); return; }
    api("/auth/google/echange", { methode: "POST", corps: { code } }).then((r) => {
      session.definir(r.jeton);
      nav(r.utilisateur.doit_changer_mdp ? "/nouveau-mot-de-passe" : r.utilisateur.role === "super_admin" ? "/clients" : "/");
    }).catch((e) => setMessage(e.message));
  }, [nav, toast]);
  return (
    <div className="formulaire-acces" style={{ minHeight: "100vh" }}><div style={{ width: "min(420px,100%)", display: "flex", flexDirection: "column", gap: 14 }}>
      <h1>Connexion Google</h1>
      {message ? <><p className="erreur">{message}</p><Bouton nom="retour" onClick={() => nav("/connexion")}>Retour à la connexion</Bouton></> : <Attente texte="Connexion en cours…" />}
    </div></div>
  );
}
