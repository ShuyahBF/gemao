"""Connexion et profil."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from db import SANS_ID, db
import pays as catalogue_pays
from outils import utilisateur_sans_blocage
from securite import creer_jeton, hacher_mot_de_passe, verifier_mot_de_passe

router = APIRouter(prefix="/auth", tags=["auth"])


class Connexion(BaseModel):
    email: str
    mot_de_passe: str


def public(u: dict, client: dict | None = None) -> dict:
    """Utilisateur sans secret (jamais de mot de passe haché)."""
    return {k: u.get(k) for k in ("id", "nom", "email", "telephone", "role", "client_id")} | {"doit_changer_mdp": bool(u.get("doit_changer_mdp"))} | (
        {"client": {"id": client["id"], "nom": client["nom"], "code": client["code"], "pays": client.get("pays") or "BF",
                                                  "devise": catalogue_pays.info(client.get("pays"))["symbole"]}} if client else {})


@router.post("/connexion")
async def connexion(c: Connexion):
    u = await db.users.find_one({"email": c.email.strip().lower(), "actif": True}, SANS_ID)
    # Même message pour « inconnu » et « mauvais mot de passe » : on ne révèle pas quels comptes existent
    if not u or not verifier_mot_de_passe(c.mot_de_passe, u["mdp"]):
        raise HTTPException(401, "E-mail ou mot de passe incorrect.")
    client = await db.clients.find_one({"id": u.get("client_id")}, SANS_ID) if u.get("client_id") else None
    if client and not client.get("actif", True):
        raise HTTPException(403, "Ce client est suspendu.")
    return {"jeton": creer_jeton(u["id"], u.get("pv", 0)), "utilisateur": public(u, client)}


@router.get("/moi")
async def moi(u: dict = Depends(utilisateur_sans_blocage)):
    client = await db.clients.find_one({"id": u.get("client_id")}, SANS_ID) if u.get("client_id") else None
    return public(u, client)


class ChangementMdp(BaseModel):
    ancien: str
    nouveau: str


@router.post("/changer-mot-de-passe")
async def changer_mot_de_passe(c: ChangementMdp, u: dict = Depends(utilisateur_sans_blocage)):
    """Changement par l'utilisateur lui-même (obligatoire après une réinitialisation). Renvoie un nouveau jeton."""
    if not verifier_mot_de_passe(c.ancien, u["mdp"]):
        raise HTTPException(401, "Mot de passe actuel incorrect.")
    if len(c.nouveau) < 8:
        raise HTTPException(400, "Le nouveau mot de passe doit avoir 8 caractères au moins.")
    if c.nouveau == c.ancien:
        raise HTTPException(400, "Le nouveau mot de passe doit être différent de l'actuel.")
    pv = u.get("pv", 0) + 1                        # les autres sessions ouvertes sont invalidées
    await db.users.update_one({"id": u["id"]}, {"$set": {"mdp": hacher_mot_de_passe(c.nouveau), "doit_changer_mdp": False, "pv": pv}})
    return {"jeton": creer_jeton(u["id"], pv)}
