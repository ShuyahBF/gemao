import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { useToast } from "../components/Toasts.jsx";
import Entete from "../components/Entete.jsx";
import { Bouton, BoutonIcone, Pico } from "../components/Pico.jsx";
import Tableau from "../components/Tableau.jsx";
import { Fenetre, PiedEnregistrer, Section, Champ } from "../components/Formulaire.jsx";

const TYPES = { fabricant: "Fabricants", categorie: "Catégories", modele: "Modèles" };
const SOURCES = { base: "Liste de départ", openfda: "openFDA", clients: "Saisi par les clients", manuel: "Manuel" };

// Référentiel des équipements (super-administrateur) : fabricants, catégories et modèles par domaine, qui alimentent les suggestions de saisie
// dans toutes les fiches équipement. Alimenté par la liste de départ, l'import openFDA (dispositifs médicaux), les saisies des clients et l'ajout manuel.
export default function Referentiel() {
  const toast = useToast();
  const [onglet, setOnglet] = useState("fabricant");           // fabricant | categorie | modele | openfda
  const [domaines, setDomaines] = useState([]);
  const [domaine, setDomaine] = useState("");
  const [source, setSource] = useState("");
  const [q, setQ] = useState("");
  const [liste, setListe] = useState({ total: 0, lignes: [] });
  const [stats, setStats] = useState(null);
  const [edition, setEdition] = useState(null);                // { id?, initial, f }
  const nomDomaine = (c) => domaines.find((d) => d.code === c)?.nom || c;

  const charger = useCallback(async () => {
    const p = new URLSearchParams({ type: onglet, limite: "500" });
    if (domaine) p.set("domaine", domaine); if (source) p.set("source", source); if (q.trim()) p.set("q", q.trim());
    const [l, s] = await Promise.all([api(`/referentiel?${p}`), api("/referentiel/stats")]);
    setListe(l); setStats(s);
    return l.lignes.length;
  }, [onglet, domaine, source, q]);
  useEffect(() => { api("/referentiel/domaines").then(setDomaines).catch(() => {}); }, []);
  useEffect(() => { if (onglet !== "openfda") { const t = setTimeout(() => charger().catch((e) => toast(e.message, "erreur")), 200); return () => clearTimeout(t); } }, [charger, onglet]);   // eslint-disable-line react-hooks/exhaustive-deps

  const VIERGE = { type: "fabricant", domaine: "industrie", nom: "", fabricant: "", categorie: "", actif: true };
  const ouvrir = (x) => { const base = { ...VIERGE, type: onglet === "openfda" ? "fabricant" : onglet, ...Object.fromEntries(Object.entries(x || {}).filter(([k]) => k in VIERGE).map(([k, v]) => [k, v ?? ""])) }; setEdition({ id: x?.id, initial: base, f: base }); };
  const maj = (k) => (e) => setEdition({ ...edition, f: { ...edition.f, [k]: e.target.value } });
  const modifie = edition && JSON.stringify(edition.f) !== JSON.stringify(edition.initial);
  // Création (POST) ou modification (PATCH) d'un élément ; un doublon (même nom dans le même domaine) est refusé par le serveur.
  const enregistrer = async (e) => {
    e.preventDefault(); const { type, domaine: d, nom, fabricant, categorie, actif } = edition.f;
    toast(edition.id ? "Enregistrement de l'élément en cours…" : "Création de l'élément en cours…");
    try {
      if (edition.id) await api(`/referentiel/${edition.id}`, { methode: "PATCH", corps: { nom, domaine: d, fabricant: fabricant || "", categorie: categorie || "", actif: actif !== false } });
      else await api("/referentiel", { methode: "POST", corps: { type, domaine: d, nom, fabricant: fabricant || null, categorie: categorie || null } });
      toast(edition.id ? "Élément modifié." : "Élément créé.", "ok"); setEdition(null); charger();
    } catch (err) { toast(err.message, "erreur"); }
  };
  const supprimer = async () => {
    if (!window.confirm(`Supprimer « ${edition.f.nom} » du référentiel ? Les fiches équipement déjà saisies ne changent pas.`)) return;
    try { await api(`/referentiel/${edition.id}`, { methode: "DELETE" }); toast("Élément supprimé.", "ok"); setEdition(null); charger(); } catch (err) { toast(err.message, "erreur"); }
  };
  const bascule = async (x) => { try { await api(`/referentiel/${x.id}`, { methode: "PATCH", corps: { actif: !(x.actif !== false) } }); charger(); } catch (err) { toast(err.message, "erreur"); } };

  return (
    <>
      <Entete titre="Référentiel Des Équipements" charger={onglet === "openfda" ? undefined : charger} unite="élément(s)">
        {onglet !== "openfda" && <Bouton nom="ajouter" variante="accent" onClick={() => ouvrir(null)}>Nouvel élément</Bouton>}</Entete>
      <p className="aide">Fabricants, catégories et modèles proposés à la saisie dans toutes les fiches équipement. La saisie reste libre : ce qui est saisi par les clients entre automatiquement dans le référentiel.</p>
      {stats && <div className="ligne-form" style={{ marginBottom: 12 }}>
        <span className="chip"><Pico nom="liste" taille={14} /> {stats.total} élément(s)</span>
        {Object.entries(stats.par_source).map(([k, n]) => <span key={k} className="chip">{SOURCES[k] || k} : {n}</span>)}
        {stats.inactifs > 0 && <span className="chip">{stats.inactifs} inactif(s)</span>}</div>}
      <div className="onglets" role="tablist" style={{ marginBottom: 14, borderRadius: 12, border: "1px solid var(--bord)" }}>
        {[["fabricant", "Fabricants", "fabricant"], ["categorie", "Catégories", "categories"], ["modele", "Modèles", "modele"], ["openfda", "Import openFDA", "televerser"]].map(([id, lib, ico]) => (
          <button key={id} type="button" role="tab" aria-selected={onglet === id} className={onglet === id ? "actif" : ""} onClick={() => setOnglet(id)}><Pico nom={ico} taille={15} /><span>{lib}</span></button>))}
      </div>
      {onglet === "openfda" ? <ImportOpenFda onImporte={() => { setOnglet("modele"); }} /> : <>
        <div className="grille" style={{ "--n": 3, marginBottom: 16, maxWidth: 820 }}>
          <Champ libelle="Domaine" icone="categories"><select value={domaine} onChange={(e) => setDomaine(e.target.value)}><option value="">Tous les domaines</option>{domaines.map((d) => <option key={d.code} value={d.code}>{d.nom}</option>)}</select></Champ>
          <Champ libelle="Source" icone="lien"><select value={source} onChange={(e) => setSource(e.target.value)}><option value="">Toutes les sources</option>{Object.entries(SOURCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Champ>
          <Champ libelle="Rechercher" icone="chercher"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom…" /></Champ>
        </div>
        <Tableau lignes={liste.lignes} vide={`Aucun élément (${TYPES[onglet].toLowerCase()}).`} onClic={ouvrir} colonnes={[
          { titre: "Nom", valeur: (x) => x.nom, rendu: (x) => <b className="ref">{x.nom}</b> },
          ...(onglet === "modele" ? [{ titre: "Fabricant", valeur: (x) => x.fabricant }, { titre: "Catégorie", valeur: (x) => x.categorie }] : []),
          { titre: "Domaine", valeur: (x) => nomDomaine(x.domaine) }, { titre: "Source", valeur: (x) => SOURCES[x.source] || x.source, rendu: (x) => <span className="badge">{SOURCES[x.source] || x.source}</span> },
          { titre: "Statut", valeur: (x) => (x.actif === false ? "Inactif" : "Actif"), rendu: (x) => <span className={`badge ${x.actif === false ? "inactif" : "actif-ok"}`}>{x.actif === false ? "Inactif" : "Actif"}</span> },
          { titre: "Actions", action: true, valeur: () => null, rendu: (x) => <span className="actions"><BoutonIcone nom="modifier" titre="Modifier" onClick={(e) => { e.stopPropagation(); ouvrir(x); }} />
            <BoutonIcone nom={x.actif === false ? "demarrer" : "pause"} titre={x.actif === false ? "Réactiver" : "Désactiver (ne plus suggérer)"} onClick={(e) => { e.stopPropagation(); bascule(x); }} /></span> }]} />
        {liste.total > liste.lignes.length && <p className="aide">{liste.lignes.length} sur {liste.total} : affinez la recherche pour voir les autres.</p>}</>}
      {edition && <Fenetre titre={edition.id ? `Modifier « ${edition.initial.nom} »` : "Nouvel élément du référentiel"} sousTitre={edition.id ? TYPES[edition.initial.type] : "Fabricant, catégorie ou modèle"}
        icone="liste" couleur="#7c3aed" large onFermer={() => setEdition(null)} onSubmit={enregistrer}
        pied={<PiedEnregistrer modifie={modifie} onAnnuler={() => setEdition(null)} desactive={!modifie} libelle={edition.id ? "Enregistrer" : "Créer l'élément"}
          extra={edition.id && <Bouton nom="supprimer" onClick={supprimer}>Supprimer</Bouton>} />}>
        <Section titre="Élément" icone="liste" couleur="#7c3aed">
          {!edition.id && <Champ libelle="Type" icone="categories"><select value={edition.f.type} onChange={maj("type")}>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v.replace(/s$/, "")}</option>)}</select></Champ>}
          <Champ libelle="Domaine" icone="categories" requis><select value={edition.f.domaine} onChange={maj("domaine")}>{domaines.map((d) => <option key={d.code} value={d.code}>{d.nom}</option>)}</select></Champ>
          <Champ libelle="Nom" icone="modele" requis large><input value={edition.f.nom} required maxLength={120} onChange={maj("nom")} placeholder="Nom du fabricant, de la catégorie ou du modèle" /></Champ>
          {edition.f.type === "modele" && <>
            <Champ libelle="Fabricant" icone="fabricant"><input value={edition.f.fabricant} maxLength={120} onChange={maj("fabricant")} /></Champ>
            <Champ libelle="Catégorie" icone="categories"><input value={edition.f.categorie} maxLength={120} onChange={maj("categorie")} /></Champ></>}
          {edition.id && <label className="case large"><input type="checkbox" checked={edition.f.actif !== false} onChange={(e) => setEdition({ ...edition, f: { ...edition.f, actif: e.target.checked } })} /> <span><b>Actif</b> — décochez pour ne plus le proposer en suggestion</span></label>}
        </Section>
      </Fenetre>}
    </>
  );
}

// Import openFDA : on cherche (rien n'est enregistré), on coche les lignes utiles, puis on importe la sélection (domaine « Médical »).
function ImportOpenFda({ onImporte }) {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [res, setRes] = useState(null);
  const [coches, setCoches] = useState(new Set());
  const cle = (c) => `${c.fabricant}|${c.modele}`;
  const chercher = async (e) => {
    e.preventDefault(); toast("Recherche dans openFDA en cours…");
    try { const r = await api("/referentiel/openfda/chercher", { methode: "POST", corps: { q } }); setRes(r); setCoches(new Set()); toast(`${r.candidats.length} résultat(s) affiché(s) sur ${r.total ?? 0} trouvé(s).`, "ok"); }
    catch (err) { toast(err.message, "erreur"); }
  };
  const importer = async () => {
    toast("Import dans le référentiel en cours…");
    try { const r = await api("/referentiel/openfda/importer", { methode: "POST", corps: { elements: res.candidats.filter((c) => coches.has(cle(c))) } }); toast(`${r.crees} élément(s) ajouté(s) au référentiel.`, "ok"); onImporte(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  return (
    <>
      <p className="aide">Base publique américaine des dispositifs médicaux (openFDA). Elle contient aussi des consommables : cochez seulement les équipements utiles. Termes en anglais (ex. « sterilizer », « ventilator », « defibrillator »).</p>
      <form className="ligne-form" onSubmit={chercher}>
        <Champ libelle="Rechercher un équipement médical" icone="chercher"><input value={q} onChange={(e) => setQ(e.target.value)} minLength={3} required placeholder="sterilizer, ventilator, ultrasound…" /></Champ>
        <Bouton type="submit" nom="chercher" variante="primaire">Chercher</Bouton></form>
      {res && <>
        <Tableau lignes={res.candidats.map((c) => ({ ...c, id: cle(c) }))} vide="Aucun résultat exploitable." colonnes={[
          { titre: "Choisir", action: true, valeur: () => null, rendu: (c) => <input type="checkbox" aria-label={`Choisir ${c.modele}`} checked={coches.has(c.id)} onClick={(e) => e.stopPropagation()}
              onChange={(e) => { const n = new Set(coches); if (e.target.checked) n.add(c.id); else n.delete(c.id); setCoches(n); }} /> },
          { titre: "Fabricant", valeur: (c) => c.fabricant }, { titre: "Modèle", valeur: (c) => c.modele }, { titre: "Catégorie (GMDN)", valeur: (c) => c.categorie }, { titre: "Description", valeur: (c) => c.description }]} />
        <div className="actions" style={{ marginTop: 14 }}><Bouton nom="televerser" variante="accent" disabled={coches.size === 0} onClick={importer}>Importer la sélection ({coches.size})</Bouton></div></>}
    </>
  );
}
