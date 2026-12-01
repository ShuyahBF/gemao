"""RÉFÉRENTIEL DES ÉQUIPEMENTS (fabricants, catégories, modèles) : suggestions de saisie pour tous, gestion réservée au super-administrateur.

Alimentation (comme le référentiel mondial d'adLyn, mais par domaine) :
  - « base »    : liste de départ (referentiel_donnees.py), chargée au démarrage, idempotente ;
  - « openfda » : import choisi par le super-administrateur depuis la base américaine des dispositifs médicaux (openFDA / AccessGUDID) ;
  - « clients » : fabricants, catégories et modèles saisis dans les fiches équipement (noms seulement, jamais de donnée du client) ;
  - « manuel »  : ajouts du super-administrateur.
Le référentiel donne des SUGGESTIONS : la saisie reste libre (un fabricant absent de la liste s'écrit quand même)."""
import re
from typing import List, Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

import referentiel_donnees as donnees
from db import SANS_ID, db
from outils import exiger, maintenant, nouvel_id, utilisateur_courant

router = APIRouter(prefix="/referentiel", tags=["referentiel"], dependencies=[Depends(utilisateur_courant)])
TYPES = "^(fabricant|categorie|modele)$"
CODES_DOMAINES = "^(" + "|".join(donnees.DOMAINES) + ")$"
URL_OPENFDA = "https://api.fda.gov/device/udi.json"


def normaliser(texte: str) -> str:
    """Clé de comparaison : minuscules, sans accents ni ponctuation (« Dräger » = « drager » = « DRAGER »)."""
    import unicodedata
    t = unicodedata.normalize("NFD", (texte or "").lower())
    return re.sub(r"[^a-z0-9]+", " ", "".join(c for c in t if unicodedata.category(c) != "Mn")).strip()


def _cle(type_: str, domaine: str, fabricant: str, nom: str) -> str:
    return "|".join([type_, domaine, normaliser(fabricant), normaliser(nom)])


async def ajouter(type_: str, domaine: str, nom: str, source: str, fabricant: str = "", categorie: str = "", description: str = "") -> bool:
    """Ajoute un élément s'il n'existe pas déjà (même type, domaine, fabricant et nom normalisé). Vrai si une ligne a été créée."""
    nom = (nom or "").strip()[:120]
    if not nom or not normaliser(nom):
        return False
    fabricant = (fabricant or "").strip()[:120] if type_ == "modele" else ""
    cle = _cle(type_, domaine, fabricant, nom)
    r = await db.referentiel.update_one({"cle": cle}, {"$setOnInsert": {
        "id": nouvel_id(), "cle": cle, "type": type_, "domaine": domaine, "nom": nom, "nom_norm": normaliser(nom), "fabricant": fabricant,
        "categorie": (categorie or "").strip()[:120], "description": (description or "")[:300], "source": source, "actif": True, "cree_le": maintenant()}}, upsert=True)
    return bool(r.upserted_id)


async def amorcer() -> int:
    """Charge la liste de départ (au démarrage). Idempotent : une ligne déjà là, modifiée ou désactivée, n'est jamais recréée ni écrasée."""
    n = 0
    for dom, fabs in donnees.FABRICANTS.items():
        for f in fabs:
            n += await ajouter("fabricant", dom, f, "base")
    for dom, cats in donnees.CATEGORIES.items():
        for c in cats:
            n += await ajouter("categorie", dom, c, "base")
    return n


async def enrichir(domaine: str, fabricant: str, modele: str, categorie: str) -> None:
    """Appelée quand une fiche équipement est enregistrée : fabricant, catégorie et modèle nouveaux entrent dans le référentiel (source « clients »)."""
    dom = domaine if domaine in donnees.DOMAINES else "autre"
    if fabricant:
        await ajouter("fabricant", dom, fabricant, "clients")
    if categorie:
        await ajouter("categorie", dom, categorie, "clients")
    if modele:
        await ajouter("modele", dom, modele, "clients", fabricant=fabricant, categorie=categorie)


@router.get("/domaines")
async def domaines():
    return [{"code": c, "nom": n} for c, n in donnees.DOMAINES.items()]


@router.get("/suggestions")
async def suggestions(type: str = Query(pattern=TYPES), q: str = "", domaine: Optional[str] = None, fabricant: Optional[str] = None):
    """Suggestions de saisie (tout utilisateur connecté) : 15 au plus, celles qui COMMENCENT par la saisie d'abord, puis celles qui la contiennent."""
    f = {"type": type, "actif": True}
    if domaine in donnees.DOMAINES:
        f["domaine"] = domaine
    if fabricant and type == "modele":
        f["fabricant"] = {"$regex": "^" + re.escape(fabricant.strip()) + "$", "$options": "i"}
    qn = normaliser(q)
    if qn:
        f["nom_norm"] = {"$regex": re.escape(qn)}
    lignes = [x async for x in db.referentiel.find(f, {"_id": 0, "nom": 1, "nom_norm": 1, "fabricant": 1, "categorie": 1, "domaine": 1}).limit(300)]
    lignes.sort(key=lambda x: (not x["nom_norm"].startswith(qn), x["nom_norm"]))
    vus, sortie = set(), []
    for x in lignes:                                   # un même nom dans plusieurs domaines n'apparaît qu'une fois
        if (x["nom_norm"], x.get("fabricant")) in vus:
            continue
        vus.add((x["nom_norm"], x.get("fabricant")))
        sortie.append({k: x.get(k) for k in ("nom", "fabricant", "categorie", "domaine")})
    return sortie[:15]


# ---------- Gestion : super-administrateur seulement ----------
class Element(BaseModel):
    type: str = Field(pattern=TYPES)
    domaine: str = Field(pattern=CODES_DOMAINES)
    nom: str = Field(min_length=1, max_length=120)
    fabricant: Optional[str] = Field(default=None, max_length=120)      # pour un modèle
    categorie: Optional[str] = Field(default=None, max_length=120)


class ModifElement(BaseModel):
    nom: Optional[str] = Field(default=None, min_length=1, max_length=120)
    domaine: Optional[str] = Field(default=None, pattern=CODES_DOMAINES)
    fabricant: Optional[str] = Field(default=None, max_length=120)
    categorie: Optional[str] = Field(default=None, max_length=120)
    actif: Optional[bool] = None


@router.get("", dependencies=[Depends(exiger())])
async def lister(type: Optional[str] = None, domaine: Optional[str] = None, source: Optional[str] = None, q: str = "", limite: int = 300, saut: int = 0):
    f: dict = {}
    for k, v in (("type", type), ("domaine", domaine), ("source", source)):
        if v:
            f[k] = v
    if q.strip():
        f["nom_norm"] = {"$regex": re.escape(normaliser(q))}
    total = await db.referentiel.count_documents(f)
    lignes = [x async for x in db.referentiel.find(f, {"_id": 0, "nom_norm": 0, "cle": 0}).sort([("nom", 1)]).skip(max(0, saut)).limit(min(max(limite, 1), 500))]
    return {"total": total, "lignes": lignes}


@router.get("/stats", dependencies=[Depends(exiger())])
async def stats():
    """Comptes par type, domaine et source (tableau de bord du référentiel)."""
    toutes = [x async for x in db.referentiel.find({}, {"_id": 0, "type": 1, "domaine": 1, "source": 1, "actif": 1})]
    def compte(cle):
        d: dict = {}
        for x in toutes:
            d[x[cle]] = d.get(x[cle], 0) + 1
        return d
    return {"total": len(toutes), "inactifs": sum(1 for x in toutes if not x.get("actif", True)), "par_type": compte("type"), "par_domaine": compte("domaine"), "par_source": compte("source")}


@router.post("", status_code=201, dependencies=[Depends(exiger())])
async def creer(e: Element):
    if not await ajouter(e.type, e.domaine, e.nom, "manuel", fabricant=e.fabricant or "", categorie=e.categorie or ""):
        raise HTTPException(409, "Cet élément existe déjà dans ce domaine.")
    return await db.referentiel.find_one({"cle": _cle(e.type, e.domaine, e.fabricant or "" if e.type == "modele" else "", e.nom)}, {"_id": 0, "nom_norm": 0, "cle": 0})


@router.patch("/{rid}", dependencies=[Depends(exiger())])
async def modifier(rid: str, m: ModifElement):
    ancien = await db.referentiel.find_one({"id": rid}, SANS_ID)
    if not ancien:
        raise HTTPException(404, "Élément introuvable.")
    champs = {k: v for k, v in m.model_dump().items() if v is not None}
    nouveau = {**ancien, **champs}
    if nouveau["type"] != "modele":
        nouveau["fabricant"] = champs["fabricant"] = ""
    champs["nom_norm"] = normaliser(nouveau["nom"])
    champs["cle"] = _cle(nouveau["type"], nouveau["domaine"], nouveau.get("fabricant", ""), nouveau["nom"])
    if champs["cle"] != ancien["cle"] and await db.referentiel.find_one({"cle": champs["cle"]}, {"_id": 1}):
        raise HTTPException(409, "Un élément identique existe déjà.")
    await db.referentiel.update_one({"id": rid}, {"$set": champs})
    return await db.referentiel.find_one({"id": rid}, {"_id": 0, "nom_norm": 0, "cle": 0})


@router.delete("/{rid}", status_code=204, dependencies=[Depends(exiger())])
async def supprimer(rid: str):
    """Supprime un élément du référentiel (les fiches équipement déjà créées gardent leur texte : seul le référentiel change)."""
    r = await db.referentiel.delete_one({"id": rid})
    if not r.deleted_count:
        raise HTTPException(404, "Élément introuvable.")


# ---------- Import openFDA (dispositifs médicaux) : recherche puis sélection, jamais d'import en bloc aveugle ----------
class Recherche(BaseModel):
    q: str = Field(min_length=3, max_length=80)


class Candidat(BaseModel):
    fabricant: str = Field(min_length=1, max_length=120)
    modele: str = Field(min_length=1, max_length=120)
    categorie: Optional[str] = Field(default=None, max_length=120)
    description: Optional[str] = Field(default=None, max_length=300)


class Selection(BaseModel):
    elements: List[Candidat] = Field(min_length=1, max_length=100)


async def interroger_openfda(q: str) -> dict:
    """Appel à l'API publique openFDA (sans clé). Isolé dans une fonction pour être remplacé dans les tests (aucun accès réseau en test)."""
    mot = re.sub(r'[^\w \-]', " ", q).strip()
    recherche = f'commercial_distribution_status:"In Commercial Distribution" AND (gmdn_terms.name:"{mot}" OR brand_name:"{mot}" OR device_description:"{mot}")'
    async with httpx.AsyncClient(timeout=15) as c:
        r = await c.get(URL_OPENFDA, params={"search": recherche, "limit": 40})
    if r.status_code == 404:                    # openFDA répond 404 quand il n'y a aucun résultat
        return {"results": []}
    r.raise_for_status()
    return r.json()


@router.post("/openfda/chercher", dependencies=[Depends(exiger())])
async def chercher_openfda(r: Recherche):
    """Cherche dans openFDA (action explicite du super-administrateur, qui attend le résultat) et renvoie des CANDIDATS sans rien enregistrer."""
    try:
        brut = await interroger_openfda(r.q)
    except (httpx.HTTPError, ValueError):
        raise HTTPException(502, "openFDA ne répond pas pour le moment : réessayez dans un instant.")
    vus, sortie = set(), []
    for x in brut.get("results", []):
        fab, modele = (x.get("company_name") or "").strip(), (x.get("version_or_model_number") or x.get("catalog_number") or "").strip()
        if not fab or not modele or (normaliser(fab), normaliser(modele)) in vus:
            continue
        vus.add((normaliser(fab), normaliser(modele)))
        termes = [g.get("name") for g in x.get("gmdn_terms", []) if g.get("name")]
        sortie.append({"fabricant": fab[:120], "modele": modele[:120], "categorie": (termes[0] if termes else "")[:120],
                       "description": ((x.get("device_description") or x.get("brand_name") or "") or "")[:300],
                       "marque": (x.get("brand_name") or "")[:120]})
    total = brut.get("meta", {}).get("results", {}).get("total")
    return {"total": total, "candidats": sortie}


@router.post("/openfda/importer", dependencies=[Depends(exiger())])
async def importer_openfda(s: Selection):
    """Enregistre les candidats cochés : fabricant, catégorie et modèle (domaine « médical », source « openfda »). Les doublons sont ignorés."""
    crees = 0
    for e in s.elements:
        crees += await ajouter("fabricant", "medical", e.fabricant, "openfda")
        if e.categorie:
            crees += await ajouter("categorie", "medical", e.categorie, "openfda")
        crees += await ajouter("modele", "medical", e.modele, "openfda", fabricant=e.fabricant, categorie=e.categorie or "", description=e.description or "")
    return {"crees": crees, "elements": len(s.elements)}
