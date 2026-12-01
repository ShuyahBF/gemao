"""MAINTENANCE PRÉVENTIVE : plans périodiques par équipement ; la génération crée les OT échus."""
import asyncio
import whatsapp
from datetime import date, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from db import SANS_ID, db
from outils import client_actif, date_locale, exiger, maintenant, nouvel_id, utilisateur_courant
from routes.interventions import Demande, creer_ot

router = APIRouter(prefix="/preventif", tags=["preventif"], dependencies=[Depends(utilisateur_courant)])


class Plan(BaseModel):
    equipement_id: str
    titre: str = Field(min_length=3)
    periodicite_jours: int = Field(ge=1, le=3650)
    prochaine_date: Optional[str] = None      # AAAA-MM-JJ ; aujourd'hui + périodicité si absent
    duree_jours: int = Field(default=1, ge=1, le=60)      # durée de l'opération (barre du diagramme de Gantt)
    prevenir_client: bool = True                           # prévient le client par WhatsApp quand l'échéance est générée


class ModifPlan(BaseModel):
    titre: Optional[str] = Field(default=None, min_length=3)
    periodicite_jours: Optional[int] = Field(default=None, ge=1, le=3650)
    prochaine_date: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    actif: Optional[bool] = None            # false = inactivé, true = réactivé
    duree_jours: Optional[int] = Field(default=None, ge=1, le=60)
    prevenir_client: Optional[bool] = None


@router.get("")
async def lister(inactifs: bool = False, cid: str = Depends(client_actif)):
    """Plans actifs ; avec ?inactifs=true, les plans inactivés sont listés aussi (pour les réactiver)."""
    f = {"client_id": cid} if inactifs else {"client_id": cid, "actif": True}
    return [p async for p in db.plans.find(f, SANS_ID).sort("prochaine_date", 1)]


MAX_OCCURRENCES = 400       # garde-fou : un plan quotidien sur deux ans ne produit pas plus d'événements que cela


def _parse(d: str) -> date:
    try:
        return date.fromisoformat(d)
    except (TypeError, ValueError):
        raise HTTPException(400, "Date invalide (format AAAA-MM-JJ).")


@router.get("/planning")
async def planning(du: str, au: str, clientele_id: Optional[str] = None, cid: str = Depends(client_actif)):
    """Événements de maintenance entre deux dates, pour le CALENDRIER et le diagramme de GANTT :
    - les échéances des plans préventifs actifs (prochaine date, puis tous les N jours) ;
    - les interventions encore ouvertes qui ont une date prévue.
    Lectures groupées (plans, équipements, clientèle, interventions) : aucune boucle N+1. `?clientele_id=` filtre sur un client final."""
    debut, fin = _parse(du), _parse(au)
    if fin < debut or (fin - debut).days > 400:
        raise HTTPException(400, "Période invalide (400 jours au plus).")
    plans, equipements, clientele, ots = await asyncio.gather(
        db.plans.find({"client_id": cid, "actif": True}, SANS_ID).to_list(None),
        db.equipements.find({"client_id": cid}, SANS_ID).to_list(None),
        db.clientele.find({"client_id": cid}, SANS_ID).to_list(None),
        db.interventions.find({"client_id": cid, "statut": {"$in": ["demande", "planifiee", "en_cours"]},
                               "date_prevue": {"$gte": debut.isoformat(), "$lte": fin.isoformat()}}, SANS_ID).to_list(None))
    eq = {e["id"]: e for e in equipements}
    cl = {c["id"]: c for c in clientele}
    aujourdhui = (await date_locale(cid)).isoformat()
    evenements = []

    def ajouter(type_, ident, titre, eqp, jour: date, duree: int, **plus):
        client = cl.get(eqp.get("clientele_id")) if eqp else None
        if clientele_id and (not client or client["id"] != clientele_id):
            return
        evenements.append({"type": type_, "id": ident, "titre": titre, "equipement_id": eqp.get("id") if eqp else None,
                           "equipement_nom": eqp.get("nom") if eqp else None, "clientele_id": client["id"] if client else None,
                           "clientele_nom": client["nom"] if client else None, "date": jour.isoformat(),
                           "fin": (jour + timedelta(days=duree - 1)).isoformat(), "duree_jours": duree,
                           "en_retard": jour.isoformat() < aujourdhui, **plus})

    for p in plans:
        e = eq.get(p["equipement_id"])
        if not e or e.get("actif", True) is False:
            continue
        jour, n = _parse(p["prochaine_date"]), 0
        while jour <= fin and n < MAX_OCCURRENCES:
            if jour >= debut:
                ajouter("plan", p["id"], p["titre"], e, jour, p.get("duree_jours", 1), periodicite_jours=p["periodicite_jours"])
            jour, n = jour + timedelta(days=p["periodicite_jours"]), n + 1
    for o in ots:
        e = eq.get(o["equipement_id"])
        ajouter("intervention", o["id"], f"{o['numero']} — {o['titre']}", e or {"id": o["equipement_id"], "nom": o.get("equipement_nom")},
                _parse(o["date_prevue"]), 1, statut=o["statut"], numero=o["numero"], preventive=o.get("type") == "preventive")
    evenements.sort(key=lambda x: (x["date"], x["titre"]))
    return {"du": debut.isoformat(), "au": fin.isoformat(), "aujourdhui": aujourdhui, "evenements": evenements}


@router.patch("/{pid}")
async def modifier(pid: str, m: ModifPlan, cid: str = Depends(client_actif), _=Depends(exiger("admin", "technicien"))):
    champs = {k: v for k, v in m.model_dump().items() if v is not None}
    r = await db.plans.find_one_and_update({"id": pid, "client_id": cid}, {"$set": champs}, projection=SANS_ID, return_document=True) if champs else None
    if not r:
        raise HTTPException(404, "Plan introuvable.")
    return r


@router.post("", status_code=201)
async def creer(p: Plan, cid: str = Depends(client_actif), _=Depends(exiger("admin", "technicien"))):
    eq = await db.equipements.find_one({"id": p.equipement_id, "client_id": cid}, SANS_ID)
    if not eq:
        raise HTTPException(404, "Équipement introuvable.")
    prochaine = p.prochaine_date or ((await date_locale(cid)) + timedelta(days=p.periodicite_jours)).isoformat()
    doc = {"id": nouvel_id(), "client_id": cid, "equipement_id": eq["id"], "equipement_nom": eq["nom"], "titre": p.titre,
           "periodicite_jours": p.periodicite_jours, "prochaine_date": prochaine, "duree_jours": p.duree_jours, "prevenir_client": p.prevenir_client, "actif": True, "cree_le": maintenant()}
    await db.plans.insert_one(dict(doc))
    return doc


async def _prevenir_client(cid: str, plan: dict, eq: dict, ot: dict, jour: str) -> None:
    """WhatsApp au CLIENT FINAL de l'équipement quand l'échéance est générée (arrière-plan : règle 7). Rien si le plan est réglé sur « ne pas prévenir »,
    si l'équipement n'a pas de client, ou si le client n'a ni WhatsApp ni téléphone. La règle « numéro de la clientèle » est appliquée par whatsapp.envoyer."""
    if plan.get("prevenir_client", True) is False or not eq.get("clientele_id"):
        return
    fiche = await db.clientele.find_one({"id": eq["clientele_id"], "client_id": cid, "actif": {"$ne": False}}, SANS_ID)
    numero = (fiche or {}).get("whatsapp") or (fiche or {}).get("telephone")
    client = await db.clients.find_one({"id": cid}, SANS_ID)
    if not numero or not client or client.get("wa_actif", True) is False:
        return
    texte = (f"GeMAO — {client['nom']} : maintenance préventive « {plan['titre']} » sur {eq['nom']} ({eq['code']}) à effectuer le {jour[8:10]}/{jour[5:7]}/{jour[:4]}. "
             f"Référence {ot['numero']}.")
    whatsapp.en_arriere_plan(whatsapp.envoyer(client, numero, texte, ot["numero"]))


@router.post("/generer")
async def generer(cid: str = Depends(client_actif), u: dict = Depends(exiger("admin", "technicien"))):
    """Crée un OT préventif pour chaque plan échu (date <= aujourd'hui) puis avance la prochaine date.
    Rattrapage : la prochaine date repart d'AUJOURD'HUI (pas de rafale d'OT après une longue pause)."""
    jour = await date_locale(cid)                    # date du jour dans le fuseau du pays du client
    aujourdhui = jour.isoformat()
    crees = []
    async for plan in db.plans.find({"client_id": cid, "actif": True, "prochaine_date": {"$lte": aujourdhui}}, SANS_ID):
        eq = await db.equipements.find_one({"id": plan["equipement_id"], "client_id": cid}, {"actif": 1, "nom": 1, "code": 1, "clientele_id": 1})
        if not eq or eq.get("actif", True) is False:
            continue                         # équipement inactif ou supprimé : aucune intervention générée
        # Réservation atomique du plan : deux clics simultanés ne créent pas deux OT
        suivante = (jour + timedelta(days=plan["periodicite_jours"])).isoformat()
        r = await db.plans.update_one({"id": plan["id"], "prochaine_date": plan["prochaine_date"]}, {"$set": {"prochaine_date": suivante}})
        if r.modified_count:
            ot = await creer_ot(cid, u["id"], Demande(equipement_id=plan["equipement_id"], titre=plan["titre"],
                                                       type="preventive", priorite="normale"), source="preventif")
            crees.append(ot["numero"])
            await _prevenir_client(cid, plan, eq, ot, aujourdhui)
    return {"crees": crees, "nombre": len(crees)}


@router.delete("/{pid}", status_code=204)
async def desactiver(pid: str, cid: str = Depends(client_actif), _=Depends(exiger("admin", "technicien"))):
    await db.plans.update_one({"id": pid, "client_id": cid}, {"$set": {"actif": False}})
