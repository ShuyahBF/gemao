"""CODE DE CONNEXION PAR WHATSAPP (même principe que sur SAWALI et ZandGo).

  1. La personne saisit son e-mail ; GeMAO envoie un code à 6 chiffres sur le numéro WhatsApp de SON compte (jamais ailleurs).
  2. Elle saisit le code : GeMAO ouvre la session (même jeton qu'avec le mot de passe).

Garanties :
  - le code n'est JAMAIS gardé en clair (seulement une empreinte salée) ni dans le journal des messages ni dans les journaux du serveur ;
  - valable 5 minutes, à usage unique, 5 essais au plus ; un nouveau code annule le précédent ;
  - au plus 1 code par minute et 5 par heure et par compte ;
  - la réponse est la MÊME que le compte existe ou non (on ne révèle pas quels comptes existent) ;
  - l'envoi WhatsApp part en arrière-plan (règle 7) ;
  - le super-administrateur (sans client, donc sans clé WhatsApp) garde son mot de passe.
"""
from __future__ import annotations

import hashlib
import hmac
import secrets
import time
from datetime import datetime, timezone
from typing import Optional

from config import get_settings
from db import SANS_ID, db
from outils import maintenant, nouvel_id

DUREE_S = 300            # validité d'un code : 5 minutes
ESSAIS_MAX = 5
INTERVALLE_S = 60        # au plus un code par minute…
PAR_HEURE = 5            # …et cinq par heure, par compte
horloge = time.time      # les tests remplacent cette horloge pour simuler le temps qui passe

MESSAGE = "GeMAO : votre code de connexion est {code}. Valable 5 minutes. Ne le communiquez à personne."


def nouveau_code() -> str:
    """6 chiffres tirés au hasard cryptographique (zéros de tête possibles : « 004821 »)."""
    return f"{secrets.randbelow(1_000_000):06d}"


def empreinte(code: str, sel: str) -> str:
    """Empreinte salée du code (HMAC-SHA256 avec la clé de session) : seule chose conservée en base."""
    return hmac.new((get_settings().jwt_secret + sel).encode(), code.encode(), hashlib.sha256).hexdigest()


async def preparer(user: dict) -> Optional[str]:
    """Crée un code pour ce compte et renvoie le code en clair (à envoyer, jamais à garder), ou None si les limites sont atteintes."""
    maintenant_s = horloge()
    recents = await db.codes_connexion.find({"user_id": user["id"], "cree_s": {"$gt": maintenant_s - 3600}}, SANS_ID).to_list(None)
    if len(recents) >= PAR_HEURE or any(c["cree_s"] > maintenant_s - INTERVALLE_S for c in recents):
        return None
    code, sel = nouveau_code(), secrets.token_hex(8)
    await db.codes_connexion.update_many({"user_id": user["id"], "utilise": False}, {"$set": {"utilise": True}})   # le précédent est annulé
    await db.codes_connexion.insert_one({"id": nouvel_id(), "user_id": user["id"], "sel": sel, "hash": empreinte(code, sel),
                                         "cree_s": maintenant_s, "expire_s": maintenant_s + DUREE_S, "essais": 0, "utilise": False,
                                         "expire_dt": datetime.fromtimestamp(maintenant_s + 2 * DUREE_S, timezone.utc)})   # purge automatique (index TTL)
    return code


async def verifier(user: dict, code: str) -> bool:
    """Vrai si le code est le bon, non expiré, non utilisé et pas trop essayé. Un code bon est consommé immédiatement."""
    doc = await db.codes_connexion.find_one({"user_id": user["id"], "utilise": False}, SANS_ID, sort=[("cree_s", -1)])
    if not doc or doc["expire_s"] < horloge() or doc["essais"] >= ESSAIS_MAX:
        return False
    # Compte l'essai AVANT de comparer : une rafale de tentatives ne peut pas dépasser la limite
    r = await db.codes_connexion.find_one_and_update({"id": doc["id"], "essais": {"$lt": ESSAIS_MAX}, "utilise": False}, {"$inc": {"essais": 1}}, projection=SANS_ID)
    if not r:
        return False
    if not hmac.compare_digest(empreinte((code or "").strip(), doc["sel"]), doc["hash"]):
        return False
    await db.codes_connexion.update_one({"id": doc["id"]}, {"$set": {"utilise": True}})
    return True
