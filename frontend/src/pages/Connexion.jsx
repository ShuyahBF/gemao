import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { startAuthentication, browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { api, session } from "../lib/api.js";
import ChampMotDePasse from "../components/ChampMotDePasse.jsx";
import Attente from "../components/Attente.jsx";
import Version from "../components/Version.jsx";
import { BoutonIcone, Bouton, LogoGoogle, Pico } from "../components/Pico.jsx";
import { useToast } from "../components/Toasts.jsx";
import { EXEMPLE_EMAIL } from "../lib/exemplesIdentite.js";

// Page de connexion : vitrine à gauche, formulaire à droite. Les autres modes de connexion sont des PICTOGRAMMES (WhatsApp, Google, clé d'accès),
// affichés seulement s'ils sont disponibles (Google configuré, domaine défini pour les clés d'accès).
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
  const [google, setGoogle] = useState(false);       // connexion Google disponible ?
  const [cles, setCles] = useState(false);           // clés d'accès disponibles ? (domaine défini ET navigateur compatible)
  const nav = useNavigate();
  const toast = useToast();
  const base = import.meta.env.VITE_API_URL || "/api";

  // État du serveur (« Serveur actif », lent, injoignable) et modes de connexion disponibles
  useEffect(() => {
    const debut = Date.now();
    api("/health").then(() => setServeur(Date.now() - debut > 3000 ? "lent" : "actif")).catch(() => setServeur("injoignable"));
    api("/auth/google/config").then((r) => setGoogle(r.disponible)).catch(() => {});
    api("/auth/passkey/etat").then((r) => setCles(r.actif && browserSupportsWebAuthn())).catch(() => {});
  }, []);
  useEffect(() => { if (renvoi > 0) { const t = setTimeout(() => setRenvoi(renvoi - 1), 1000); return () => clearTimeout(t); } }, [renvoi]);

  // Session ouverte (mot de passe, code, Google ou clé d'accès) : même suite dans tous les cas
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
  // Clé d'accès / biométrie : le navigateur propose les clés de l'appareil (l'e-mail est facultatif)
  const parCle = async () => {
    setErreur(""); setAttente(true);
    try {
      const o = await api("/auth/passkey/connexion/options", { methode: "POST", corps: { email: email || null } });
      const credential = await startAuthentication({ optionsJSON: o.options });
      entrer(await api("/auth/passkey/connexion/verifier", { methode: "POST", corps: { defi_id: o.defi_id, credential } }));
    } catch (err) { setErreur(err.name === "NotAllowedError" ? "Connexion par clé d'accès annulée." : err.message); } finally { setAttente(false); }
  };
  const changerMode = (m) => { setMode(m); setEtape("email"); setErreur(""); setCode(""); };

  const etat = { verif: ["attente", "Vérification du serveur…"], actif: ["ok", "Serveur actif"], lent: ["attente", "Serveur lent"], injoignable: ["non", "Serveur injoignable"] }[serveur];
  const champEmail = <input type="email" placeholder={EXEMPLE_EMAIL} value={email} onChange={(e) => setEmail(e.target.value)} required={mode === "code" || !cles}
                            autoComplete="username webauthn" readOnly={mode === "code" && etape === "code"} aria-label="Adresse e-mail" />;

  return (
    <div className="acces">
      <section className="vitrine">
        <span className="logo"><span className="marque"><Pico nom="equipements" taille={18} /></span><span>Ge<b>MAO</b></span></span>
        <div>
          <div className="surtitre" style={{ color: "rgba(255,255,255,.6)", marginBottom: 14 }}>Gestion de la maintenance</div>
          <h2>Maintenir.<br />Anticiper.<br /><b>Maîtriser.</b></h2>
        </div>
        <ul>
          <li><span><Pico nom="interventions" /></span> Interventions suivies de la panne à la clôture</li>
          <li><span><Pico nom="stock" /></span> Pièces de rechange et alertes de stock</li>
          <li><span><Pico nom="whatsapp" /></span> Alertes et demandes par WhatsApp</li>
          <li><span><Pico nom="monde" /></span> Plusieurs sociétés, plusieurs pays</li>
        </ul>
      </section>
      <section className="formulaire-acces">
        {mode === "mdp" ? (
          <form onSubmit={envoyer}>
            <div><div className="surtitre">Connexion</div><h1>Bienvenue</h1></div>
            <p className="sous">Identifiez-vous pour accéder à votre espace.</p>
            {champEmail}
            <ChampMotDePasse valeur={mdp} onChange={setMdp} required={!cles || !!email} />
            {erreur && <p className="erreur">{erreur}</p>}
            {attente ? <Attente /> : <Bouton type="submit" variante="primaire" nom="entrer">Se connecter</Bouton>}
          </form>
        ) : (
          <form onSubmit={etape === "email" ? demanderCode : verifierCode}>
            <div><div className="surtitre">Connexion par WhatsApp</div><h1>{etape === "email" ? "Recevoir un code" : "Saisir le code"}</h1></div>
            {champEmail}
            {etape === "code" && <>
              <p className="sous">Saisissez le code à 6 chiffres reçu sur WhatsApp (valable 5 minutes).</p>
              {/* Code à usage unique : pas de pictogramme œil (exception de la règle 22) */}
              <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="Code à 6 chiffres" value={code}
                     onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required autoFocus aria-label="Code à 6 chiffres" />
            </>}
            {erreur && <p className="erreur">{erreur}</p>}
            {attente ? <Attente /> : etape === "email"
              ? <Bouton type="submit" variante="primaire" nom="whatsapp">Recevoir le code</Bouton>
              : <div className="actions"><Bouton type="submit" variante="primaire" nom="entrer">Se connecter</Bouton>
                  <Bouton nom="actualiser" disabled={renvoi > 0} onClick={() => demanderCode()}>{renvoi > 0 ? `Renvoyer (${renvoi} s)` : "Renvoyer le code"}</Bouton></div>}
          </form>
        )}
        <div style={{ width: "min(420px,100%)", display: "flex", flexDirection: "column", gap: 14, marginTop: 10 }}>
          <div className="separateur">ou avec</div>
          <div className="modes">
            <div><BoutonIcone nom="cle" titre="Mot de passe" variante={`contour grand ${mode === "mdp" ? "primaire" : ""}`} taille={22} onClick={() => changerMode("mdp")} />Mot de passe</div>
            <div><BoutonIcone nom="whatsapp" titre="Code reçu par WhatsApp" variante={`contour grand ${mode === "code" ? "primaire" : ""}`} taille={22} onClick={() => changerMode("code")} />WhatsApp</div>
            {google && <div><a className="bi contour grand" href={`${base}/auth/google/demarrer`} title="Se connecter avec Google" aria-label="Se connecter avec Google"><LogoGoogle /></a>Google</div>}
            {cles && <div><BoutonIcone nom="empreinte" titre="Clé d'accès (empreinte, visage, code du téléphone)" variante="contour grand" taille={22} onClick={parCle} />Clé d'accès</div>}
          </div>
          <small className="etat-serveur"><Pico nom={etat[0]} taille={14} style={{ verticalAlign: "-2px" }} /> {etat[1]} · <Version /></small>
        </div>
      </section>
    </div>
  );
}
