"""CLÉS D'ACCÈS / BIOMÉTRIE (WebAuthn) — logique commune.

Une clé d'accès est liée à un DOMAINE (« identifiant de partie de confiance »). Le super-administrateur le définit dans Paramètres → « Connexion Sécurisée ».
TANT QU'AUCUN DOMAINE N'EST DÉFINI, les clés d'accès sont DÉSACTIVÉES (aucun bouton, aucune route active).
Si le domaine change, les clés enregistrées sous l'ancien domaine ne fonctionnent plus (elles restent listées, marquées « autre domaine »)."""
from __future__ import annotations

import re
from typing import Optional

from db import SANS_ID, db

_HOTE = re.compile(r"^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$")


def normaliser_domaine(texte: Optional[str]) -> Optional[str]:
    """« https://GeMAO.exemple.bf/ » -> « gemao.exemple.bf ». Vide -> None (clés d'accès désactivées). Refuse port, adresse IP, domaine incomplet."""
    t = (texte or "").strip().lower()
    if not t:
        return None
    t = re.sub(r"^[a-z]+://", "", t).split("/")[0].split("?")[0]
    if ":" in t:
        raise ValueError("Saisissez le domaine sans port (ex. gemao.exemple.bf).")
    if re.fullmatch(r"[0-9.]+", t) or not (_HOTE.match(t) or t == "localhost"):
        raise ValueError("Domaine invalide : saisissez un nom de domaine complet (ex. gemao.exemple.bf), pas une adresse IP.")
    return t


async def domaine_actif() -> Optional[str]:
    """Domaine défini par le super-administrateur, ou None (clés d'accès désactivées)."""
    p = await db.parametres.find_one({"id": "global"}, SANS_ID) or {}
    return p.get("webauthn_domaine") or None


def origines_attendues(domaine: str) -> list:
    """Origine(s) du site que le navigateur déclare dans la cérémonie (https obligatoire, sauf poste de développement)."""
    return ["http://localhost:5173", "http://localhost:8000", "http://localhost"] if domaine == "localhost" else [f"https://{domaine}"]
