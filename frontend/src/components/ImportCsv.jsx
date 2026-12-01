import { useState } from "react";
import { api } from "../lib/api.js";
import { useToast } from "./Toasts.jsx";
import { Bouton, Pico } from "./Pico.jsx";
import { Fenetre, Section } from "./Formulaire.jsx";

// Fenêtre d'IMPORT EN LOT en trois temps : 1) choisir le fichier CSV, 2) vérifier l'aperçu ligne par ligne, 3) importer.
// Le fichier est lu dans le navigateur ; seules les lignes valides sont envoyées. Résultat détaillé affiché (règle 17).
export default function ImportCsv({ titre, url, analyser, modele: contenuModele, fichierModele, unite, aide, colonnes, existants, onFermer, onFait }) {
  const toast = useToast();
  const [analyse, setAnalyse] = useState(null);       // résultat de analyserClientele
  const [nomFichier, setNomFichier] = useState("");
  const [majExistants, setMajExistants] = useState(false);
  const [resultat, setResultat] = useState(null);
  const [enCours, setEnCours] = useState(false);
  const choisir = async (e) => {
    const fichier = e.target.files?.[0]; if (!fichier) return;
    setResultat(null); setNomFichier(fichier.name);
    const a = analyser(await fichier.text());
    setAnalyse(a);
    if (a.erreurGlobale) toast(a.erreurGlobale, "erreur"); else toast(`${a.lignes.length} ligne(s) lue(s) : ${a.valides} valide(s).`, "ok");
  };
  const modele = () => {   // fichier modèle (CSV ; avec BOM pour qu'Excel lise bien les accents)
    const url = URL.createObjectURL(new Blob(["\uFEFF" + contenuModele], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = fichierModele; a.click(); URL.revokeObjectURL(url);
  };
  const importer = async () => {
    const lignes = analyse.lignes.filter((l) => !l.erreur).map((l) => l.donnees);
    setEnCours(true); toast(`Import de ${lignes.length} ${unite} en cours…`);
    try {
      const r = await api(url, { methode: "POST", corps: { lignes, mettre_a_jour: majExistants } });
      setResultat(r); onFait();
      toast(`Import terminé : ${r.crees} créé(s), ${r.mis_a_jour} mis à jour, ${r.rejetes} rejeté(s).`, r.rejetes ? "erreur" : "ok");
    } catch (err) { toast(err.message, "erreur"); }
    setEnCours(false);
  };
  const aImporter = analyse?.valides || 0;
  return (
    <Fenetre titre={titre} sousTitre="Depuis un fichier CSV (export d'Excel)" icone="televerser" couleur="#2563eb" large onFermer={onFermer}
      pied={<><span className="etat-modif">{analyse ? `${aImporter} ligne(s) prête(s) sur ${analyse.lignes.length}` : "Aucun fichier choisi"}</span>
        <div className="actions"><Bouton nom="fermer" onClick={onFermer}>Fermer</Bouton>
          <Bouton nom="televerser" variante="accent" disabled={!aImporter || enCours || !!resultat} onClick={importer}>Importer {aImporter || ""} {unite}</Bouton></div></>}>
      <Section titre="1. Choisir le fichier" icone="document" couleur="#2563eb" colonnes={1}>
        <p className="aide">Enregistrez votre tableau Excel au format « CSV ». {aide} Un modèle prêt à remplir est proposé ci-dessous.</p>
        <div className="actions"><label className="btn accent"><Pico nom="televerser" taille={16} /> {nomFichier || "Choisir un fichier CSV"}<input type="file" accept=".csv,.txt,text/csv" hidden onChange={choisir} /></label>
          <Bouton nom="telecharger" onClick={modele}>Télécharger le modèle</Bouton></div>
      </Section>
      {analyse?.erreurGlobale && <p className="erreur">{analyse.erreurGlobale}</p>}
      {analyse && !analyse.erreurGlobale && <>
        <Section titre="2. Vérifier l'aperçu" icone="voir" couleur="#12805c" colonnes={1}>
          {!!analyse.ignorees.length && <p className="aide">Colonnes non reconnues (ignorées) : {analyse.ignorees.join(", ")}.</p>}
          <label className="case"><input type="checkbox" checked={majExistants} onChange={(e) => setMajExistants(e.target.checked)} /> <span><b>Mettre à jour les {existants} qui existent déjà</b> — sinon ils sont ignorés ; une cellule vide n'efface rien.</span></label>
          <div className="defile-apercu"><table className="tableau"><thead><tr><th>#</th>{colonnes.map(([t]) => <th key={t}>{t}</th>)}<th>État</th></tr></thead>
            <tbody>{analyse.lignes.slice(0, 200).map((l) => (
              <tr key={l.n}><td className="nombre">{l.n}</td>{colonnes.map(([t, f]) => <td key={t}>{f(l.donnees) || "—"}</td>)}
                <td>{l.erreur ? <span className="badge e-hors_service"><Pico nom="attention" taille={13} /> {l.erreur}</span> : <span className="badge actif-ok"><Pico nom="ok" taille={13} /> Prête</span>}</td></tr>))}</tbody></table></div>
          {analyse.lignes.length > 200 && <p className="aide">Aperçu limité aux 200 premières lignes ; toutes les lignes valides seront importées (500 au plus par fichier).</p>}
        </Section></>}
      {resultat && <Section titre="3. Résultat" icone="ok" couleur="var(--ok)" colonnes={1}>
        <p><b>{resultat.crees}</b> créé(s) · <b>{resultat.mis_a_jour}</b> mis à jour · <b>{resultat.rejetes}</b> rejeté(s)</p>
        {resultat.details.map((d) => <p key={d.ligne} className="aide">Ligne {d.ligne}{d.nom || d.code ? ` (${d.nom || d.code})` : ""} : {d.raison}</p>)}</Section>}
    </Fenetre>
  );
}

