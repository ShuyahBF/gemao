"""CLÉS D'ACCÈS (WebAuthn : empreinte, visage, code du téléphone, clé de sécurité) : inscription depuis « Mon compte », connexion depuis la page de connexion.

Sans domaine défini par le super-administrateur : tout est désactivé (voir passkeys.py).
Cérémonies : le serveur donne un « défi » à usage unique (5 minutes), le navigateur le fait signer par l'authentificateur, le serveur vérifie la signature.
Le défi est gardé côté serveur et consommé à la première vérification (pas de rejeu)."""
from __future__ import annotations

import json
import time
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from webauthn import (generate_authentication_options, generate_registration_options, options_to_json,
                      verify_authentication_response, verify_registration_response)
from webauthn.helpers import base64url_to_bytes, bytes_to_base64url
from webauthn.helpers.exceptions import InvalidAuthenticationResponse, InvalidRegistrationResponse
from webauthn.helpers.structs import (AuthenticatorSelectionCriteria, PublicKeyCredentialDescriptor,
                                      ResidentKeyRequirement, UserVerificationRequirement)

import passkeys
from db import SANS_ID, db
from outils import exiger, maintenant, nouvel_id, utilisateur_courant
from routes.auth import public

router = APIRouter(prefix="/auth/passkey", tags=["passkey"])
reglage = APIRouter(prefix="/parametres", tags=["passkey"], dependencies=[Depends(exiger())])   # super-administrateur seul
VALIDITE_DEFI_S = 300


async def _exiger_domaine() -> str:
    dom = await passkeys.domaine_actif()
    if not dom:
        raise HTTPException(403, "Les clés d'accès ne sont pas activées : le super-administrateur doit d'abord définir le domaine (Paramètres → Connexion Sécurisée).")
    return dom


async def _creer_defi(type_: str, challenge: bytes, rp_id: str, user_id: Optional[str]) -> str:
    did = nouvel_id()
    await db.defis_webauthn.insert_one({"id": did, "type": type_, "challenge": bytes_to_base64url(challenge), "rp_id": rp_id, "user_id": user_id,
                                        "expire_s": time.time() + VALIDITE_DEFI_S,
                                        "expire_dt": datetime.now(timezone.utc) + timedelta(seconds=2 * VALIDITE_DEFI_S)})
    return did


async def _consommer_defi(did: str, type_: str, user_id: Optional[str] = None) -> dict:
    """Le défi est retiré dès la première vérification (réussie ou non) : impossible de rejouer une signature."""
    d = await db.defis_webauthn.find_one_and_delete({"id": did, "type": type_})
    if not d or d["expire_s"] < time.time() or (user_id and d.get("user_id") != user_id):
        raise HTTPException(400, "Demande expirée : recommencez.")
    return d


# --------------------------------------------------------------------------------------------- Réglage (super-administrateur)
class Domaine(BaseModel):
    domaine: str = ""


@reglage.get("/domaine-webauthn")
async def lire_domaine():
    return {"domaine": await passkeys.domaine_actif()}


@reglage.put("/domaine-webauthn")
async def definir_domaine(d: Domaine):
    """Domaine vide = clés d'accès désactivées. Changer de domaine rend inutilisables les clés enregistrées sous l'ancien."""
    try:
        dom = passkeys.normaliser_domaine(d.domaine)
    except ValueError as e:
        raise HTTPException(400, str(e))
    await db.parametres.update_one({"id": "global"}, {"$set": {"id": "global", "webauthn_domaine": dom}}, upsert=True)
    return {"domaine": dom}


# --------------------------------------------------------------------------------------------- État public
@router.get("/etat")
async def etat():
    """Le site n'affiche les boutons « clé d'accès » que si un domaine est défini."""
    dom = await passkeys.domaine_actif()
    return {"actif": bool(dom), "domaine": dom}


# --------------------------------------------------------------------------------------------- Inscription (compte connecté)
@router.post("/inscription/options")
async def inscription_options(u: dict = Depends(utilisateur_courant)):
    dom = await _exiger_domaine()
    existantes = [c async for c in db.passkeys.find({"user_id": u["id"], "rp_id": dom}, SANS_ID)]
    options = generate_registration_options(
        rp_id=dom, rp_name="GeMAO", user_id=u["id"].encode(), user_name=u["email"], user_display_name=u["nom"],
        authenticator_selection=AuthenticatorSelectionCriteria(resident_key=ResidentKeyRequirement.PREFERRED,
                                                               user_verification=UserVerificationRequirement.PREFERRED),
        exclude_credentials=[PublicKeyCredentialDescriptor(id=base64url_to_bytes(c["credential_id"])) for c in existantes])
    return {"defi_id": await _creer_defi("inscription", options.challenge, dom, u["id"]), "options": json.loads(options_to_json(options))}


class Inscription(BaseModel):
    defi_id: str
    credential: dict
    nom: str = Field(default="Cet appareil", max_length=60)


@router.post("/inscription/verifier", status_code=201)
async def inscription_verifier(i: Inscription, u: dict = Depends(utilisateur_courant)):
    dom = await _exiger_domaine()
    defi = await _consommer_defi(i.defi_id, "inscription", u["id"])
    try:
        v = verify_registration_response(credential=i.credential, expected_challenge=base64url_to_bytes(defi["challenge"]),
                                         expected_rp_id=dom, expected_origin=passkeys.origines_attendues(dom))
    except (InvalidRegistrationResponse, ValueError, KeyError):
        raise HTTPException(400, "Clé d'accès refusée : vérifiez que vous utilisez bien le site du domaine défini.")
    cid = bytes_to_base64url(v.credential_id)
    if await db.passkeys.find_one({"credential_id": cid}):
        raise HTTPException(409, "Cette clé d'accès est déjà enregistrée.")
    doc = {"id": nouvel_id(), "user_id": u["id"], "rp_id": dom, "credential_id": cid, "public_key": bytes_to_base64url(v.credential_public_key),
           "sign_count": v.sign_count, "nom": i.nom.strip() or "Cet appareil", "cree_le": maintenant(), "dernier_usage": None}
    await db.passkeys.insert_one(dict(doc))
    return {"id": doc["id"], "nom": doc["nom"]}


# --------------------------------------------------------------------------------------------- Connexion
class DemandeConnexion(BaseModel):
    email: Optional[str] = None      # facultatif : sans e-mail, le navigateur propose les clés d'accès de l'appareil


@router.post("/connexion/options")
async def connexion_options(d: DemandeConnexion):
    dom = await _exiger_domaine()
    permises = None
    if d.email:
        u = await db.users.find_one({"email": d.email.strip().lower(), "actif": True}, SANS_ID)
        cles = [c async for c in db.passkeys.find({"user_id": u["id"], "rp_id": dom}, SANS_ID)] if u else []
        # Compte inconnu ou sans clé : mêmes options « libres » (on ne révèle pas quels comptes existent)
        permises = [PublicKeyCredentialDescriptor(id=base64url_to_bytes(c["credential_id"])) for c in cles] or None
    options = generate_authentication_options(rp_id=dom, allow_credentials=permises, user_verification=UserVerificationRequirement.PREFERRED)
    return {"defi_id": await _creer_defi("connexion", options.challenge, dom, None), "options": json.loads(options_to_json(options))}


class VerificationConnexion(BaseModel):
    defi_id: str
    credential: dict


@router.post("/connexion/verifier")
async def connexion_verifier(v: VerificationConnexion):
    from securite import creer_jeton
    dom = await _exiger_domaine()
    defi = await _consommer_defi(v.defi_id, "connexion")
    refus = HTTPException(401, "Clé d'accès refusée.")
    cle = await db.passkeys.find_one({"credential_id": str(v.credential.get("id", "")), "rp_id": dom}, SANS_ID)
    u = await db.users.find_one({"id": cle["user_id"], "actif": True}, SANS_ID) if cle else None
    if not cle or not u:
        raise refus
    try:
        r = verify_authentication_response(credential=v.credential, expected_challenge=base64url_to_bytes(defi["challenge"]), expected_rp_id=dom,
                                           expected_origin=passkeys.origines_attendues(dom), credential_public_key=base64url_to_bytes(cle["public_key"]),
                                           credential_current_sign_count=cle["sign_count"])
    except (InvalidAuthenticationResponse, ValueError, KeyError):
        raise refus
    await db.passkeys.update_one({"id": cle["id"]}, {"$set": {"sign_count": r.new_sign_count, "dernier_usage": maintenant()}})
    client = await db.clients.find_one({"id": u["client_id"]}, SANS_ID) if u.get("client_id") else None
    if client and not client.get("actif", True):
        raise HTTPException(403, "Ce client est suspendu.")
    return {"jeton": creer_jeton(u["id"], u.get("pv", 0)), "utilisateur": public(u, client)}


# --------------------------------------------------------------------------------------------- Gestion (compte connecté)
@router.get("/liste")
async def liste(u: dict = Depends(utilisateur_courant)):
    dom = await passkeys.domaine_actif()
    return [{"id": c["id"], "nom": c["nom"], "cree_le": c["cree_le"], "dernier_usage": c.get("dernier_usage"), "utilisable": bool(dom) and c["rp_id"] == dom}
            async for c in db.passkeys.find({"user_id": u["id"]}, SANS_ID).sort("cree_le", -1)]


@router.delete("/{pid}", status_code=204)
async def supprimer(pid: str, u: dict = Depends(utilisateur_courant)):
    r = await db.passkeys.delete_one({"id": pid, "user_id": u["id"]})
    if not r.deleted_count:
        raise HTTPException(404, "Clé d'accès introuvable.")
