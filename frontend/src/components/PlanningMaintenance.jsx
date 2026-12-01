import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../lib/api.js";
import { useToast } from "./Toasts.jsx";
import { Bouton, BoutonIcone, Pico } from "./Pico.jsx";

// ====== PLANNING de maintenance : même données (GET /preventif/planning), deux vues ======
//  - CALENDRIER mensuel (comme l'agenda des rendez-vous de SAWALI) : une pastille par échéance ou intervention prévue, clic sur un jour = détail ;
//  - GANTT (comme ALBARKA) : une ligne par plan ou intervention, regroupées par client, barres sur une échelle de jours.
// Couleurs sobres + libellé écrit (jamais la couleur seule, règle 16) : vert = échéance préventive, bleu = intervention prévue, rouge = en retard.

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const JOURS = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const lire = (s) => { const [a, m, j] = s.split("-").map(Number); return new Date(a, m - 1, j); };
const plus = (d, n) => { const r = new Date(d); r.setDate(r.getDate() + n); return r; };
const lundi = (d) => plus(d, -((d.getDay() + 6) % 7));       // lundi de la semaine de d
const fr = (s) => lire(s).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

// Classe de couleur d'un événement
const classe = (e) => (e.en_retard ? "ev-retard" : e.type === "plan" ? "ev-plan" : "ev-iv");
const etiquette = (e) => (e.type === "plan" ? "Échéance préventive" : `Intervention ${e.statut === "en_cours" ? "en cours" : "prévue"}`) + (e.en_retard ? " — en retard" : "");

// Charge les événements d'une période ; `charger()` relit (bouton Actualiser, règle 17).
function usePlanning(du, au, clienteleId) {
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState("");
  const charger = useCallback(async () => {
    const q = `du=${du}&au=${au}${clienteleId ? `&clientele_id=${clienteleId}` : ""}`;
    const d = await api(`/preventif/planning?${q}`);
    setDonnees(d); setErreur("");
    return d.evenements.length;
  }, [du, au, clienteleId]);
  useEffect(() => { charger().catch((e) => setErreur(e.message)); }, [charger]);
  return { donnees, charger, erreur };
}

function Actualiser({ charger, libelle }) {
  const toast = useToast();
  return <BoutonIcone nom="actualiser" titre="Actualiser le planning" variante="contour" onClick={async () => {
    toast(`Actualisation du ${libelle} en cours…`);
    try { const n = await charger(); toast(`${libelle} : ${n} événement(s) relu(s).`, "ok"); } catch (e) { toast(`Échec de l'actualisation : ${e.message}`, "erreur"); }
  }} />;
}

const Legende = () => (
  <div className="legende" aria-label="Légende">
    <span><i className="pt ev-plan" /> Échéance préventive</span><span><i className="pt ev-iv" /> Intervention prévue</span><span><i className="pt ev-retard" /> En retard</span>
  </div>);

// ---------- CALENDRIER mensuel ----------
export function Calendrier({ clienteleId }) {
  const [mois, setMois] = useState(() => { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), 1); });
  const [jourChoisi, setJourChoisi] = useState(iso(new Date()));
  const debut = lundi(mois);
  const du = iso(debut), au = iso(plus(debut, 41));          // 6 semaines affichées
  const { donnees, charger, erreur } = usePlanning(du, au, clienteleId);
  const parJour = useMemo(() => { const m = {}; (donnees?.evenements || []).forEach((e) => { (m[e.date] ||= []).push(e); }); return m; }, [donnees]);
  const jours = Array.from({ length: 42 }, (_, i) => plus(debut, i));
  const aujourdhui = donnees?.aujourdhui || iso(new Date());
  const detail = parJour[jourChoisi] || [];
  const aller = (n) => setMois(new Date(mois.getFullYear(), mois.getMonth() + n, 1));
  return (
    <section className="planning">
      <div className="planning-barre">
        <BoutonIcone nom="precedent" titre="Mois précédent" variante="contour" onClick={() => aller(-1)} />
        <h3 className="planning-titre">{MOIS[mois.getMonth()]} {mois.getFullYear()}</h3>
        <BoutonIcone nom="suivant" titre="Mois suivant" variante="contour" onClick={() => aller(1)} />
        <Bouton nom="date" onClick={() => { const t = new Date(); setMois(new Date(t.getFullYear(), t.getMonth(), 1)); setJourChoisi(iso(t)); }}>Aujourd'hui</Bouton>
        <Actualiser charger={charger} libelle="calendrier" />
      </div>
      <Legende />
      {erreur && <p className="erreur">{erreur}</p>}
      <div className="cal" role="grid" aria-label="Calendrier de maintenance">
        {JOURS.map((j) => <div key={j} className="cal-jour-nom">{j}</div>)}
        {jours.map((d) => {
          const k = iso(d), evs = parJour[k] || [];
          return (
            <button key={k} type="button" role="gridcell" className={`cal-case ${d.getMonth() !== mois.getMonth() ? "autre" : ""} ${k === aujourdhui ? "auj" : ""} ${k === jourChoisi ? "choisi" : ""}`}
              onClick={() => setJourChoisi(k)} aria-label={`${fr(k)} : ${evs.length} événement(s)`}>
              <span className="cal-num">{d.getDate()}</span>
              {evs.slice(0, 3).map((e, i) => <span key={i} className={`ev ${classe(e)}`} title={`${e.titre} — ${e.equipement_nom || ""}`}>{e.titre}</span>)}
              {evs.length > 3 && <span className="cal-plus">+{evs.length - 3}</span>}
            </button>);
        })}
      </div>
      <div className="planning-detail">
        <h4><Pico nom="date" taille={16} /> {fr(jourChoisi)}</h4>
        {!detail.length ? <p className="vide">Aucune opération ce jour.</p> : (
          <ul>{detail.map((e, i) => (
            <li key={i}><span className={`pt ${classe(e)}`} aria-hidden="true" /><div><b>{e.titre}</b>
              <small>{etiquette(e)} · {e.equipement_nom || "Équipement"}{e.clientele_nom ? ` · ${e.clientele_nom}` : ""}{e.duree_jours > 1 ? ` · ${e.duree_jours} jours` : ""}</small></div></li>))}</ul>)}
      </div>
    </section>
  );
}

// ---------- GANTT ----------
const ECHELLES = { 30: "30 jours", 60: "60 jours", 90: "90 jours" };

export function Gantt({ clienteleId }) {
  const [debut, setDebut] = useState(() => lundi(new Date()));
  const [nb, setNb] = useState(60);
  const du = iso(debut), au = iso(plus(debut, nb - 1));
  const { donnees, charger, erreur } = usePlanning(du, au, clienteleId);
  const aujourdhui = donnees?.aujourdhui || iso(new Date());
  // Regroupement : client → lignes (un plan ou une intervention = une ligne, avec toutes ses barres)
  const groupes = useMemo(() => {
    const lignes = new Map();
    (donnees?.evenements || []).forEach((e) => {
      const cle = `${e.type}:${e.id}`;
      if (!lignes.has(cle)) lignes.set(cle, { cle, client: e.clientele_nom || "Sans client", libelle: `${e.equipement_nom || "Équipement"} — ${e.titre}`, barres: [] });
      lignes.get(cle).barres.push(e);
    });
    const g = new Map();
    [...lignes.values()].forEach((l) => { if (!g.has(l.client)) g.set(l.client, []); g.get(l.client).push(l); });
    return [...g.entries()].sort(([a], [b]) => (a === "Sans client") - (b === "Sans client") || a.localeCompare(b, "fr"));
  }, [donnees]);
  const x = (s) => ((lire(s) - debut) / 86400000) / nb * 100;                  // position en % sur l'échelle
  const jours = Array.from({ length: nb }, (_, i) => plus(debut, i));
  const lundis = jours.filter((d) => d.getDay() === 1);
  const posAuj = x(aujourdhui);
  return (
    <section className="planning">
      <div className="planning-barre">
        <BoutonIcone nom="precedent" titre="Période précédente" variante="contour" onClick={() => setDebut(plus(debut, -Math.round(nb / 2)))} />
        <h3 className="planning-titre">{lire(du).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} → {lire(au).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}</h3>
        <BoutonIcone nom="suivant" titre="Période suivante" variante="contour" onClick={() => setDebut(plus(debut, Math.round(nb / 2)))} />
        <Bouton nom="date" onClick={() => setDebut(lundi(new Date()))}>Aujourd'hui</Bouton>
        <select value={nb} onChange={(e) => setNb(+e.target.value)} aria-label="Échelle">{Object.entries(ECHELLES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
        <Actualiser charger={charger} libelle="diagramme de Gantt" />
      </div>
      <Legende />
      {erreur && <p className="erreur">{erreur}</p>}
      {donnees && !groupes.length ? <p className="vide">Aucune opération planifiée sur cette période.</p> : (
        <div className="gantt" style={{ "--nb": nb }}>
          <div className="gantt-ligne gantt-tete">
            <div className="gantt-lib">Équipement — opération</div>
            <div className="gantt-piste">{lundis.map((d) => <span key={iso(d)} className="gantt-tick" style={{ left: `${x(iso(d))}%` }}>{d.getDate()}/{d.getMonth() + 1}</span>)}</div>
          </div>
          {groupes.map(([client, lignes]) => (
            <div key={client}>
              <div className="gantt-groupe"><Pico nom="clientele" taille={14} /> {client} <small>({lignes.length})</small></div>
              {lignes.map((l) => (
                <div key={l.cle} className="gantt-ligne">
                  <div className="gantt-lib" title={l.libelle}>{l.libelle}</div>
                  <div className="gantt-piste">
                    {posAuj >= 0 && posAuj <= 100 && <i className="gantt-auj" style={{ left: `${posAuj}%` }} title="Aujourd'hui" />}
                    {l.barres.map((b, i) => {
                      const gauche = Math.max(0, x(b.date)), droite = Math.min(100, x(b.fin) + 100 / nb);
                      return <span key={i} className={`gantt-barre ${classe(b)}`} style={{ left: `${gauche}%`, width: `${Math.max(droite - gauche, 100 / nb)}%` }}
                        title={`${b.titre} — ${lire(b.date).toLocaleDateString("fr-FR")}${b.duree_jours > 1 ? ` → ${lire(b.fin).toLocaleDateString("fr-FR")}` : ""} · ${etiquette(b)}`} />;
                    })}
                  </div>
                </div>))}
            </div>))}
        </div>)}
    </section>
  );
}
