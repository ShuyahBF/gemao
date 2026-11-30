"""MAINTENANCE PRÉVENTIVE : plans périodiques par équipement ; la génération crée les OT échus."""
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


class ModifPlan(BaseModel):
    titre: Optional[str] = Field(default=None, min_length=3)
    periodicite_jours: Optional[int] = Field(default=None, ge=1, le=3650)
    prochaine_date: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    actif: Optional[bool] = None            # false = inactivé, true = réactivé


@router.get("")
async def lister(inactifs: bool = False, cid: str = Depends(client_actif)):
    """Plans actifs ; avec ?inactifs=true, les plans inactivés sont listés aussi (pour les réactiver)."""
    f = {"client_id": cid} if inactifs else {"client_id": cid, "actif": True}
    return [p async for p in db.plans.find(f, SANS_ID).sort("prochaine_date", 1)]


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
           "periodicite_jours": p.periodicite_jours, "prochaine_date": prochaine, "actif": True, "cree_le": maintenant()}
    await db.plans.insert_one(dict(doc))
    return doc


@router.post("/generer")
async def generer(cid: str = Depends(client_actif), u: dict = Depends(exiger("admin", "technicien"))):
    """Crée un OT préventif pour chaque plan échu (date <= aujourd'hui) puis avance la prochaine date.
    Rattrapage : la prochaine date repart d'AUJOURD'HUI (pas de rafale d'OT après une longue pause)."""
    jour = await date_locale(cid)                    # date du jour dans le fuseau du pays du client
    aujourdhui = jour.isoformat()
    crees = []
    async for plan in db.plans.find({"client_id": cid, "actif": True, "prochaine_date": {"$lte": aujourdhui}}, SANS_ID):
        eq = await db.equipements.find_one({"id": plan["equipement_id"], "client_id": cid}, {"actif": 1})
        if not eq or eq.get("actif", True) is False:
            continue                         # équipement inactif ou supprimé : aucune intervention générée
        # Réservation atomique du plan : deux clics simultanés ne créent pas deux OT
        suivante = (jour + timedelta(days=plan["periodicite_jours"])).isoformat()
        r = await db.plans.update_one({"id": plan["id"], "prochaine_date": plan["prochaine_date"]}, {"$set": {"prochaine_date": suivante}})
        if r.modified_count:
            ot = await creer_ot(cid, u["id"], Demande(equipement_id=plan["equipement_id"], titre=plan["titre"],
                                                       type="preventive", priorite="normale"), source="preventif")
            crees.append(ot["numero"])
    return {"crees": crees, "nombre": len(crees)}


@router.delete("/{pid}", status_code=204)
async def desactiver(pid: str, cid: str = Depends(client_actif), _=Depends(exiger("admin", "technicien"))):
    await db.plans.update_one({"id": pid, "client_id": cid}, {"$set": {"actif": False}})
