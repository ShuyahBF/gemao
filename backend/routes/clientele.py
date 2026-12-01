"""CLIENTÈLE de l'entité : les clients FINAUX d'une société cliente de GeMAO (hôpitaux, laboratoires, entreprises, particuliers…)
dont elle entretient les équipements. Chaque entité a sa propre base de clientèle (isolée par client_id).
Ne pas confondre avec `routes/clients.py` (les sociétés clientes de GeMAO elles-mêmes)."""
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, ValidationError

import pays as catalogue_pays
from db import SANS_ID, db
from outils import client_actif, exiger, maintenant, nouvel_id, pays_du_client, utilisateur_courant

router = APIRouter(prefix="/clientele", tags=["clientele"], dependencies=[Depends(utilisateur_courant)])
TYPES = "^(entreprise|sante|laboratoire|administration|particulier|autre)$"      # liste finie (règle 10)


class Fiche(BaseModel):
    nom: str = Field(min_length=2, max_length=120)
    type: str = Field(default="entreprise", pattern=TYPES)
    adresse: Optional[str] = Field(default=None, max_length=300)
    ville: Optional[str] = Field(default=None, max_length=80)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)       # géolocalisation du site (degrés décimaux)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    contact_nom: Optional[str] = Field(default=None, max_length=120)
    contact_fonction: Optional[str] = Field(default=None, max_length=80)
    telephone: Optional[str] = Field(default=None, max_length=30)
    whatsapp: Optional[str] = Field(default=None, max_length=30)
    email: Optional[str] = Field(default=None, max_length=120)
    notes: Optional[str] = Field(default=None, max_length=2000)
    actif: bool = True


class ModifFiche(BaseModel):
    """Modification : tout champ absent reste inchangé (une chaîne vide efface un champ texte)."""
    nom: Optional[str] = Field(default=None, min_length=2, max_length=120)
    type: Optional[str] = Field(default=None, pattern=TYPES)
    adresse: Optional[str] = Field(default=None, max_length=300)
    ville: Optional[str] = Field(default=None, max_length=80)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    contact_nom: Optional[str] = Field(default=None, max_length=120)
    contact_fonction: Optional[str] = Field(default=None, max_length=80)
    telephone: Optional[str] = Field(default=None, max_length=30)
    whatsapp: Optional[str] = Field(default=None, max_length=30)
    email: Optional[str] = Field(default=None, max_length=120)
    notes: Optional[str] = Field(default=None, max_length=2000)
    actif: Optional[bool] = None


async def _normaliser(cid: str, champs: dict) -> dict:
    """Numéros au format international du pays de l'entité (le « 0 » après l'indicatif est conservé) ; e-mail en minuscules."""
    pays = await pays_du_client(cid)
    for k in ("telephone", "whatsapp"):
        if k in champs and champs[k] is not None:
            champs[k] = catalogue_pays.normaliser_tel(champs[k], pays) or None
    if champs.get("email"):
        champs["email"] = champs["email"].strip().lower()
    if "nom" in champs:
        champs["nom"] = champs["nom"].strip()
    return champs


@router.get("")
async def lister(inactifs: bool = True, cid: str = Depends(client_actif)):
    """Clientèle de l'entité avec, pour chaque fiche, le nombre d'équipements rattachés (une seule lecture groupée : pas de boucle N+1)."""
    f = {"client_id": cid} if inactifs else {"client_id": cid, "actif": {"$ne": False}}
    fiches = [c async for c in db.clientele.find(f, SANS_ID).sort("nom", 1)]
    compte: dict = {}
    async for e in db.equipements.find({"client_id": cid, "clientele_id": {"$ne": None}}, {"clientele_id": 1}):
        compte[e["clientele_id"]] = compte.get(e["clientele_id"], 0) + 1
    for c in fiches:
        c["nb_equipements"] = compte.get(c["id"], 0)
    return fiches


@router.post("", status_code=201)
async def creer(f: Fiche, cid: str = Depends(client_actif), _=Depends(exiger("admin", "technicien"))):
    doc = {"id": nouvel_id(), "client_id": cid, **await _normaliser(cid, f.model_dump()), "cree_le": maintenant()}
    if await db.clientele.find_one({"client_id": cid, "nom": doc["nom"]}, {"_id": 1}):
        raise HTTPException(409, "Un client de ce nom existe déjà.")
    await db.clientele.insert_one(dict(doc))
    doc["nb_equipements"] = 0
    return doc


@router.patch("/{fid}")
async def modifier(fid: str, m: ModifFiche, cid: str = Depends(client_actif), _=Depends(exiger("admin", "technicien"))):
    champs = await _normaliser(cid, {k: v for k, v in m.model_dump().items() if v is not None})
    if "nom" in champs and await db.clientele.find_one({"client_id": cid, "nom": champs["nom"], "id": {"$ne": fid}}, {"_id": 1}):
        raise HTTPException(409, "Un client de ce nom existe déjà.")
    r = await db.clientele.find_one_and_update({"id": fid, "client_id": cid}, {"$set": champs}, projection=SANS_ID, return_document=True) if champs else None
    if not r:
        raise HTTPException(404, "Client introuvable.")
    r["nb_equipements"] = await db.equipements.count_documents({"client_id": cid, "clientele_id": fid})
    return r


@router.delete("/{fid}", status_code=204)
async def supprimer(fid: str, cid: str = Depends(client_actif), _=Depends(exiger())):
    """Suppression RÉSERVÉE au super-administrateur, et seulement si aucun équipement n'y est rattaché : sinon on inactive la fiche."""
    if not await db.clientele.find_one({"id": fid, "client_id": cid}, {"_id": 1}):
        raise HTTPException(404, "Client introuvable.")
    if await db.equipements.find_one({"client_id": cid, "clientele_id": fid}, {"_id": 1}):
        raise HTTPException(409, "Des équipements sont rattachés à ce client : il ne peut qu'être inactivé.")
    await db.clientele.delete_one({"id": fid, "client_id": cid})


MAX_IMPORT = 500          # lignes par import (garde-fou)


class Import(BaseModel):
    lignes: list = Field(max_length=MAX_IMPORT)
    mettre_a_jour: bool = False       # true : un client de même nom est mis à jour ; false : il est ignoré


@router.post("/import")
async def importer(i: Import, cid: str = Depends(client_actif), _=Depends(exiger("admin", "technicien"))):
    """IMPORT EN LOT de la clientèle (lignes lues et vérifiées par l'écran). Chaque ligne est validée SÉPARÉMENT : une ligne fausse
    n'empêche pas les autres. Un client de même nom (casse ignorée) est ignoré, ou mis à jour si `mettre_a_jour`.
    Réponse : compteurs et, pour chaque ligne refusée ou ignorée, son numéro (1 = première ligne de données) et la raison."""
    connus = {c["nom"].lower(): c["id"] async for c in db.clientele.find({"client_id": cid}, {"id": 1, "nom": 1})}
    crees = maj = 0
    rejets = []
    for n, brut in enumerate(i.lignes, start=1):
        try:
            f = Fiche(**(brut if isinstance(brut, dict) else {}))
        except ValidationError as e:
            rejets.append({"ligne": n, "nom": (brut or {}).get("nom") if isinstance(brut, dict) else None,
                           "raison": "; ".join(f"{'.'.join(map(str, x['loc']))} : {x['msg']}" for x in e.errors())})
            continue
        champs = await _normaliser(cid, f.model_dump())
        existant = connus.get(champs["nom"].lower())
        if existant and not i.mettre_a_jour:
            rejets.append({"ligne": n, "nom": champs["nom"], "raison": "Existe déjà (ignoré)."})
        elif existant:
            # Mise à jour : seuls les champs RENSEIGNÉS dans le fichier remplacent ceux de la fiche (une cellule vide n'efface rien)
            garde = {k: v for k, v in champs.items() if v not in (None, "") and k != "actif"}
            await db.clientele.update_one({"id": existant, "client_id": cid}, {"$set": garde})
            maj += 1
        else:
            doc = {"id": nouvel_id(), "client_id": cid, **champs, "cree_le": maintenant()}
            await db.clientele.insert_one(dict(doc))
            connus[champs["nom"].lower()] = doc["id"]       # deux lignes du même nom dans le fichier : la seconde est un doublon
            crees += 1
    return {"crees": crees, "mis_a_jour": maj, "rejetes": len(rejets), "details": rejets[:100]}
