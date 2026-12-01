import { useEffect, useId, useState } from "react";
import { api } from "../lib/api.js";

// Saisie assistée par le RÉFÉRENTIEL des équipements : à chaque frappe, des suggestions (fabricants, catégories ou modèles) s'affichent dans la liste du champ.
// La saisie reste LIBRE : une valeur absente du référentiel s'écrit quand même (et l'enrichira à l'enregistrement de la fiche).
// `onChoisi(element)` est appelé quand la valeur saisie est exactement une suggestion (ex. : un modèle connu pré-remplit fabricant et catégorie).
export default function SaisieAssistee({ type, valeur, onChange, onChoisi, domaine, fabricant, ...reste }) {
  const id = useId();
  const [liste, setListe] = useState([]);
  useEffect(() => {
    const t = setTimeout(() => {
      const p = new URLSearchParams({ type, q: valeur || "" });
      if (domaine) p.set("domaine", domaine);
      if (fabricant) p.set("fabricant", fabricant);
      api(`/referentiel/suggestions?${p}`).then(setListe).catch(() => setListe([]));
    }, 250);                                    // attend la fin de la frappe : pas un appel par lettre
    return () => clearTimeout(t);
  }, [type, valeur, domaine, fabricant]);
  const change = (e) => {
    onChange(e.target.value);
    const trouve = liste.find((x) => x.nom === e.target.value);
    if (trouve && onChoisi) onChoisi(trouve);
  };
  return (
    <>
      <input list={id} value={valeur} onChange={change} autoComplete="off" {...reste} />
      <datalist id={id}>{liste.map((x) => <option key={`${x.nom}|${x.fabricant || ""}`} value={x.nom}>{[x.fabricant, x.categorie].filter(Boolean).join(" · ")}</option>)}</datalist>
    </>
  );
}
