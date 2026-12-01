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


class ModifUtilisateur(BaseModel):
    """Modification d'un utilisateur : tout champ absent reste inchangé. `actif` = inactiver / réactiver."""
    nom: Optional[str] = Field(default=None, min_length=1, max_length=120)
    email: Optional[str] = None
    telephone: Optional[str] = None          # chaîne vide = retirer le numéro
    role: Optional[str] = Field(default=None, pattern="^(admin|technicien|demandeur)$")
    actif: Optional[bool] = None


async def _dernier_admin(cid: str, uid: str) -> bool:
    """Vrai si `uid` est le seul administrateur ACTIF du client (on ne le retire / rétrograde jamais : le client serait sans administrateur)."""
    autres = await db.users.count_documents({"client_id": cid, "role": "admin", "actif": {"$ne": False}, "id": {"$ne": uid}})
    return autres == 0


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


@router.patch("/{uid}")
async def modifier(uid: str, m: ModifUtilisateur, cid: str = Depends(client_actif), moi: dict = Depends(exiger("admin"))):
    """Modifie nom, e-mail, téléphone, rôle, actif. On ne change ni son propre rôle ni son propre statut ; le dernier administrateur reste."""
    cible = await db.users.find_one({"id": uid, "client_id": cid}, SANS_ID)
    if not cible:
        raise HTTPException(404, "Utilisateur introuvable.")
    champs = {k: v for k, v in m.model_dump().items() if v is not None}
    if uid == moi["id"] and (("role" in champs and champs["role"] != cible["role"]) or champs.get("actif") is False):
        raise HTTPException(400, "Vous ne pouvez pas changer votre propre rôle ni désactiver votre propre compte.")
    retire_admin = cible["role"] == "admin" and cible.get("actif", True) and (champs.get("role", "admin") != "admin" or champs.get("actif") is False)
    if retire_admin and await _dernier_admin(cid, uid):
        raise HTTPException(409, "C'est le dernier administrateur actif de ce client : il ne peut être ni rétrogradé ni désactivé.")
    if "email" in champs:
        champs["email"] = champs["email"].strip().lower()
        if "@" not in champs["email"] or await db.users.find_one({"email": champs["email"], "id": {"$ne": uid}}):
            raise HTTPException(409, "E-mail invalide ou déjà utilisé.")
    if "nom" in champs:
        champs["nom"] = champs["nom"].strip()
    if "telephone" in champs:
        champs["telephone"] = catalogue_pays.normaliser_tel(champs["telephone"], await pays_du_client(cid)) or None
    if not champs:
        return public(cible)
    ops = {"$set": champs}
    if any(k in champs for k in ("role", "actif", "email")) and (champs.get("role", cible["role"]) != cible["role"] or champs.get("actif") is False or champs.get("email", cible["email"]) != cible["email"]):
        ops["$inc"] = {"pv": 1}          # droits ou identité changés : ses sessions ouvertes sont fermées
    r = await db.users.find_one_and_update({"id": uid, "client_id": cid}, ops, projection=SANS_ID, return_document=True)
    return public(r)


@router.delete("/{uid}/definitif", status_code=204)
async def supprimer(uid: str, cid: str = Depends(client_actif), moi: dict = Depends(exiger())):
    """Suppression RÉSERVÉE au super-administrateur, seulement si la personne n'a AUCUNE donnée ; sinon on l'inactive."""
    cible = await db.users.find_one({"id": uid, "client_id": cid}, SANS_ID)
    if not cible:
        raise HTTPException(404, "Utilisateur introuvable.")
    if cible["role"] == "admin" and await _dernier_admin(cid, uid):
        raise HTTPException(409, "C'est le dernier administrateur de ce client.")
    if await db.interventions.find_one({"client_id": cid, "$or": [{"demandeur_id": uid}, {"technicien_id": uid}]}, {"_id": 1}) or \
       await db.journal_securite.find_one({"client_id": cid, "$or": [{"par": uid}, {"pour": uid}]}, {"_id": 1}):
        raise HTTPException(409, "Cette personne a déjà des données (interventions ou journal) : elle ne peut qu'être inactivée.")
    await db.users.delete_one({"id": uid, "client_id": cid})


@router.delete("/{uid}", status_code=204)
async def desactiver(uid: str, cid: str = Depends(client_actif), moi: dict = Depends(exiger("admin"))):
    if uid == moi["id"]:
        raise HTTPException(400, "Vous ne pouvez pas désactiver votre propre compte.")
    cible = await db.users.find_one({"id": uid, "client_id": cid}, SANS_ID)
    if cible and cible["role"] == "admin" and cible.get("actif", True) and await _dernier_admin(cid, uid):
        raise HTTPException(409, "C'est le dernier administrateur actif de ce client.")
    r = await db.users.update_one({"id": uid, "client_id": cid}, {"$set": {"actif": False}, "$inc": {"pv": 1}})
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
