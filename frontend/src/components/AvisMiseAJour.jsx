import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { Bouton, Pico } from "./Pico.jsx";

// AVIS DE NOUVELLE VERSION : le site compare régulièrement la version déployée (serveur) à celle qu'il a chargée.
// Si elle a changé, un bandeau propose d'actualiser ; l'utilisateur ne reste pas sans le savoir sur une page périmée.
// Contrôle : toutes les 5 minutes, et dès que l'onglet redevient visible (retour sur la page, téléphone déverrouillé).
export default function AvisMiseAJour() {
  const charge = useRef(null);                  // version chargée au démarrage de la page
  const [nouvelle, setNouvelle] = useState(null);
  useEffect(() => {
    let actif = true;
    const verifier = async () => {
      try {
        const v = await api("/version");
        if (!actif) return;
        if (!charge.current) { charge.current = v; return; }
        if (v.lot !== charge.current.lot || v.version !== charge.current.version) setNouvelle(v);
      } catch { /* hors connexion : on réessaiera */ }
    };
    verifier();
    const minuteur = setInterval(verifier, 5 * 60 * 1000);
    const retour = () => { if (document.visibilityState === "visible") verifier(); };
    document.addEventListener("visibilitychange", retour);
    return () => { actif = false; clearInterval(minuteur); document.removeEventListener("visibilitychange", retour); };
  }, []);
  if (!nouvelle) return null;
  return (
    <div className="avis-maj" role="status">
      <Pico nom="info" taille={18} />
      <span><b>Nouvelle version {nouvelle.version} disponible</b>{nouvelle.lot_libelle ? ` — ${nouvelle.lot_libelle}` : ""}. Enregistrez votre travail en cours, puis actualisez.</span>
      <Bouton nom="actualiser" variante="accent" onClick={() => window.location.reload()}>Actualiser maintenant</Bouton>
      <Bouton nom="fermer" onClick={() => setNouvelle(null)}>Plus tard</Bouton>
    </div>
  );
}
