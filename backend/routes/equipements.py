"""ÉQUIPEMENTS (parc de machines / installations) d'un client, avec historique des interventions."""
import calendar
from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, ValidationError

from db import SANS_ID, db
from routes.referentiel import enrichir
from outils import client_actif, date_locale, exiger, maintenant, nouvel_id, utilisateur_courant

router = APIRouter(prefix="/equipements", tags=["equipements"], dependencies=[Depends(utilisateur_courant)])
ETATS = "^(en_service|en_panne|hors_service)$"


DATE = r"^(\d{4}-\d{2}-\d{2})?$"          # AAAA-MM-JJ, ou vide pour effacer


class PieceLiee(BaseModel):
    """Pièce de rechange rattachée à l'équipement, avec son cycle de remplacement (en mois)."""
    piece_id: str
    quantite: float = Field(default=1, gt=0)
    cycle_mois: Optional[int] = Field(default=None, ge=1, le=600)
    note: Optional[str] = Field(default=None, max_length=200)


class Equipement(BaseModel):
    code: str = Field(min_length=1, max_length=40)
    nom: str = Field(min_length=1, max_length=120)
    localisation: Optional[str] = None
    categorie: Optional[str] = None
    criticite: str = Field(default="normale", pattern="^(basse|normale|haute)$")
    etat: str = Field(default="en_service", pattern=ETATS)
    actif: bool = True                      # « inactif » = rangé, plus proposé pour de nouvelles interventions
    domaine: Optional[str] = Field(default=None, pattern=r"^(medical|laboratoire|energie|froid|industrie|batiment|informatique|autre)?$")
    numero_serie: Optional[str] = Field(default=None, max_length=80)
    modele: Optional[str] = Field(default=None, max_length=120)
    fabricant: Optional[str] = Field(default=None, max_length=120)
    date_mise_en_service: Optional[str] = Field(default=None, pattern=DATE)
    duree_vie_ans: Optional[int] = Field(default=None, ge=1, le=100)      # cycle de vie prévu de l'équipement
    garantie_fin: Optional[str] = Field(default=None, pattern=DATE)
    notes: Optional[str] = Field(default=None, max_length=2000)
    pieces_liees: Optional[List[PieceLiee]] = None
    clientele_id: Optional[str] = None      # client final de l'entité chez qui se trouve l'équipement


class ModifEquipement(BaseModel):
    code: Optional[str] = Field(default=None, min_length=1, max_length=40)
    nom: Optional[str] = Field(default=None, min_length=1, max_length=120)
    localisation: Optional[str] = None
    categorie: Optional[str] = None
    criticite: Optional[str] = Field(default=None, pattern="^(basse|normale|haute)$")
    etat: Optional[str] = Field(default=None, pattern=ETATS)
    actif: Optional[bool] = None
    domaine: Optional[str] = Field(default=None, pattern=r"^(medical|laboratoire|energie|froid|industrie|batiment|informatique|autre)?$")
    numero_serie: Optional[str] = Field(default=None, max_length=80)
    modele: Optional[str] = Field(default=None, max_length=120)
    fabricant: Optional[str] = Field(default=None, max_length=120)
    date_mise_en_service: Optional[str] = Field(default=None, pattern=DATE)
    duree_vie_ans: Optional[int] = Field(default=None, ge=1, le=100)      # cycle de vie prévu de l'équipement
    garantie_fin: Optional[str] = Field(default=None, pattern=DATE)
    notes: Optional[str] = Field(default=None, max_length=2000)
    pieces_liees: Optional[List[PieceLiee]] = None
    clientele_id: Optional[str] = None      # chaîne vide = détacher l'équipement de son client


@router.get("")
async def lister(clientele_id: Optional[str] = None, cid: str = Depends(client_actif)):
    """Équipements de l'entité ; `?clientele_id=` ne garde que ceux d'un client final."""
    f = {"client_id": cid, **({"clientele_id": clientele_id} if clientele_id else {})}
    return [e async for e in db.equipements.find(f, SANS_ID).sort("code", 1)]


async def _verifier_clientele(cid: str, clientele_id: Optional[str]) -> Optional[str]:
    """Le client final doit exister chez CETTE entité ; vide = aucun."""
    if not clientele_id:
        return None
    if not await db.clientele.find_one({"id": clientele_id, "client_id": cid}, {"_id": 1}):
        raise HTTPException(404, "Client introuvable.")
    return clientele_id


async def _verifier_pieces(cid: str, liees) -> list:
    """Les pièces liées doivent exister chez CE client, sans doublon ; renvoie la liste prête à enregistrer."""
    ids = [l.piece_id for l in liees]
    if len(set(ids)) != len(ids):
        raise HTTPException(400, "Une même pièce ne peut être liée qu'une fois.")
    connues = {p["id"] async for p in db.pieces.find({"client_id": cid, "id": {"$in": ids}}, {"id": 1})}
    if set(ids) - connues:
        raise HTTPException(404, "Pièce de rechange introuvable.")
    return [l.model_dump() for l in liees]


@router.post("", status_code=201)
async def creer(e: Equipement, cid: str = Depends(client_actif), _=Depends(exiger("admin", "technicien"))):
    if await db.equipements.find_one({"client_id": cid, "code": e.code.strip()}):
        raise HTTPException(409, "Ce code équipement existe déjà.")
    doc = {"id": nouvel_id(), "client_id": cid, **e.model_dump(), "cree_le": maintenant()}
    doc["code"] = e.code.strip()
    doc["pieces_liees"] = await _verifier_pieces(cid, e.pieces_liees or [])
    doc["clientele_id"] = await _verifier_clientele(cid, e.clientele_id)
    await db.equipements.insert_one(dict(doc))
    await enrichir(doc.get("domaine") or "", doc.get("fabricant") or "", doc.get("modele") or "", doc.get("categorie") or "")   # alimente le référentiel
    return doc


MAX_IMPORT = 500          # lignes par import (garde-fou)


class Import(BaseModel):
    lignes: list = Field(max_length=MAX_IMPORT)
    mettre_a_jour: bool = False       # true : un équipement de même code est mis à jour ; false : il est ignoré


@router.post("/import")
async def importer(i: Import, cid: str = Depends(client_actif), _=Depends(exiger("admin", "technicien"))):
    """IMPORT EN LOT des équipements. Chaque ligne est validée SÉPARÉMENT ; la clé est le CODE (déjà utilisé : ignoré, ou mis à jour si `mettre_a_jour`).
    Le champ `client` porte le NOM d'un client de la clientèle de l'entité (casse ignorée) ; un nom inconnu rejette la ligne.
    Mise à jour : seuls les champs renseignés remplacent ceux de la fiche (une cellule vide n'efface rien)."""
    clients = {c["nom"].lower(): c["id"] async for c in db.clientele.find({"client_id": cid}, {"id": 1, "nom": 1})}
    connus = {e["code"].lower(): e["id"] async for e in db.equipements.find({"client_id": cid}, {"id": 1, "code": 1})}
    crees = maj = 0
    rejets = []
    for n, brut in enumerate(i.lignes, start=1):
        ligne = dict(brut) if isinstance(brut, dict) else {}
        nom_client = str(ligne.pop("client", "") or "").strip()
        try:
            if nom_client and nom_client.lower() not in clients:
                raise ValueError(f"Client introuvable : « {nom_client} » (créez-le d'abord dans Clientèle).")
            ligne["clientele_id"] = clients[nom_client.lower()] if nom_client else None
            ligne.pop("pieces_liees", None)
            e = Equipement(**ligne)
        except ValidationError as err:
            rejets.append({"ligne": n, "code": ligne.get("code"), "raison": "; ".join(f"{'.'.join(map(str, x['loc']))} : {x['msg']}" for x in err.errors())})
            continue
        except ValueError as err:
            rejets.append({"ligne": n, "code": ligne.get("code"), "raison": str(err)})
            continue
        champs = e.model_dump(exclude={"pieces_liees"})
        champs["code"] = champs["code"].strip()
        existant = connus.get(champs["code"].lower())
        if existant and not i.mettre_a_jour:
            rejets.append({"ligne": n, "code": champs["code"], "raison": "Code déjà utilisé (ignoré)."})
        elif existant:
            garde = {k: v for k, v in champs.items() if v not in (None, "") and k not in ("actif", "criticite", "etat") or (k in ("criticite", "etat") and k in ligne)}
            await db.equipements.update_one({"id": existant, "client_id": cid}, {"$set": garde})
            maj += 1
        else:
            doc = {"id": nouvel_id(), "client_id": cid, **champs, "pieces_liees": [], "cree_le": maintenant()}
            await db.equipements.insert_one(dict(doc))
            connus[champs["code"].lower()] = doc["id"]     # deux lignes du même code dans le fichier : la seconde est un doublon
            await enrichir(doc.get("domaine") or "", doc.get("fabricant") or "", doc.get("modele") or "", doc.get("categorie") or "")
            crees += 1
    return {"crees": crees, "mis_a_jour": maj, "rejetes": len(rejets), "details": rejets[:100]}


@router.patch("/{eid}")
async def modifier(eid: str, m: ModifEquipement, cid: str = Depends(client_actif), _=Depends(exiger("admin", "technicien"))):
    champs = {k: v for k, v in m.model_dump().items() if v is not None}
    if m.pieces_liees is not None:
        champs["pieces_liees"] = await _verifier_pieces(cid, m.pieces_liees)
    if m.clientele_id is not None:
        champs["clientele_id"] = await _verifier_clientele(cid, m.clientele_id)
    if "code" in champs:
        # Le code reste UNIQUE pour le client : on refuse celui d'un AUTRE équipement.
        champs["code"] = champs["code"].strip()
        if await db.equipements.find_one({"client_id": cid, "code": champs["code"], "id": {"$ne": eid}}):
            raise HTTPException(409, "Ce code équipement existe déjà.")
    r = await db.equipements.find_one_and_update({"id": eid, "client_id": cid}, {"$set": champs},
                                                 projection=SANS_ID, return_document=True) if champs else None
    if not r:
        raise HTTPException(404, "Équipement introuvable.")
    await enrichir(r.get("domaine") or "", r.get("fabricant") or "", r.get("modele") or "", r.get("categorie") or "")
    return r


@router.delete("/{eid}", status_code=204)
async def supprimer(eid: str, cid: str = Depends(client_actif), _=Depends(exiger())):
    """Suppression RÉSERVÉE au super-administrateur, et seulement si l'équipement n'a AUCUNE donnée : sinon on l'inactive."""
    if not await db.equipements.find_one({"id": eid, "client_id": cid}, {"_id": 1}):
        raise HTTPException(404, "Équipement introuvable.")
    if await db.interventions.find_one({"client_id": cid, "equipement_id": eid}, {"_id": 1}) or \
       await db.plans.find_one({"client_id": cid, "equipement_id": eid}, {"_id": 1}):
        raise HTTPException(409, "Cet équipement a déjà des données (interventions ou plans) : il ne peut qu'être inactivé.")
    await db.equipements.delete_one({"id": eid, "client_id": cid})
    await db.fichiers.delete_many({"client_id": cid, "equipement_id": eid})      # ses photos et documents partent avec lui


@router.get("/{eid}/historique")
async def historique(eid: str, cid: str = Depends(client_actif)):
    if not await db.equipements.find_one({"id": eid, "client_id": cid}, {"_id": 1}):
        raise HTTPException(404, "Équipement introuvable.")
    return [i async for i in db.interventions.find({"client_id": cid, "equipement_id": eid}, SANS_ID).sort("cree_le", -1)]


def _ajouter_mois(d: date, n: int) -> date:
    """Date + n mois (le jour est ramené à la fin du mois si besoin : 31 janvier + 1 mois = 28 février)."""
    m = d.month - 1 + n
    a, mois = d.year + m // 12, m % 12 + 1
    return date(a, mois, min(d.day, calendar.monthrange(a, mois)[1]))


@router.get("/{eid}/pieces-liees")
async def pieces_liees(eid: str, cid: str = Depends(client_actif)):
    """Pièces de rechange de l'équipement avec leur cycle de vie : dernier remplacement (dernière intervention TERMINÉE qui
    a consommé la pièce sur cet équipement, sinon la mise en service), prochain remplacement et statut (en_retard / a_prevoir / ok)."""
    eq = await db.equipements.find_one({"id": eid, "client_id": cid}, SANS_ID)
    if not eq:
        raise HTTPException(404, "Équipement introuvable.")
    liees = eq.get("pieces_liees") or []
    pieces = {p["id"]: p async for p in db.pieces.find({"client_id": cid, "id": {"$in": [l["piece_id"] for l in liees]}}, SANS_ID)}
    dernier: dict = {}
    async for o in db.interventions.find({"client_id": cid, "equipement_id": eid, "statut": "terminee", "pieces.piece_id": {"$in": list(pieces)}},
                                         {"fin": 1, "pieces": 1, "_id": 0}).sort("fin", 1):
        for pu in o.get("pieces", []):
            dernier[pu["piece_id"]] = (o.get("fin") or "")[:10]
    jour = await date_locale(cid)
    sortie = []
    for l in liees:
        p = pieces.get(l["piece_id"])
        if not p:
            continue
        depart = dernier.get(l["piece_id"]) or eq.get("date_mise_en_service") or None
        prochain, statut = None, None
        if l.get("cycle_mois") and depart:
            prochain = _ajouter_mois(date.fromisoformat(depart), l["cycle_mois"])
            statut = "en_retard" if prochain < jour else "a_prevoir" if (prochain - jour).days <= 30 else "ok"
        sortie.append({**l, "code": p["code"], "nom": p["nom"], "stock": p["stock"], "seuil": p["seuil"], "unite": p.get("unite", "pièce"),
                       "stock_bas": p["stock"] <= p["seuil"], "dernier_remplacement": dernier.get(l["piece_id"]),
                       "prochain_remplacement": prochain.isoformat() if prochain else None, "statut": statut})
    return sortie
