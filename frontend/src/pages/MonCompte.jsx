import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { startRegistration, browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { api } from "../lib/api.js";
import Entete from "../components/Entete.jsx";
import Modal from "../components/Modal.jsx";
import ChampMotDePasse from "../components/ChampMotDePasse.jsx";
import { BoutonIcone, Bouton, LogoGoogle, Pico } from "../components/Pico.jsx";
import { useToast } from "../components/Toasts.jsx";
import { useMoi } from "../App.jsx";

// Mon compte : mot de passe, clés d'accès (biométrie) et compte Google. Les modes de connexion non disponibles sont expliqués, pas cachés.
export default function MonCompte() {
  const moi = useMoi(); const toast = useToast(); const nav = useNavigate();
  const [cles, setCles] = useState({ actif: false, domaine: null, liste: [] });
  const [google, setGoogle] = useState({ disponible: false, lie: false, email: "" });
  const [delier, setDelier] = useState(false);           // fenêtre « délier Google » (mot de passe redemandé)
  const [mdp, setMdp] = useState("");
  const [nomAppareil, setNomAppareil] = useState("");
  const compatible = browserSupportsWebAuthn();

  const charger = useCallback(async () => {
    const [e, l, g] = await Promise.all([api("/auth/passkey/etat"), api("/auth/passkey/liste"), api("/auth/google/etat")]);
    setCles({ ...e, liste: l }); setGoogle(g);
    return l.length + (g.lie ? 1 : 0);
  }, []);
  useEffect(() => { charger().catch((e) => toast(e.message, "erreur")); }, [charger, toast]);

  const ajouterCle = async () => {
    toast("Création de la clé d'accès : suivez les instructions de votre appareil…");
    try {
      const o = await api("/auth/passkey/inscription/options", { methode: "POST" });
      const credential = await startRegistration({ optionsJSON: o.options });
      await api("/auth/passkey/inscription/verifier", { methode: "POST", corps: { defi_id: o.defi_id, credential, nom: nomAppareil || "Cet appareil" } });
      toast("Clé d'accès enregistrée.", "ok"); setNomAppareil(""); await charger();
    } catch (e) { toast(e.name === "NotAllowedError" ? "Création annulée." : e.message, "erreur"); }
  };
  const retirerCle = async (c) => {
    if (!window.confirm(`Supprimer la clé d'accès « ${c.nom} » ?`)) return;
    try { await api(`/auth/passkey/${c.id}`, { methode: "DELETE" }); toast("Clé d'accès supprimée.", "ok"); await charger(); } catch (e) { toast(e.message, "erreur"); }
  };
  const lierGoogle = async () => {
    try { const r = await api("/auth/google/lier-url", { methode: "POST" }); window.location.assign(r.url); } catch (e) { toast(e.message, "erreur"); }
  };
  const delierGoogle = async (e) => {
    e.preventDefault();
    try { await api("/auth/google/delier", { methode: "POST", corps: { mot_de_passe: mdp } }); toast("Compte Google délié.", "ok"); setDelier(false); setMdp(""); await charger(); }
    catch (err) { toast(err.message, "erreur"); }
  };

  return (
    <>
      <Entete titre="Mon Compte" surtitre={moi.email} charger={charger} unite="mode(s) de connexion" />
      <div className="compte-grille">
        <section className="carte">
          <h3><Pico nom="cle" /> Mot de passe</h3>
          <p className="aide">Changez votre mot de passe à tout moment. Vos autres sessions seront fermées.</p>
          <div><Bouton nom="cle" onClick={() => nav("/nouveau-mot-de-passe")}>Changer mon mot de passe</Bouton></div>
        </section>

        <section className="carte">
          <h3><Pico nom="empreinte" /> Clés d'accès</h3>
          {!cles.actif ? <p className="aide">Non activées : le super-administrateur doit d'abord définir le domaine (Paramètres → Connexion Sécurisée).</p>
            : !compatible ? <p className="aide">Ce navigateur ne gère pas les clés d'accès.</p>
            : <>
              <p className="aide">Connectez-vous avec votre empreinte, votre visage ou le code de votre téléphone, sans mot de passe.</p>
              <div className="ligne-form" style={{ marginBottom: 0 }}>
                <input placeholder="Nom de l'appareil (ex. Tablette atelier)" value={nomAppareil} onChange={(e) => setNomAppareil(e.target.value)} maxLength={60} aria-label="Nom de l'appareil" />
                <BoutonIcone nom="ajouter" titre="Enregistrer une clé d'accès sur cet appareil" variante="primaire" onClick={ajouterCle} />
              </div></>}
          {cles.liste.map((c) => (
            <div className="compte-ligne" key={c.id}>
              <div><b><Pico nom="telephone" taille={16} style={{ verticalAlign: "-3px" }} /> {c.nom}</b>
                <small>{c.utilisable ? `Dernier usage : ${c.dernier_usage ? c.dernier_usage.slice(0, 10) : "jamais"}` : "Autre domaine : inutilisable"}</small></div>
              <BoutonIcone nom="supprimer" titre={`Supprimer la clé « ${c.nom} »`} variante="danger" onClick={() => retirerCle(c)} />
            </div>))}
        </section>

        <section className="carte">
          <h3><LogoGoogle taille={18} /> Compte Google</h3>
          {!google.disponible ? <p className="aide">Non activé : la connexion Google n'est pas encore configurée sur le serveur.</p>
            : google.lie ? <div className="compte-ligne"><div><b>Lié</b><small>{google.email}</small></div>
                <BoutonIcone nom="supprimer" titre="Délier le compte Google" variante="danger" onClick={() => setDelier(true)} /></div>
            : <><p className="aide">Liez votre compte Google pour vous connecter en un clic. Aucun compte n'est créé automatiquement.</p>
                <div><Bouton nom="lien" onClick={lierGoogle}>Lier mon compte Google</Bouton></div></>}
        </section>
      </div>

      {delier && <Modal onFermer={() => setDelier(false)}><form className="carte" onSubmit={delierGoogle}>
        <h3>Délier le compte Google</h3><p className="aide">Confirmez avec votre mot de passe.</p>
        <ChampMotDePasse valeur={mdp} onChange={setMdp} />
        <div className="actions"><Bouton type="submit" variante="primaire" nom="valide">Confirmer</Bouton></div>
      </form></Modal>}
    </>
  );
}
