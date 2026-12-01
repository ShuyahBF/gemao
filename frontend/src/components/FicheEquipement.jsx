import { useEffect, useMemo, useState } from "react";
import { api, urlFichier } from "../lib/api.js";
import { preparerDocument, preparerPhoto, tailleLisible } from "../lib/fichiers.js";
import { useToast } from "./Toasts.jsx";
import { Fenetre, PiedEnregistrer, Section, Champ, Onglets } from "./Formulaire.jsx";
import { Bouton, BoutonIcone, Pico } from "./Pico.jsx";
import ImageProtegee from "./ImageProtegee.jsx";
import SaisieAssistee from "./SaisieAssistee.jsx";

const ETATS = { en_service: "En service", en_panne: "En panne", hors_service: "Hors service" };
const STATUT_OT = { demande: "Demande", planifiee: "Planifiée", en_cours: "En cours", terminee: "Terminée", annulee: "Annulée" };
const STATUT_PIECE = { en_retard: ["retard", "À remplacer (en retard)"], a_prevoir: ["prevoir", "À prévoir sous 30 jours"], ok: ["bon", "Dans le cycle"] };
const VIERGE = { code: "", nom: "", domaine: "", fabricant: "", modele: "", numero_serie: "", categorie: "", localisation: "", clientele_id: "", criticite: "normale", etat: "en_service", actif: true,
  date_mise_en_service: "", duree_vie_ans: "", garantie_fin: "", notes: "", pieces_liees: [] };

// Vie de l'équipement (%) d'après la mise en service et la durée de vie prévue ; null si les deux dates manquent.
function vie(f) {
  if (!f.date_mise_en_service || !f.duree_vie_ans) return null;
  const debut = new Date(f.date_mise_en_service), fin = new Date(debut); fin.setFullYear(fin.getFullYear() + Number(f.duree_vie_ans));
  const pct = Math.max(0, Math.min(100, Math.round(((Date.now() - debut) / (fin - debut)) * 100)));
  const reste = Math.round((fin - Date.now()) / (1000 * 3600 * 24 * 30.4));
  return { pct, fin: fin.toISOString().slice(0, 10), reste };
}

// Fiche équipement : création et modification dans UNE fenêtre à onglets (Identité, Pièces de rechange, Historique, Photos, Documents).
export default function FicheEquipement({ equipement, peutEcrire, superAdmin, onFermer, onChange, onSupprimer }) {
  const toast = useToast();
  const [cree, setCree] = useState(equipement);                 // l'équipement enregistré (null tant que la fiche est en création)
  const depart = useMemo(() => ({ ...VIERGE, ...Object.fromEntries(Object.entries(cree || {}).map(([k, v]) => [k, v ?? ""])), pieces_liees: cree?.pieces_liees || [] }), [cree]);
  const [f, setF] = useState(depart);
  const [onglet, setOnglet] = useState("identite");
  const modifie = JSON.stringify(f) !== JSON.stringify(depart);
  const maj = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const [domaines, setDomaines] = useState([]);                // liste finie des domaines (règle 10 : liste déroulante)
  useEffect(() => { api("/referentiel/domaines").then(setDomaines).catch(() => {}); }, []);
  // Un modèle connu du référentiel pré-remplit le fabricant et la catégorie (seulement s'ils sont vides : jamais d'écrasement).
  const modeleChoisi = (m) => setF((a) => ({ ...a, fabricant: a.fabricant || m.fabricant || "", categorie: a.categorie || m.categorie || "", domaine: a.domaine || m.domaine || "" }));
  const [clientele, setClientele] = useState([]);
  useEffect(() => { api("/clientele").then(setClientele).catch(() => {}); }, []);     // clients finaux de l'entité (liste déroulante)
  const id = cree?.id;
  const v = vie(f);

  const enregistrer = async (e) => {
    e.preventDefault();
    const corps = { ...f, actif: f.actif !== false, duree_vie_ans: f.duree_vie_ans === "" ? null : Number(f.duree_vie_ans),
      date_mise_en_service: f.date_mise_en_service || "", garantie_fin: f.garantie_fin || "",
      pieces_liees: f.pieces_liees.filter((l) => l.piece_id).map((l) => ({ piece_id: l.piece_id, quantite: Number(l.quantite) || 1, cycle_mois: l.cycle_mois ? Number(l.cycle_mois) : null, note: l.note || null })) };
    ["id", "client_id", "cree_le"].forEach((k) => delete corps[k]);
    toast(id ? "Enregistrement de l'équipement en cours…" : "Création de l'équipement en cours…");
    try {
      const r = id ? await api(`/equipements/${id}`, { methode: "PATCH", corps }) : await api("/equipements", { methode: "POST", corps });
      toast(id ? "Équipement modifié." : "Équipement créé : complétez maintenant ses pièces, photos et documents.", "ok");
      setCree(r); setF({ ...VIERGE, ...Object.fromEntries(Object.entries(r).map(([k, x]) => [k, x ?? ""])), pieces_liees: r.pieces_liees || [] });
      onChange(); if (!id) setOnglet("pieces");
    } catch (err) { toast(err.message, "erreur"); }
  };
  const supprimer = async () => {
    if (!window.confirm(`Supprimer définitivement « ${cree.nom} » ?`)) return;
    try { await api(`/equipements/${id}`, { methode: "DELETE" }); toast("Équipement supprimé.", "ok"); onSupprimer(); }
    catch (err) { toast(err.message, "erreur"); }
  };
  const sansId = !id;
  const liste = [["identite", "Identité", "equipements"], ["pieces", "Pièces", "piece", sansId, f.pieces_liees.length || null], ["historique", "Historique", "historique", sansId],
    ["photos", "Photos", "photo", sansId], ["documents", "Documents", "document", sansId]];

  return (
    <Fenetre large titre={id ? `${cree.code} — ${cree.nom}` : "Nouvel équipement"} sousTitre={id ? [cree.fabricant, cree.modele].filter(Boolean).join(" · ") || "Fiche technique de l'équipement" : "Renseignez l'identité, puis ajoutez pièces, photos et documents"}
      icone="equipements" couleur="var(--accent)" onFermer={onFermer} barre={<Onglets liste={liste} actif={onglet} onChoix={setOnglet} />}
      onSubmit={onglet === "identite" || onglet === "pieces" ? enregistrer : (e) => e.preventDefault()}
      pied={(onglet === "identite" || onglet === "pieces") && peutEcrire
        ? <PiedEnregistrer modifie={modifie} onAnnuler={onFermer} libelle={id ? "Enregistrer" : "Créer l'équipement"} desactive={!modifie}
            extra={superAdmin && id && <Bouton nom="supprimer" onClick={supprimer}>Supprimer</Bouton>} />
        : <><span /><Bouton nom="fermer" onClick={onFermer}>Fermer</Bouton></>}>
      {onglet === "identite" && <>
        <Section titre="Identification" icone="ref" couleur="#2563eb">
          <Champ libelle="Code" icone="ref" requis><input value={f.code} onChange={maj("code")} required maxLength={40} placeholder="GEN-1" disabled={!peutEcrire} /></Champ>
          <Champ libelle="Nom" icone="equipements" requis><input value={f.nom} onChange={maj("nom")} required maxLength={120} placeholder="Groupe électrogène 1" disabled={!peutEcrire} /></Champ>
          <Champ libelle="Domaine" icone="categories" aide="Oriente les suggestions de fabricant, modèle et catégorie."><select value={f.domaine} onChange={maj("domaine")} disabled={!peutEcrire}>
            <option value="">— Choisir —</option>{domaines.map((d) => <option key={d.code} value={d.code}>{d.nom}</option>)}</select></Champ>
          <Champ libelle="Catégorie" icone="categories"><SaisieAssistee type="categorie" domaine={f.domaine} valeur={f.categorie} onChange={(v) => setF({ ...f, categorie: v })} placeholder="Autoclave, groupe électrogène…" maxLength={120} disabled={!peutEcrire} /></Champ>
          <Champ libelle="Fabricant" icone="fabricant" aide="Suggestions du référentiel ; une saisie libre est acceptée."><SaisieAssistee type="fabricant" domaine={f.domaine} valeur={f.fabricant} onChange={(v) => setF({ ...f, fabricant: v })} maxLength={120} placeholder="Atlas Copco" disabled={!peutEcrire} /></Champ>
          <Champ libelle="Modèle" icone="modele"><SaisieAssistee type="modele" domaine={f.domaine} fabricant={f.fabricant} valeur={f.modele} onChange={(v) => setF({ ...f, modele: v })} onChoisi={modeleChoisi} maxLength={120} placeholder="GA 30" disabled={!peutEcrire} /></Champ>
          <Champ libelle="Numéro de série" icone="serie" large><input value={f.numero_serie} onChange={maj("numero_serie")} maxLength={80} placeholder="AIF 123456" disabled={!peutEcrire} /></Champ>
        </Section>
        <Section titre="Exploitation" icone="etat" couleur="var(--accent)">
          <Champ libelle="Client" icone="clientele" large aide="Le client final chez qui se trouve l'équipement (voir l'onglet Clientèle).">
            <select value={f.clientele_id} onChange={maj("clientele_id")} disabled={!peutEcrire}>
              <option value="">— Aucun client —</option>
              {clientele.filter((c) => c.actif !== false || c.id === f.clientele_id).map((c) => <option key={c.id} value={c.id}>{c.nom}{c.ville ? ` — ${c.ville}` : ""}</option>)}</select></Champ>
          <Champ libelle="Localisation" icone="lieu" large><input value={f.localisation} onChange={maj("localisation")} placeholder="Bâtiment A, salle des machines" disabled={!peutEcrire} /></Champ>
          <Champ libelle="Criticité" icone="criticite"><select value={f.criticite} onChange={maj("criticite")} disabled={!peutEcrire}><option value="basse">Basse</option><option value="normale">Normale</option><option value="haute">Haute</option></select></Champ>
          <Champ libelle="État" icone="etat"><select value={f.etat} onChange={maj("etat")} disabled={!peutEcrire}>{Object.entries(ETATS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Champ>
          <label className="case large"><input type="checkbox" checked={f.actif !== false} onChange={(e) => setF({ ...f, actif: e.target.checked })} disabled={!peutEcrire} /> <span><b>Équipement actif</b> — décochez pour le ranger (plus d'intervention ni d'échéance préventive)</span></label>
        </Section>
        <Section titre="Cycle de vie" icone="cycle" couleur="#12805c">
          <Champ libelle="Mise en service" icone="date"><input type="date" value={f.date_mise_en_service} onChange={maj("date_mise_en_service")} disabled={!peutEcrire} /></Champ>
          <Champ libelle="Durée de vie prévue (ans)" icone="horloge"><input type="number" min="1" max="100" value={f.duree_vie_ans} onChange={maj("duree_vie_ans")} placeholder="10" disabled={!peutEcrire} /></Champ>
          <Champ libelle="Fin de garantie" icone="dateok"><input type="date" value={f.garantie_fin} onChange={maj("garantie_fin")} disabled={!peutEcrire} /></Champ>
          {v && <div className="champ large"><span className="champ-lib">Vie consommée : {v.pct} % — fin prévue le {v.fin} ({v.reste > 0 ? `reste ${v.reste} mois` : "durée de vie dépassée"})</span>
            <div className={`vie ${v.pct >= 90 ? "fin" : v.pct >= 70 ? "mid" : ""}`}><i style={{ width: `${v.pct}%` }} /></div></div>}
        </Section>
        <Section titre="Notes" icone="note" couleur="#7c3aed" colonnes={1}>
          <Champ libelle="Remarques, consignes de sécurité, particularités"><textarea value={f.notes} onChange={maj("notes")} maxLength={2000} disabled={!peutEcrire} /></Champ>
        </Section></>}
      {onglet === "pieces" && <OngletPieces f={f} setF={setF} id={id} peutEcrire={peutEcrire} />}
      {onglet === "historique" && <OngletHistorique id={id} />}
      {onglet === "photos" && <OngletFichiers id={id} peutEcrire={peutEcrire} photos />}
      {onglet === "documents" && <OngletFichiers id={id} peutEcrire={peutEcrire} />}
    </Fenetre>
  );
}

// Pièces de rechange de l'équipement : pièce du stock, quantité, cycle de remplacement (mois) ; statut calculé par le serveur pour les pièces enregistrées.
function OngletPieces({ f, setF, id, peutEcrire }) {
  const [stock, setStock] = useState([]);
  const [etat, setEtat] = useState({});
  useEffect(() => { api("/pieces").then(setStock).catch(() => {}); }, []);
  useEffect(() => { if (id) api(`/equipements/${id}/pieces-liees`).then((l) => setEtat(Object.fromEntries(l.map((x) => [x.piece_id, x])))).catch(() => {}); }, [id, f.pieces_liees.length]);
  const change = (i, k, val) => setF({ ...f, pieces_liees: f.pieces_liees.map((l, j) => (j === i ? { ...l, [k]: val } : l)) });
  const retirer = (i) => setF({ ...f, pieces_liees: f.pieces_liees.filter((_, j) => j !== i) });
  const libres = stock.filter((p) => !f.pieces_liees.some((l) => l.piece_id === p.id) && p.actif !== false);
  return (
    <Section titre="Pièces de rechange et cycle de vie" icone="piece" couleur="#c95f06" colonnes={1}>
      <p className="aide" style={{ margin: 0 }}>Liez les pièces du stock utilisées par cet équipement et leur cycle de remplacement. La date du prochain remplacement part de la dernière intervention terminée qui a consommé la pièce, sinon de la mise en service.</p>
      <div className="liste-fiche">
        {f.pieces_liees.length === 0 && <p className="vide" style={{ padding: 8 }}>Aucune pièce liée.</p>}
        {f.pieces_liees.map((l, i) => {
          const s = etat[l.piece_id], p = stock.find((x) => x.id === l.piece_id), [classe, texte] = STATUT_PIECE[s?.statut] || ["", ""];
          return (
            <div key={l.piece_id || i} className={`ligne-fiche ${classe}`} style={{ flexWrap: "wrap" }}>
              <div className="grand"><b>{p ? `${p.code} — ${p.nom}` : "Pièce"}</b>
                <small>{p ? `Stock ${p.stock}${p.stock <= p.seuil ? " · sous le seuil" : ""}` : ""}{s?.prochain_remplacement ? ` · prochain remplacement ${s.prochain_remplacement}` : ""}{s?.dernier_remplacement ? ` · dernier ${s.dernier_remplacement}` : ""}</small>
                {texte && <small style={{ display: "block", fontWeight: 600 }}>{texte}</small>}</div>
              <label className="champ" style={{ width: 90 }}><span className="champ-lib">Quantité</span><span className="saisie"><input type="number" min="0.01" step="any" value={l.quantite ?? 1} onChange={(e) => change(i, "quantite", e.target.value)} disabled={!peutEcrire} /></span></label>
              <label className="champ" style={{ width: 120 }}><span className="champ-lib">Cycle (mois)</span><span className="saisie"><input type="number" min="1" max="600" value={l.cycle_mois ?? ""} placeholder="6" onChange={(e) => change(i, "cycle_mois", e.target.value)} disabled={!peutEcrire} /></span></label>
              {peutEcrire && <BoutonIcone nom="supprimer" titre="Retirer cette pièce" variante="danger" onClick={() => retirer(i)} />}
            </div>);
        })}
      </div>
      {peutEcrire && <Champ libelle="Ajouter une pièce du stock" icone="ajouter"><select value="" onChange={(e) => e.target.value && setF({ ...f, pieces_liees: [...f.pieces_liees, { piece_id: e.target.value, quantite: 1, cycle_mois: "" }] })}>
        <option value="">— Choisir une pièce —</option>{libres.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.nom}</option>)}</select></Champ>}
    </Section>
  );
}

// Historique des interventions de l'équipement, avec totaux (nombre, coût, durée moyenne).
function OngletHistorique({ id }) {
  const [l, setL] = useState(null);
  useEffect(() => { api(`/equipements/${id}/historique`).then(setL).catch(() => setL([])); }, [id]);
  if (!l) return <p className="vide">Chargement…</p>;
  const cout = l.reduce((t, o) => t + (o.cout_total || 0), 0), durees = l.filter((o) => o.duree_heures != null);
  return (
    <Section titre="Historique des interventions" icone="historique" couleur="#2563eb" colonnes={1}>
      <div className="liste-fiche">
        {l.length === 0 && <p className="vide" style={{ padding: 8 }}>Aucune intervention sur cet équipement.</p>}
        {l.map((o) => (
          <div key={o.id} className={`ligne-fiche ${o.statut === "terminee" ? "bon" : o.statut === "annulee" ? "" : "prevoir"}`}>
            <div className="grand"><b><span className="ref">{o.numero}</span> · {o.titre}</b>
              <small>{o.cree_le.slice(0, 10)} · {o.type} · priorité {o.priorite}{o.duree_heures != null ? ` · ${o.duree_heures} h` : ""}{o.cout_total != null ? ` · ${o.cout_total.toLocaleString("fr-FR")}` : ""}</small></div>
            <span className={`badge s-${o.statut}`}>{STATUT_OT[o.statut]}</span>
          </div>))}
      </div>
      {l.length > 0 && <p className="aide" style={{ margin: 0 }}><b>{l.length}</b> intervention(s) · coût total <b>{cout.toLocaleString("fr-FR")}</b>{durees.length ? <> · durée moyenne <b>{(durees.reduce((t, o) => t + o.duree_heures, 0) / durees.length).toFixed(1)} h</b></> : null}</p>}
    </Section>
  );
}

// Photos (vignettes) ou documents (brochures, documentations) de l'équipement : dépôt immédiat, ouverture, suppression.
export function OngletFichiers({ id, peutEcrire, photos = false }) {
  const toast = useToast();
  const [l, setL] = useState(null);
  const [categorie, setCategorie] = useState("brochure");
  const [legende, setLegende] = useState("");
  const charger = () => api(`/equipements/${id}/fichiers`).then((x) => setL(x)).catch(() => setL([]));
  useEffect(() => { charger(); }, [id]);   // eslint-disable-line react-hooks/exhaustive-deps
  const montres = (l || []).filter((x) => (photos ? x.categorie === "photo" : x.categorie !== "photo"));
  const deposer = async (e) => {
    const fichiers = [...e.target.files]; e.target.value = "";
    for (const fi of fichiers) {
      toast(`Envoi de « ${fi.name} » en cours…`);
      try {
        const p = photos ? await preparerPhoto(fi) : await preparerDocument(fi);
        await api(`/equipements/${id}/fichiers`, { methode: "POST", corps: { ...p, categorie: photos ? "photo" : categorie, legende: legende || null } });
        toast(`« ${fi.name} » ajouté.`, "ok");
      } catch (err) { toast(err.message, "erreur"); }
    }
    setLegende(""); charger();
  };
  const ouvrir = async (x) => { try { window.open(await urlFichier(x.id), "_blank", "noopener"); } catch (err) { toast(err.message, "erreur"); } };
  const retirer = async (x) => {
    if (!window.confirm(`Supprimer « ${x.nom} » ?`)) return;
    try { await api(`/fichiers/${x.id}`, { methode: "DELETE" }); toast("Fichier supprimé.", "ok"); charger(); } catch (err) { toast(err.message, "erreur"); }
  };
  return (
    <Section titre={photos ? "Photos de l'équipement" : "Brochures et documentations"} icone={photos ? "photos" : "document"} couleur={photos ? "#c95f06" : "#7c3aed"} colonnes={1}>
      {peutEcrire && <>
        {!photos && <div className="grille">
          <Champ libelle="Type de document" icone="document"><select value={categorie} onChange={(e) => setCategorie(e.target.value)}><option value="brochure">Brochure</option><option value="documentation">Documentation technique</option></select></Champ>
          <Champ libelle="Légende (facultatif)" icone="note"><input value={legende} onChange={(e) => setLegende(e.target.value)} maxLength={200} placeholder="Manuel utilisateur v2" /></Champ></div>}
        <label className="depot" style={{ "--c": photos ? "#c95f06" : "#7c3aed" }}><Pico nom="televerser" /> {photos ? "Ajouter des photos (appareil photo ou galerie)" : "Ajouter un document (PDF ou image, 8 Mo au plus)"}
          <input type="file" multiple accept={photos ? "image/jpeg,image/png,image/webp" : "application/pdf,image/jpeg,image/png,image/webp"} onChange={deposer} /></label></>}
      {l === null ? <p className="vide">Chargement…</p> : montres.length === 0 ? <p className="vide" style={{ padding: 8 }}>{photos ? "Aucune photo." : "Aucun document."}</p>
        : photos ? <div className="vignettes">{montres.map((x) => (
            <div role="button" tabIndex={0} key={x.id} className="vignette" onClick={() => ouvrir(x)} onKeyDown={(e) => e.key === "Enter" && ouvrir(x)} title={x.nom}><ImageProtegee id={x.id} alt={x.nom} /><span>{x.legende || x.nom}</span>
              {peutEcrire && <BoutonIcone nom="supprimer" titre="Supprimer la photo" onClick={(e) => { e.stopPropagation(); retirer(x); }} />}</div>))}</div>
        : <div className="liste-fiche">{montres.map((x) => (
            <div key={x.id} className="ligne-fiche"><Pico nom="document" /><div className="grand"><b>{x.legende || x.nom}</b><small>{x.nom} · {tailleLisible(x.taille)} · {x.cree_le.slice(0, 10)}</small></div>
              <span className="badge">{x.categorie === "brochure" ? "Brochure" : "Documentation"}</span>
              <BoutonIcone nom="ouvrir" titre="Ouvrir" onClick={() => ouvrir(x)} />{peutEcrire && <BoutonIcone nom="supprimer" titre="Supprimer" variante="danger" onClick={() => retirer(x)} />}</div>))}</div>}
    </Section>
  );
}
