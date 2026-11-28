import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, session } from "../lib/api.js";
import { useToast } from "../components/Toasts.jsx";
import ChampMotDePasse from "../components/ChampMotDePasse.jsx";
import { Bouton } from "../components/Pico.jsx";

// Changement de mot de passe : obligatoire après une réinitialisation (mot de passe temporaire), possible à tout moment depuis « Mon compte ».
export default function NouveauMotDePasse() {
  const [ancien, setAncien] = useState("");
  const [nouveau, setNouveau] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [erreur, setErreur] = useState("");
  const nav = useNavigate();
  const toast = useToast();
  const envoyer = async (e) => {
    e.preventDefault(); setErreur("");
    if (nouveau !== confirmation) { setErreur("La confirmation ne correspond pas au nouveau mot de passe."); return; }
    toast("Changement du mot de passe en cours…");
    try {
      const r = await api("/auth/changer-mot-de-passe", { methode: "POST", corps: { ancien, nouveau } });
      session.definir(r.jeton);
      toast("Mot de passe changé.", "ok");
      nav("/");
    } catch (err) { setErreur(err.message); }
  };
  return (
    <div className="formulaire-acces" style={{ minHeight: "100vh" }}>
      <form onSubmit={envoyer}>
        <div><div className="surtitre">Sécurité</div><h1>Nouveau mot de passe</h1></div>
        <p className="sous">Saisissez votre mot de passe actuel (ou le mot de passe temporaire reçu), puis choisissez le vôtre.</p>
        <ChampMotDePasse valeur={ancien} onChange={setAncien} placeholder="Mot de passe actuel ou temporaire" autoComplete="current-password" />
        <ChampMotDePasse valeur={nouveau} onChange={setNouveau} placeholder="Nouveau mot de passe (8 car. min.)" autoComplete="new-password" />
        <ChampMotDePasse valeur={confirmation} onChange={setConfirmation} placeholder="Confirmer le nouveau mot de passe" autoComplete="new-password" />
        {erreur && <p className="erreur">{erreur}</p>}
        <div className="actions"><Bouton type="submit" variante="primaire" nom="enregistrer">Enregistrer</Bouton><Bouton nom="retour" onClick={() => nav(-1)}>Retour</Bouton></div>
      </form>
    </div>
  );
}
