import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { useListe } from "../lib/useListe.js";
import { useToast } from "../components/Toasts.jsx";
import Entete from "../components/Entete.jsx";
import { BoutonIcone, Bouton, Pico } from "../components/Pico.jsx";
import Tableau from "../components/Tableau.jsx";
import { useMoi } from "../App.jsx";
import { Fenetre, PiedEnregistrer, Section, Champ } from "../components/Formulaire.jsx";

const STATUTS = { demande: "Demande", planifiee: "Planifiée", en_cours: "En cours", terminee: "Terminée", annulee: "Annulée" };

export default function Interventions() {
  const { lignes, charger, erreur } = useListe("/interventions");
  const moi = useMoi(); const toast = useToast();
  const devise = moi.devise;
  const [equipements, setEquipements] = useState([]);
  const [clientele, setClientele] = useState([]);
  const [filtreClient, setFiltreClient] = useState("");      // "" = tous les clients
  const [techniciens, setTechniciens] = useState([]);
  const [pieces, setPieces] = useState([]);
  const [cloture, setCloture] = useState(null);   // intervention en cours de clôture
  const [edition, setEdition] = useState(null);   // intervention en cours de modification
  const technique = moi.role !== "demandeur";
  // Client d'une intervention = client de son équipement
  const clientDe = (o) => clientele.find((c) => c.id === equipements.find((e) => e.id === o.equipement_id)?.clientele_id);

  useEffect(() => {
    api("/equipements").then(setEquipements).catch(() => {});
    api("/clientele").then(setClientele).catch(() => {});
    if (technique) {
      api("/utilisateurs").then((u) => setTechniciens(u.filter((x) => x.role !== "demandeur" && x.actif !== false))).catch(() => {});
      api("/pieces").then(setPieces).catch(() => {});
    }
  }, [technique]);

  const agir = async (ot, action, corps) => {
    try { await api(`/interventions/${ot.id}/${action}`, { methode: "POST", corps }); toast(`${ot.numero} : ${action} effectué.`, "ok"); setCloture(null); charger(); }
    catch (e) { toast(e.message, "erreur"); }
  };
  const VIERGE = { equipement_id: "", titre: "", description: "", type: "corrective", priorite: "normale", arret_production: false, date_prevue: "" };
  // Ouvre la fenêtre : création (o = null) ou modification d'une intervention ouverte.
  const ouvrir = (o) => { const base = { ...VIERGE, ...Object.fromEntries(Object.entries(o || {}).filter(([k]) => k in VIERGE).map(([k, v]) => [k, v ?? ""])) }; setEdition({ id: o?.id, numero: o?.numero, initial: base, f: base }); };
  const maj = (k) => (e) => setEdition({ ...edition, f: { ...edition.f, [k]: e.target.value } });
  const modifie = edition && JSON.stringify(edition.f) !== JSON.stringify(edition.initial);
  // Création (POST) ou modification (PATCH) d'une intervention.
  const enregistrer = async (e) => {
    e.preventDefault();
    const { equipement_id, titre, description, type, priorite, arret_production, date_prevue } = edition.f;
    toast(edition.id ? "Enregistrement de l'intervention en cours…" : "Création de l'intervention en cours…");
    try {
      if (edition.id) await api(`/interventions/${edition.id}`, { methode: "PATCH", corps: { equipement_id, titre, description: description || "", type, priorite, arret_production: !!arret_production, date_prevue: date_prevue || null } });
      else await api("/interventions", { methode: "POST", corps: { equipement_id, titre, description: description || null, type, priorite, arret_production: !!arret_production } });
      toast(edition.id ? "Intervention modifiée." : "Demande enregistrée.", "ok"); setEdition(null); charger();
    } catch (err) { toast(err.message, "erreur"); }
  };
  // Un demandeur ne modifie que sa propre demande non prise en charge ; le serveur le contrôle aussi.
  const modifiable = (o) => ["demande", "planifiee", "en_cours"].includes(o.statut) && (technique || (o.statut === "demande" && o.demandeur_id === moi.id));
  return (
    <>
      <Entete titre="Interventions" charger={charger} unite="intervention(s)">
        <Bouton nom="ajouter" variante="accent" onClick={() => ouvrir(null)}>Nouvelle intervention</Bouton></Entete>
      {erreur && <p className="erreur">{erreur}</p>}
      <div className="barre-filtre"><select value={filtreClient} onChange={(e) => setFiltreClient(e.target.value)} aria-label="Filtrer par client">
        <option value="">Tous les clients</option>{clientele.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}</select></div>
      <Tableau lignes={filtreClient ? lignes.filter((o) => clientDe(o)?.id === filtreClient) : lignes} vide="Aucune intervention." colonnes={[
        { titre: "Client", valeur: (o) => clientDe(o)?.nom || "" }, { titre: "N°", valeur: (o) => o.numero, rendu: (o) => <b className="ref">{o.numero}</b> }, { titre: "Équipement", valeur: (o) => o.equipement_code },
        { titre: "Titre", valeur: (o) => o.titre }, { titre: "Priorité", valeur: (o) => o.priorite, rendu: (o) => <span className={`badge p-${o.priorite}`}>{o.priorite === "urgente" && <Pico nom="urgent" taille={13} />}{o.priorite}</span> },
        { titre: "Statut", valeur: (o) => STATUTS[o.statut], rendu: (o) => <span className={`badge s-${o.statut}`}>{STATUTS[o.statut]}</span> }, { titre: "Créée le", valeur: (o) => o.cree_le, rendu: (o) => o.cree_le.slice(0, 10) },
        { titre: `Coût (${devise})`, valeur: (o) => o.cout_total, nombre: true, rendu: (o) => o.cout_total != null ? <span className="ok-texte">{o.cout_total.toLocaleString("fr-FR")}</span> : "—" },
        { titre: "Actions", action: true, valeur: () => null, rendu: (o) => (!technique && !modifiable(o)) ? null : (
          <span className="actions">
            {modifiable(o) && <BoutonIcone nom="modifier" titre="Modifier l'intervention" onClick={() => ouvrir(o)} />}
            {technique && o.statut === "demande" && <select defaultValue="" aria-label="Affecter à un technicien" style={{ height: 36, fontSize: ".82rem" }} onChange={(e) => e.target.value && agir(o, "planifier", { technicien_id: e.target.value })}>
              <option value="">Affecter à…</option>{techniciens.map((t) => <option key={t.id} value={t.id}>{t.nom}</option>)}</select>}
            {technique && ["demande", "planifiee"].includes(o.statut) && <BoutonIcone nom="demarrer" titre="Démarrer l'intervention" variante="accent" onClick={() => agir(o, "demarrer")} />}
            {technique && o.statut === "en_cours" && <BoutonIcone nom="ok" titre="Clôturer l'intervention" variante="primaire" onClick={() => setCloture({ ot: o, rapport: "", main_oeuvre: 0, piece_id: "", quantite: 1, pieces: [] })} />}
            {technique && ["demande", "planifiee", "en_cours"].includes(o.statut) && <BoutonIcone nom="non" titre="Annuler l'intervention" variante="danger" onClick={() => agir(o, "annuler")} />}
          </span>) }]} />
      {edition && <Fenetre titre={edition.id ? `Modifier ${edition.numero}` : "Nouvelle intervention"} sousTitre={edition.id ? edition.initial.titre : "Déclarez une panne ou un travail à faire"}
        icone="interventions" couleur="#2563eb" large onFermer={() => setEdition(null)} onSubmit={enregistrer}
        pied={<PiedEnregistrer modifie={modifie} onAnnuler={() => setEdition(null)} desactive={!modifie} libelle={edition.id ? "Enregistrer" : "Déclarer l'intervention"} />}>
        <Section titre="Quoi et où" icone="equipements" couleur="#2563eb" colonnes={1}>
          <Champ libelle="Équipement" icone="equipements" requis><select value={edition.f.equipement_id} required onChange={maj("equipement_id")}>
            <option value="">— Choisir un équipement —</option>{equipements.filter((e) => e.actif !== false || e.id === edition.f.equipement_id).map((e) => <option key={e.id} value={e.id}>{e.code} — {e.nom}</option>)}</select></Champ>
          <Champ libelle="Panne ou travail à faire" icone="interventions" requis><input value={edition.f.titre} minLength={3} maxLength={160} required onChange={maj("titre")} placeholder="Fuite d'huile sur le groupe" /></Champ>
          <Champ libelle="Description détaillée"><textarea value={edition.f.description} onChange={maj("description")} placeholder="Symptômes, circonstances, consignes…" /></Champ>
        </Section>
        <Section titre="Priorité et planning" icone="urgent" couleur="var(--accent)">
          <Champ libelle="Type" icone="categories"><select value={edition.f.type} onChange={maj("type")}><option value="corrective">Corrective</option><option value="preventive">Préventive</option><option value="amelioration">Amélioration</option></select></Champ>
          <Champ libelle="Priorité" icone="criticite"><select value={edition.f.priorite} onChange={maj("priorite")}>{["basse", "normale", "haute", "urgente"].map((p) => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}</select></Champ>
          {edition.id && <Champ libelle="Date prévue" icone="date" large><input type="date" value={edition.f.date_prevue} onChange={maj("date_prevue")} /></Champ>}
          <label className="case large"><input type="checkbox" checked={!!edition.f.arret_production} onChange={(e) => setEdition({ ...edition, f: { ...edition.f, arret_production: e.target.checked } })} /> <span><b>Arrêt de production</b> — l'équipement passe « en panne »</span></label>
        </Section>
      </Fenetre>}
      {cloture && <Fenetre titre={`Clôturer ${cloture.ot.numero}`} sousTitre={cloture.ot.titre} icone="ok" couleur="#12805c" onFermer={() => setCloture(null)}
        onSubmit={(e) => { e.preventDefault(); agir(cloture.ot, "cloturer", { rapport: cloture.rapport, cout_main_oeuvre: Number(cloture.main_oeuvre) || 0, pieces: cloture.pieces }); }}
        pied={<><span className="etat-modif">Le stock des pièces utilisées sera décrémenté.</span><div className="actions"><Bouton nom="fermer" onClick={() => setCloture(null)}>Annuler</Bouton><Bouton type="submit" nom="ok" variante="accent">Valider la clôture</Bouton></div></>}>
        <Section titre="Rapport d'intervention" icone="note" couleur="#2563eb" colonnes={1}>
          <Champ libelle="Travaux réalisés" requis><textarea value={cloture.rapport} onChange={(e) => setCloture({ ...cloture, rapport: e.target.value })} required minLength={3} placeholder="Ce qui a été fait, constats, recommandations…" /></Champ>
        </Section>
        <Section titre="Pièces utilisées" icone="piece" couleur="#c95f06">
          <Champ libelle="Pièce du stock" icone="piece"><select value={cloture.piece_id} onChange={(e) => setCloture({ ...cloture, piece_id: e.target.value })}>
            <option value="">— Choisir —</option>{pieces.filter((p) => p.actif !== false).map((p) => <option key={p.id} value={p.id}>{p.code} — {p.nom} (stock {p.stock})</option>)}</select></Champ>
          <Champ libelle="Quantité" icone="ref"><input type="number" min="0.01" step="any" value={cloture.quantite} onChange={(e) => setCloture({ ...cloture, quantite: e.target.value })} /></Champ>
          <div className="champ large"><Bouton nom="ajouter" onClick={() => cloture.piece_id && setCloture({ ...cloture, pieces: [...cloture.pieces, { piece_id: cloture.piece_id, quantite: Number(cloture.quantite) }], piece_id: "" })}>Ajouter la pièce</Bouton></div>
          {cloture.pieces.length > 0 && <div className="champ large liste-fiche">{cloture.pieces.map((p, i) => <div key={i} className="ligne-fiche"><div className="grand"><b>{pieces.find((x) => x.id === p.piece_id)?.nom}</b></div><span className="badge">× {p.quantite}</span>
            <BoutonIcone nom="supprimer" titre="Retirer" variante="danger" onClick={() => setCloture({ ...cloture, pieces: cloture.pieces.filter((_, j) => j !== i) })} /></div>)}</div>}
        </Section>
        <Section titre="Coût" icone="ref" couleur="#12805c" colonnes={1}>
          <Champ libelle={`Main d'œuvre (${devise})`} icone="ref"><input type="number" min="0" value={cloture.main_oeuvre} onChange={(e) => setCloture({ ...cloture, main_oeuvre: e.target.value })} /></Champ>
        </Section>
      </Fenetre>}
    </>
  );
}
