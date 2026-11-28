"""Utilisateurs d'un client (administrateur du client : crée techniciens et demandeurs)."""
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from db import SANS_ID, db
import pays as catalogue_pays
from outils import client_actif, exiger, maintenant, nouvel_id, pays_du_client
from routes.auth import public
from securite import hacher_mot_de_passe, mot_de_passe_temporaire

router = APIRouter(prefix="/utilisateurs", tags=["utilisateurs"])


class NouvelUtilisateur(BaseModel):
    nom: str
    email: str
    telephone: Optional[str] = None
    role: str = Field(pattern="^(admin|technicien|demandeur)$")
    mot_de_passe: str = Field(min_length=8)


@router.get("")
async def lister(cid: str = Depends(client_actif), _=Depends(exiger("admin", "technicien"))):
    # Les techniciens ont besoin de la liste pour les affectations
    return [public(u) async for u in db.users.find({"client_id": cid}, SANS_ID).sort("nom", 1)]


@router.post("", status_code=201)
async def creer(n: NouvelUtilisateur, cid: str = Depends(client_actif), _=Depends(exiger("admin"))):
    email = n.email.strip().lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(409, "Cet e-mail est déjà utilisé.")
    u = {"id": nouvel_id(), "client_id": cid, "nom": n.nom.strip(), "email": email, "telephone": catalogue_pays.normaliser_tel(n.telephone, await pays_du_client(cid)) or None,
         "role": n.role, "mdp": hacher_mot_de_passe(n.mot_de_passe), "actif": True, "cree_le": maintenant()}
    await db.users.insert_one(dict(u))
    return public(u)


@router.delete("/{uid}", status_code=204)
async def desactiver(uid: str, cid: str = Depends(client_actif), moi: dict = Depends(exiger("admin"))):
    if uid == moi["id"]:
        raise HTTPException(400, "Vous ne pouvez pas désactiver votre propre compte.")
    r = await db.users.update_one({"id": uid, "client_id": cid}, {"$set": {"actif": False}})
    if not r.matched_count:
        raise HTTPException(404, "Utilisateur introuvable.")


@router.post("/{uid}/reinitialiser-mot-de-passe")
async def reinitialiser(uid: str, cid: str = Depends(client_actif), moi: dict = Depends(exiger("admin"))):
    """Un mot de passe n'est jamais récupérable (il n'est stocké que haché) : on en génère un TEMPORAIRE, montré UNE seule fois à
    l'administrateur qui le transmet à la personne. À sa première connexion, elle doit en choisir un nouveau ; ses anciennes sessions sont fermées."""
    if uid == moi["id"]:
        raise HTTPException(400, "Pour votre propre compte, utilisez « Changer mon mot de passe ».")
    cible = await db.users.find_one({"id": uid, "client_id": cid, "actif": True}, SANS_ID)
    if not cible:
        raise HTTPException(404, "Utilisateur introuvable.")
    temporaire = mot_de_passe_temporaire()
    await db.users.update_one({"id": uid}, {"$set": {"mdp": hacher_mot_de_passe(temporaire), "doit_changer_mdp": True},
                                            "$inc": {"pv": 1}})
    # Trace de sécurité (qui, pour qui, quand) : jamais le mot de passe lui-même
    await db.journal_securite.insert_one({"id": nouvel_id(), "client_id": cid, "action": "reinitialisation_mot_de_passe",
                                          "par": moi["id"], "pour": uid, "le": maintenant()})
    return {"id": uid, "nom": cible["nom"], "email": cible["email"], "mot_de_passe_temporaire": temporaire}
