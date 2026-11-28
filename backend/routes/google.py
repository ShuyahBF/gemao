"""Connexion par compte Google : démarrer, retour de Google, échange du code, liaison / déliaison depuis « Mon compte ».
Voir google_auth.py pour le déroulé et les règles de sécurité (aucun compte créé ni rapproché par e-mail : seul un compte DÉJÀ LIÉ ouvre une session).
Inactif tant que GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET ne sont pas saisis dans Render."""
from __future__ import annotations

import time
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

import google_auth
from config import get_settings
from db import SANS_ID, db
from outils import utilisateur_courant
from routes.auth import public
from securite import creer_jeton, verifier_mot_de_passe

router = APIRouter(prefix="/auth/google", tags=["google"])
_transport = None      # les tests y mettent un faux Google


def _configure() -> bool:
    s = get_settings()
    return bool(s.google_client_id and s.google_client_secret)


def _redirect_uri(request: Request) -> str:
    """Adresse de retour déclarée chez Google (réglage GOOGLE_REDIRECT_URI, sinon déduite de la requête, en https hors poste local)."""
    s = get_settings()
    if s.google_redirect_uri:
        return s.google_redirect_uri
    base = str(request.base_url).rstrip("/")
    if not base.startswith("http://localhost") and not base.startswith("http://testserver") and base.startswith("http://"):
        base = "https://" + base[len("http://"):]
    return f"{base}/api/auth/google/retour"


def _vers_site(**params) -> RedirectResponse:
    """Renvoie la personne au site, page « Connexion Google » (code à usage unique, ou erreur, ou liaison réussie)."""
    params = {k: v for k, v in params.items() if v}
    return RedirectResponse(f"{get_settings().frontend_origins[0]}/connexion-google?{urlencode(params)}", status_code=302)


@router.get("/config")
async def config():
    """Le site n'affiche le bouton Google que si le serveur est configuré."""
    return {"disponible": _configure()}


@router.get("/demarrer")
async def demarrer(request: Request):
    if not _configure():
        raise HTTPException(503, "La connexion par Google n'est pas encore activée.")
    s = get_settings()
    etat = google_auth.signer_etat("web", None, s.jwt_secret)
    return RedirectResponse(google_auth.url_demarrage(s.google_client_id, _redirect_uri(request), etat), status_code=302)


@router.post("/lier-url")
async def lier_url(request: Request, u: dict = Depends(utilisateur_courant)):
    """Adresse de Google pour LIER le compte connecté (l'identité du compte est dans l'état signé)."""
    if not _configure():
        raise HTTPException(503, "La connexion par Google n'est pas encore activée.")
    s = get_settings()
    return {"url": google_auth.url_demarrage(s.google_client_id, _redirect_uri(request), google_auth.signer_etat("web", u["id"], s.jwt_secret))}


@router.get("/retour")
async def retour(request: Request, code: str = "", state: str = "", error: str = ""):
    s = get_settings()
    etat = google_auth.lire_etat(state, s.jwt_secret)
    if not etat:
        return _vers_site(erreur="etat")                         # état faux ou périmé
    if error or not code or not _configure():
        return _vers_site(erreur="refuse")
    # Échange du code contre l'identité (appel externe : seulement ici, jamais dans une page d'affichage)
    try:
        async with httpx.AsyncClient(timeout=10, transport=_transport) as http:
            rep = await http.post(google_auth.URL_JETON, data={"code": code, "client_id": s.google_client_id, "client_secret": s.google_client_secret,
                                                               "redirect_uri": _redirect_uri(request), "grant_type": "authorization_code"})
        identite = google_auth.identite_depuis_jeton(rep.json().get("id_token", ""), s.google_client_id) if rep.status_code == 200 else None
    except (httpx.HTTPError, ValueError):
        identite = None
    if not identite:
        return _vers_site(erreur="google")
    existant = await db.users.find_one({"google.sub": identite["sub"]}, SANS_ID)
    # --- Liaison : le compte connecté (dans l'état signé) reçoit cette identité Google
    if etat.get("l"):
        if existant and existant["id"] != etat["l"]:
            return _vers_site(erreur="deja_lie")                 # cette identité Google est déjà liée à un AUTRE compte
        await db.users.update_one({"id": etat["l"]}, {"$set": {"google": {"sub": identite["sub"], "email": identite["email"],
                                                                         "lie_le": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}}})
        return _vers_site(lie="1")
    # --- Connexion : seulement un compte DÉJÀ lié (jamais de création ni de rapprochement par e-mail)
    if not existant or not existant.get("actif", True):
        return _vers_site(erreur="aucun_compte")
    clair, empreinte = google_auth.nouveau_code()
    await db.google_codes.insert_one({"empreinte": empreinte, "user_id": existant["id"], "expire": time.time() + google_auth.VALIDITE_CODE_S,
                                           "expire_dt": datetime.now(timezone.utc) + timedelta(seconds=google_auth.VALIDITE_CODE_S * 2)})
    return _vers_site(code=clair)


class Echange(BaseModel):
    code: str = Field(min_length=10, max_length=100)


@router.post("/echange")
async def echange(data: Echange):
    """Le site remet le code à usage unique et reçoit la session. Le code est consommé tout de suite (une seule utilisation)."""
    ligne = await db.google_codes.find_one_and_delete({"empreinte": google_auth.empreinte_code(data.code)})
    if not ligne or ligne.get("expire", 0) < time.time():
        raise HTTPException(401, "Connexion Google expirée : recommencez.")
    u = await db.users.find_one({"id": ligne["user_id"], "actif": True}, SANS_ID)
    if not u:
        raise HTTPException(401, "Compte indisponible.")
    client = await db.clients.find_one({"id": u["client_id"]}, SANS_ID) if u.get("client_id") else None
    if client and not client.get("actif", True):
        raise HTTPException(403, "Ce client est suspendu.")
    return {"jeton": creer_jeton(u["id"], u.get("pv", 0)), "utilisateur": public(u, client)}


@router.get("/etat")
async def etat(u: dict = Depends(utilisateur_courant)):
    g = u.get("google") or {}
    return {"disponible": _configure(), "lie": bool(g.get("sub")), "email": g.get("email", ""), "lie_le": g.get("lie_le", "")}


class Deliaison(BaseModel):
    mot_de_passe: str = Field(min_length=1, max_length=128)


@router.post("/delier")
async def delier(data: Deliaison, u: dict = Depends(utilisateur_courant)):
    """Retire la liaison : le mot de passe est redemandé (on prouve qu'on est le titulaire)."""
    if not verifier_mot_de_passe(data.mot_de_passe, u["mdp"]):
        raise HTTPException(401, "Mot de passe incorrect.")
    await db.users.update_one({"id": u["id"]}, {"$unset": {"google": ""}})
    return {"ok": True}
