"""CLIENTS (locataires : Alpha, Beta…) et leurs CLÉS HMAC SAWALI — réservé au super-administrateur.

Chaque client a son émetteur SAWALI (X-Emetteur) et sa clé HMAC : créée avec le client, visible UNE seule
fois, remplaçable par rotation. Les données de chaque client sont isolées (toutes les collections portent client_id).
"""
import re
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

import hmac_sawali
import pays as catalogue_pays
from db import SANS_ID, db
from outils import exiger, maintenant, nouvel_id, slug
from securite import hacher_mot_de_passe

router = APIRouter(prefix="/clients", tags=["clients"], dependencies=[Depends(exiger())])  # exiger() = super_admin seul


class NouveauClient(BaseModel):
    nom: str = Field(min_length=2, max_length=80)
    pays: str = Field(default=catalogue_pays.DEFAUT, min_length=2, max_length=2)   # code ISO (liste : GET /api/pays)
    code: Optional[str] = None            # « alpha » ; déduit du nom si absent
    emetteur: Optional[str] = None        # émetteur SAWALI ; « gemao-<code> » si absent
    admin_nom: str
    admin_email: str
    admin_mot_de_passe: str = Field(min_length=8)
    admin_telephone: Optional[str] = None
    cle_hmac: Optional[str] = None        # clé GÉNÉRÉE PAR SAWALI pour cet émetteur ; vide = GeMAO en génère une


def cle_valide(cle: Optional[str]) -> str:
    """Clé collée depuis SAWALI : espaces de bord retirés, 16 caractères au moins, sans espace ni retour à la ligne."""
    c = (cle or "").strip()
    if len(c) < 16 or re.search(r"\s", c):
        raise HTTPException(400, "Clé HMAC invalide : copiez-la telle quelle depuis SAWALI (16 caractères au moins, sans espace).")
    return c


class CleSawali(BaseModel):
    cle: str


class ModifClient(BaseModel):
    nom: Optional[str] = None
    actif: Optional[bool] = None
    wa_actif: Optional[bool] = None
    emetteur: Optional[str] = None
    pays: Optional[str] = Field(default=None, min_length=2, max_length=2)


def vue(c: dict) -> dict:
    """Client SANS la clé (ni chiffrée) : seulement l'empreinte pour la reconnaître."""
    return {k: c.get(k) for k in ("id", "nom", "code", "pays", "emetteur", "actif", "wa_actif", "cle_hmac_empreinte", "cree_le")} | {"devise": catalogue_pays.info(c.get("pays"))["symbole"]}


@router.get("")
async def lister():
    return [vue(c) async for c in db.clients.find({}, SANS_ID).sort("nom", 1)]


@router.post("", status_code=201)
async def creer(n: NouveauClient):
    if not catalogue_pays.existe(n.pays):
        raise HTTPException(400, "Pays inconnu.")
    code = slug(n.code or n.nom)
    if not code:
        raise HTTPException(400, "Code client invalide.")
    if await db.clients.find_one({"code": code}):
        raise HTTPException(409, "Ce code client existe déjà.")
    if await db.users.find_one({"email": n.admin_email.strip().lower()}):
        raise HTTPException(409, "Cet e-mail est déjà utilisé.")
    fournie = cle_valide(n.cle_hmac) if (n.cle_hmac or "").strip() else None
    cle = fournie or hmac_sawali.generer_cle()
    client = {"id": nouvel_id(), "nom": n.nom.strip(), "code": code, "pays": n.pays.upper(), "emetteur": (n.emetteur or f"gemao-{code}"),
              "actif": True, "wa_actif": True, "cree_le": maintenant(), **hmac_sawali.champs_cle(cle)}
    await db.clients.insert_one(dict(client))
    await db.users.insert_one({"id": nouvel_id(), "client_id": client["id"], "nom": n.admin_nom.strip(),
                               "email": n.admin_email.strip().lower(), "telephone": catalogue_pays.normaliser_tel(n.admin_telephone, n.pays) or None, "role": "admin",
                               "mdp": hacher_mot_de_passe(n.admin_mot_de_passe), "actif": True, "cree_le": maintenant()})
    if fournie:     # clé venue de SAWALI : rien à noter, on ne la renvoie pas
        return {**vue(client), "cle_fournie": True, "url_retour": f"/webhooks/sawali/{code}"}
    # La clé générée par GeMAO n'apparaît QUE dans cette réponse
    return {**vue(client), "cle_hmac": cle, "url_retour": f"/webhooks/sawali/{code}",
            "avertissement": "Notez cette clé maintenant : elle ne sera plus jamais affichée. Saisissez-la dans SAWALI (émetteur ci-dessus)."}


@router.patch("/{cid}")
async def modifier(cid: str, m: ModifClient):
    champs = {k: v for k, v in m.model_dump().items() if v is not None}
    if not champs:
        raise HTTPException(400, "Rien à modifier.")
    if "pays" in champs:
        if not catalogue_pays.existe(champs["pays"]):
            raise HTTPException(400, "Pays inconnu.")
        champs["pays"] = champs["pays"].upper()
    if "nom" in champs:
        champs["nom"] = champs["nom"].strip()
        if len(champs["nom"]) < 2:
            raise HTTPException(400, "Nom trop court.")
    r = await db.clients.find_one_and_update({"id": cid}, {"$set": champs}, projection=SANS_ID, return_document=True)
    if not r:
        raise HTTPException(404, "Client introuvable.")
    return vue(r)


@router.delete("/{cid}", status_code=204)
async def supprimer(cid: str):
    """Supprime un client SANS donnée (réservé au super-administrateur). Dès qu'il a des données, on le SUSPEND (actif = false)."""
    if not await db.clients.find_one({"id": cid}, {"_id": 1}):
        raise HTTPException(404, "Client introuvable.")
    for coll in ("equipements", "pieces", "interventions", "plans", "mouvements"):
        if await db[coll].find_one({"client_id": cid}, {"_id": 1}):
            raise HTTPException(409, "Ce client a déjà des données : il ne peut qu'être suspendu.")
    if await db.users.count_documents({"client_id": cid}) > 1:
        raise HTTPException(409, "Ce client a plusieurs utilisateurs : il ne peut qu'être suspendu.")
    await db.users.delete_many({"client_id": cid})      # son administrateur de départ
    await db.clients.delete_one({"id": cid})


@router.put("/{cid}/cle-hmac")
async def saisir_cle(cid: str, c: CleSawali):
    """Enregistre la clé HMAC GÉNÉRÉE PAR SAWALI pour l'émetteur de ce client (chiffrée en base, jamais renvoyée)."""
    r = await db.clients.find_one_and_update({"id": cid}, {"$set": hmac_sawali.champs_cle(cle_valide(c.cle))},
                                             projection=SANS_ID, return_document=True)
    if not r:
        raise HTTPException(404, "Client introuvable.")
    return vue(r)


@router.post("/{cid}/rotation-cle")
async def rotation(cid: str):
    """Remplace la clé HMAC (ancienne invalidée aussitôt). La nouvelle est montrée une seule fois."""
    cle = hmac_sawali.generer_cle()
    r = await db.clients.find_one_and_update({"id": cid}, {"$set": hmac_sawali.champs_cle(cle)},
                                             projection=SANS_ID, return_document=True)
    if not r:
        raise HTTPException(404, "Client introuvable.")
    return {**vue(r), "cle_hmac": cle, "avertissement": "Ancienne clé invalidée. Mettez à jour SAWALI avec cette nouvelle clé."}


# Catalogue des pays (liste déroulante de l'écran) : public, aucune donnée sensible
pays_router = APIRouter(tags=["pays"])


@pays_router.get("/pays")
async def liste_pays():
    return catalogue_pays.liste()
