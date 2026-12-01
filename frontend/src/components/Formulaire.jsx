import { Bouton, BoutonIcone, Pico } from "./Pico.jsx";

// ====== Composants de FORMULAIRE professionnels (règle 16 : écrans riches, couleurs sobres, champs mis en valeur) ======
// UN seul jeu de composants pour toutes les fenêtres de création et de modification (Équipements, Pièces, Interventions…).
// Dimensions imposées par la règle 11 (28 rem / 36 rem, 85 % de la hauteur, défilement DANS la fenêtre) : voir .modale dans index.css.

// Fenêtre : bandeau d'en-tête sombre avec pastille de pictogramme colorée, titre, sous-titre et bouton Fermer ; corps défilant ; pied d'actions collé en bas.
export function Fenetre({ titre, sousTitre, icone = "equipements", couleur = "var(--accent)", large = false, onFermer, onSubmit, children, pied, barre }) {
  const Corps = onSubmit ? "form" : "div";
  return (
    <div className="fenetre" onClick={onFermer}>
      <div className={`modale fiche ${large ? "large" : ""}`} role="dialog" aria-modal="true" aria-label={titre} onClick={(e) => e.stopPropagation()}>
        <header className="fen-entete">
          <span className="pastille" style={{ background: couleur }}><Pico nom={icone} taille={20} /></span>
          <div className="fen-titres"><h2>{titre}</h2>{sousTitre && <p>{sousTitre}</p>}</div>
          {onFermer && <BoutonIcone nom="fermer" titre="Fermer" onClick={onFermer} />}
        </header>
        {barre}
        <Corps className="fen-forme" onSubmit={onSubmit}>
          <div className="fen-corps">{children}</div>
          {pied && <footer className="fen-pied">{pied}</footer>}
        </Corps>
      </div>
    </div>
  );
}

// Pied standard : mention « modifié, non enregistré » (règle 15), Annuler et Enregistrer (actif seulement si quelque chose a changé).
export function PiedEnregistrer({ modifie, onAnnuler, libelle = "Enregistrer", extra, desactive }) {
  return (
    <>
      <span className={`etat-modif ${modifie ? "oui" : ""}`}>{modifie ? <><Pico nom="attention" taille={14} /> Modifié, non enregistré</> : <><Pico nom="ok" taille={14} /> Aucune modification</>}</span>
      <div className="actions">{extra}<Bouton nom="fermer" onClick={onAnnuler}>Annuler</Bouton><Bouton type="submit" nom="enregistrer" variante="accent" disabled={desactive}>{libelle}</Bouton></div>
    </>
  );
}

// Section colorée : bandeau de titre avec pictogramme, fond légèrement teinté, grille de champs sur deux colonnes.
export function Section({ titre, icone, couleur = "var(--accent)", children, colonnes = 2 }) {
  return (
    <section className="sect" style={{ "--c": couleur }}>
      <h3><span className="sect-ico"><Pico nom={icone} taille={15} /></span>{titre}</h3>
      <div className="grille" style={{ "--n": colonnes }}>{children}</div>
    </section>
  );
}

// Champ : libellé au-dessus (majuscules fines), pictogramme dans la saisie, astérisque orange si obligatoire, aide en dessous. `large` = pleine largeur.
export function Champ({ libelle, icone, requis, aide, large, children }) {
  return (
    <label className={`champ ${large ? "large" : ""}`}>
      <span className="champ-lib">{libelle}{requis && <i title="Obligatoire">*</i>}</span>
      <span className={`saisie ${icone ? "avec-ico" : ""}`}>{icone && <Pico nom={icone} taille={16} />}{children}</span>
      {aide && <small className="champ-aide">{aide}</small>}
    </label>
  );
}

// Onglets d'une fiche (équipement…) : onglet actif souligné en orange ; `off` = désactivé (ex. : fiche pas encore enregistrée).
export function Onglets({ liste, actif, onChoix }) {
  return (
    <div className="onglets" role="tablist">
      {liste.map(([id, lib, ico, off, compte]) => (
        <button key={id} type="button" role="tab" aria-selected={actif === id} disabled={off} className={actif === id ? "actif" : ""} onClick={() => onChoix(id)} title={off ? "Enregistrez d'abord la fiche" : lib}>
          <Pico nom={ico} taille={15} /><span>{lib}</span>{compte != null && <b>{compte}</b>}
        </button>))}
    </div>
  );
}
