import { useMemo, useState } from "react";
import { urlFichier } from "../lib/api.js";
import { useListe } from "../lib/useListe.js";
import { useToast } from "../components/Toasts.jsx";
import Entete from "../components/Entete.jsx";
import { Pico } from "../components/Pico.jsx";
import { Champ } from "../components/Formulaire.jsx";
import ImageProtegee from "../components/ImageProtegee.jsx";
import { tailleLisible } from "../lib/fichiers.js";

// Catalogue du client : toutes les photos, brochures et documentations de ses équipements, avec recherche et filtre par équipement.
// Les fichiers se déposent dans la fiche de chaque équipement (onglets Photos et Documents).
export default function Catalogue() {
  const { lignes, charger, erreur } = useListe("/fichiers");
  const toast = useToast();
  const [onglet, setOnglet] = useState("photo");
  const [equipement, setEquipement] = useState("");
  const [q, setQ] = useState("");
  const equipements = useMemo(() => [...new Map(lignes.map((x) => [x.equipement_id, `${x.equipement_code} — ${x.equipement_nom}`])).entries()], [lignes]);
  const vus = lignes.filter((x) => (onglet === "photo" ? x.categorie === "photo" : x.categorie !== "photo") && (!equipement || x.equipement_id === equipement)
    && (!q || `${x.nom} ${x.legende || ""} ${x.equipement_nom} ${x.equipement_code}`.toLowerCase().includes(q.toLowerCase())));
  const ouvrir = async (x) => { try { window.open(await urlFichier(x.id), "_blank", "noopener"); } catch (e) { toast(e.message, "erreur"); } };
  return (
    <>
      <Entete titre="Catalogue" charger={charger} unite="fichier(s)" />
      {erreur && <p className="erreur">{erreur}</p>}
      <p className="aide">Photos, brochures et documentations de vos équipements. Pour en ajouter, ouvrez la fiche de l'équipement (onglets Photos et Documents).</p>
      <div className="onglets" role="tablist" style={{ marginBottom: 14, borderRadius: 12, border: "1px solid var(--bord)" }}>
        {[["photo", "Photos", "photos"], ["doc", "Brochures et documentations", "document"]].map(([id, lib, ico]) => (
          <button key={id} type="button" role="tab" aria-selected={onglet === id} className={onglet === id ? "actif" : ""} onClick={() => setOnglet(id)}><Pico nom={ico} taille={15} /><span>{lib}</span></button>))}
      </div>
      <div className="grille" style={{ "--n": 2, marginBottom: 18, maxWidth: 640 }}>
        <Champ libelle="Équipement" icone="equipements"><select value={equipement} onChange={(e) => setEquipement(e.target.value)}><option value="">Tous les équipements</option>{equipements.map(([id, nom]) => <option key={id} value={id}>{nom}</option>)}</select></Champ>
        <Champ libelle="Rechercher" icone="chercher"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, légende, équipement…" /></Champ>
      </div>
      {vus.length === 0 ? <p className="vide">{onglet === "photo" ? "Aucune photo." : "Aucun document."}</p>
        : <div className="catalogue">{vus.map((x) => (
          <button type="button" key={x.id} className="cat-carte" onClick={() => ouvrir(x)} title="Ouvrir">
            <div className="img">{onglet === "photo" ? <ImageProtegee id={x.id} alt={x.nom} /> : <Pico nom="document" taille={44} />}</div>
            <div className="legende"><b>{x.legende || x.nom}</b><small>{x.equipement_code} — {x.equipement_nom}{onglet !== "photo" ? ` · ${x.categorie === "brochure" ? "Brochure" : "Documentation"} · ${tailleLisible(x.taille)}` : ""}</small></div>
          </button>))}</div>}
    </>
  );
}
