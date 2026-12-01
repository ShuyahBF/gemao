"""FICHIERS DES ÉQUIPEMENTS : photos, brochures et documentations (PDF), gardés en base, isolés par client.

Contrôles : type annoncé ET signature réelle du fichier (octets de début), taille maximale, nombre maximal par équipement.
Le fichier n'est servi qu'à une personne connectée du même client (jamais d'adresse publique), avec « nosniff »."""
import base64
import binascii
from urllib.parse import quote
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

from db import SANS_ID, db
from outils import client_actif, exiger, maintenant, nouvel_id, utilisateur_courant

router = APIRouter(tags=["fichiers"], dependencies=[Depends(utilisateur_courant)])
SIGNATURES = {"image/jpeg": b"\xff\xd8\xff", "image/png": b"\x89PNG", "image/webp": b"RIFF", "application/pdf": b"%PDF"}
TAILLE_MAX = {"photo": 3 * 1024 * 1024, "brochure": 8 * 1024 * 1024, "documentation": 8 * 1024 * 1024}
MAX_PAR_EQUIPEMENT = 40
CATEGORIES = "^(photo|brochure|documentation)$"


class Depot(BaseModel):
    nom: str = Field(min_length=1, max_length=160)
    type_mime: str
    categorie: str = Field(pattern=CATEGORIES)
    legende: Optional[str] = Field(default=None, max_length=200)
    contenu: str                                   # contenu du fichier encodé en base64


def _meta(f: dict) -> dict:
    return {k: v for k, v in f.items() if k not in ("contenu", "_id")}


@router.post("/equipements/{eid}/fichiers", status_code=201)
async def deposer(eid: str, d: Depot, cid: str = Depends(client_actif), u: dict = Depends(exiger("admin", "technicien"))):
    if not await db.equipements.find_one({"id": eid, "client_id": cid}, {"_id": 1}):
        raise HTTPException(404, "Équipement introuvable.")
    if d.type_mime not in SIGNATURES or (d.categorie == "photo" and d.type_mime == "application/pdf"):
        raise HTTPException(400, "Type de fichier non accepté (photos JPEG, PNG, WebP ; documents PDF ou images).")
    try:
        octets = base64.b64decode(d.contenu, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(400, "Contenu du fichier illisible.")
    if not octets.startswith(SIGNATURES[d.type_mime]):
        raise HTTPException(400, "Le fichier ne correspond pas au type annoncé.")
    if len(octets) > TAILLE_MAX[d.categorie]:
        raise HTTPException(413, f"Fichier trop volumineux (maximum {TAILLE_MAX[d.categorie] // (1024 * 1024)} Mo).")
    if await db.fichiers.count_documents({"client_id": cid, "equipement_id": eid}) >= MAX_PAR_EQUIPEMENT:
        raise HTTPException(409, f"Limite atteinte : {MAX_PAR_EQUIPEMENT} fichiers par équipement.")
    doc = {"id": nouvel_id(), "client_id": cid, "equipement_id": eid, "categorie": d.categorie, "nom": d.nom.strip(), "type_mime": d.type_mime,
           "taille": len(octets), "legende": (d.legende or "").strip() or None, "contenu": octets, "par": u["id"], "cree_le": maintenant()}
    await db.fichiers.insert_one(dict(doc))
    return _meta(doc)


@router.get("/equipements/{eid}/fichiers")
async def lister_equipement(eid: str, categorie: Optional[str] = None, cid: str = Depends(client_actif)):
    f = {"client_id": cid, "equipement_id": eid, **({"categorie": categorie} if categorie else {})}
    return [x async for x in db.fichiers.find(f, {"contenu": 0, "_id": 0}).sort("cree_le", -1)]


@router.get("/fichiers")
async def catalogue(categorie: Optional[str] = None, cid: str = Depends(client_actif)):
    """Catalogue du client : tous les fichiers de tous ses équipements, avec le code et le nom de l'équipement."""
    f = {"client_id": cid, **({"categorie": categorie} if categorie else {})}
    lignes = [x async for x in db.fichiers.find(f, {"contenu": 0, "_id": 0}).sort("cree_le", -1).limit(1000)]
    eqs = {e["id"]: e async for e in db.equipements.find({"client_id": cid}, {"id": 1, "code": 1, "nom": 1, "_id": 0})}
    return [{**x, "equipement_code": eqs.get(x["equipement_id"], {}).get("code"), "equipement_nom": eqs.get(x["equipement_id"], {}).get("nom")} for x in lignes]


@router.get("/fichiers/{fid}")
async def lire(fid: str, cid: str = Depends(client_actif)):
    f = await db.fichiers.find_one({"id": fid, "client_id": cid}, SANS_ID)
    if not f:
        raise HTTPException(404, "Fichier introuvable.")
    return Response(content=bytes(f["contenu"]), media_type=f["type_mime"], headers={
        "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600",
        "Content-Disposition": "inline; filename*=UTF-8''" + quote(f["nom"])})


@router.delete("/fichiers/{fid}", status_code=204)
async def supprimer(fid: str, cid: str = Depends(client_actif), _=Depends(exiger("admin", "technicien"))):
    r = await db.fichiers.delete_one({"id": fid, "client_id": cid})
    if not r.deleted_count:
        raise HTTPException(404, "Fichier introuvable.")
