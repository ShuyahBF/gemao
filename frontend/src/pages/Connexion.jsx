import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, session } from "../lib/api.js";
import ChampMotDePasse from "../components/ChampMotDePasse.jsx";
import Attente from "../components/Attente.jsx";
import Version from "../components/Version.jsx";
import { useToast } from "../components/Toasts.jsx";
import { EXEMPLE_EMAIL } from "../lib/exemplesIdentite.js";

export default function Connexion() {
  const [email, setEmail] = useState("");
  const [mdp, setMdp] = useState("");
  const [erreur, setErreur] = useState("");
  const [attente, setAttente] = useState(false);
  const [serveur, setServeur] = useState("verif");   // verif | actif | lent | injoignable
  const [mode, setMode] = useState("mdp");           // mdp = mot de passe ; code = code reçu par WhatsApp
  const [etape, setEtape] = useState("email");       // mode code : email (saisie) puis code (saisie du code reçu)
  const [code, setCode] = useState("");
  const [renvoi, setRenvoi] = useState(0);           // secondes avant de pouvoir redemander un code
  const nav = useNavigate();
  const toast = useToast();
  // État du serveur : « Serveur actif », lent (> 3 s) ou injoignable
  useEffect(() => {
    const debut = Date.now();
    api("/health").then(() => setServeur(Date.now() - debut > 3000 ? "lent" : "actif")).catch(() => setServeur("injoignable"));
  }, []);
  useEffect(() => { if (renvoi > 0) { const t = setTimeout(() => setRenvoi(renvoi - 1), 1000); return () => clearTimeout(t); } }, [renvoi]);

  // Session ouverte (mot de passe ou code) : même suite dans les deux cas
  const entrer = (r) => {
    session.definir(r.jeton);
    if (r.utilisateur.doit_changer_mdp) { nav("/nouveau-mot-de-passe"); return; }
    nav(r.utilisateur.role === "super_admin" ? "/clients" : r.utilisateur.role === "demandeur" ? "/interventions" : "/");
  };
  const envoyer = async (e) => {
    e.preventDefault(); setErreur(""); setAttente(true);
    try { entrer(await api("/auth/connexion", { methode: "POST", corps: { email, mot_de_passe: mdp } })); }
    catch (err) { setErreur(err.message); } finally { setAttente(false); }
  };
  // Mode code : 1) demander le code par WhatsApp, 2) le saisir
  const demanderCode = async (e) => {
    e?.preventDefault(); setErreur(""); setAttente(true);
    toast("Envoi du code par WhatsApp en cours…");
    try {
      const r = await api("/auth/code-wa/demander", { methode: "POST", corps: { email } });
      toast(r.message, "ok"); setEtape("code"); setCode(""); setRenvoi(60);
    } catch (err) { setErreur(err.message); } finally { setAttente(false); }
  };
  const verifierCode = async (e) => {
    e.preventDefault(); setErreur(""); setAttente(true);
    try { entrer(await api("/auth/code-wa/verifier", { methode: "POST", corps: { email, code } })); }
    catch (err) { setErreur(err.message); } finally { setAttente(false); }
  };
  const changerMode = (m) => { setMode(m); setEtape("email"); setErreur(""); setCode(""); };

  const etat = { verif: ["⏳", "Vérification du serveur…"], actif: ["🟢", "Serveur actif"], lent: ["🟠", "Serveur lent"], injoignable: ["🔴", "Serveur injoignable"] }[serveur];
  const entete = <>
    <div className="logo-rond">G</div>
    <h1>GeMAO</h1><p>Gestion de la maintenance assistée par ordinateur</p>
  </>;
  const pied = <>
    <small className="etat-serveur">{etat[0]} {etat[1]}</small>
    <Version />
  </>;

  if (mode === "mdp") return (
    <form className="carte connexion" onSubmit={envoyer}>
      {entete}
      <input type="email" placeholder={EXEMPLE_EMAIL} value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" />
      <ChampMotDePasse valeur={mdp} onChange={setMdp} />
      {erreur && <p className="erreur">{erreur}</p>}
      {attente ? <Attente /> : <button className="primaire">🔓 Se connecter</button>}
      <button type="button" onClick={() => changerMode("code")}>📲 Se connecter par code WhatsApp</button>
      {pied}
    </form>
  );
  // Mode code WhatsApp
  return (
    <form className="carte connexion" onSubmit={etape === "email" ? demanderCode : verifierCode}>
      {entete}
      <input type="email" placeholder={EXEMPLE_EMAIL} value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" readOnly={etape === "code"} />
      {etape === "code" && <>
        <p>Saisissez le code à 6 chiffres reçu sur WhatsApp (valable 5 minutes).</p>
        {/* Code à usage unique : pas de pictogramme œil (exception de la règle 22) */}
        <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="Code à 6 chiffres" value={code}
               onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required autoFocus />
      </>}
      {erreur && <p className="erreur">{erreur}</p>}
      {attente ? <Attente /> : etape === "email"
        ? <button className="primaire">📲 Recevoir le code par WhatsApp</button>
        : <>
            <button className="primaire">🔓 Se connecter</button>
            <button type="button" disabled={renvoi > 0} onClick={() => demanderCode()}>{renvoi > 0 ? `↻ Renvoyer le code (${renvoi} s)` : "↻ Renvoyer le code"}</button>
          </>}
      <button type="button" onClick={() => changerMode("mdp")}>🔑 Se connecter avec un mot de passe</button>
      {pied}
    </form>
  );
}
