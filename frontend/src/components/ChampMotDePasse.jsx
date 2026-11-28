import { useState } from "react";
import { BoutonIcone } from "./Pico.jsx";

// Saisie secrète avec pictogramme œil (règle 22) : masquée par défaut, zone tactile de 44 px.
export default function ChampMotDePasse({ valeur, onChange, placeholder = "Mot de passe", autoComplete = "current-password", required = true }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="champ-secret">
      <input type={visible ? "text" : "password"} value={valeur} onChange={(e) => onChange(e.target.value)}
             placeholder={placeholder} autoComplete={autoComplete} required={required} />
      <BoutonIcone nom={visible ? "masquer" : "voir"} titre={visible ? "Masquer la saisie" : "Afficher la saisie"} onClick={() => setVisible(!visible)} />
    </div>
  );
}
