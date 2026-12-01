"""WHATSAPP via SAWALI.

  - GET  /whatsapp/messages          : journal des messages du client (entrants et sortants) ;
  - POST /whatsapp/test              : message d'essai (vérifie la clé HMAC du client de bout en bout) ;
  - POST /webhooks/sawali/{code}     : WEBHOOK DE RETOUR de SAWALI (« URL de retour » de l'émetteur), public, sans session —
    (ou /webhooks/sawali)              authentifié UNIQUEMENT par la signature HMAC avec la clé du client (X-Timestamp, X-Signature ;
                                       X-Emetteur vaut « sawali »). Corps : type « reponse », « statut » ou « desinscription ».

Message entrant : « PANNE <code équipement> <description> » envoyé par le numéro d'un utilisateur du client
crée une demande d'intervention ; la réponse WhatsApp donne le numéro d'OT. Tout autre texte reçoit l'aide.
"""
import hashlib
import json
import re
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from pymongo.errors import DuplicateKeyError

import hmac_sawali
import whatsapp
from db import SANS_ID, db
from outils import chiffres, client_actif, exiger, maintenant, nouvel_id
from routes.interventions import Demande, creer_ot

router = APIRouter(tags=["whatsapp"])
AIDE = "GeMAO : pour signaler une panne, envoyez « PANNE <code équipement> <description> »."


class Essai(BaseModel):
    telephone: str
    texte: str = Field(default="Message d'essai GeMAO.", min_length=1, max_length=1000)   # message libre (1000 caractères au plus)


@router.get("/whatsapp/messages")
async def messages(cid: str = Depends(client_actif), _=Depends(exiger("admin", "technicien"))):
    return [m async for m in db.wa_messages.find({"client_id": cid}, SANS_ID).sort("le", -1).limit(200)]


@router.post("/whatsapp/test")
async def essai(e: Essai, cid: str = Depends(client_actif), _=Depends(exiger("admin"))):
    client = await db.clients.find_one({"id": cid}, SANS_ID)
    # Essai explicite : l'utilisateur attend le résultat (statut), c'est le seul envoi réalisé dans la requête
    return {"statut": await whatsapp.envoyer(client, e.telephone, e.texte, "essai")}


STATUTS_SAWALI = {"sent": "envoye", "delivered": "remis", "read": "lu", "failed": "echec"}


async def _client_du_webhook(code: Optional[str], brut: str, entetes) -> Optional[dict]:
    """Identifie le client d'un retour SAWALI. SAWALI envoie « X-Emetteur: sawali » (jamais le code du client) :
      - URL avec code (/webhooks/sawali/<code>) : on contrôle la signature avec la clé de CE client ;
      - URL sans code : on cherche le client dont la clé valide la signature (clés distinctes par client).
    Retourne None si rien ne correspond (même réponse 401 : on ne révèle ni l'existence d'un code ni la cause)."""
    ts, sig = entetes.get("x-timestamp", ""), entetes.get("x-signature", "")
    filtre = {"actif": True, "cle_hmac_chiffree": {"$exists": True}}
    if code:
        filtre["code"] = code
    async for c in db.clients.find(filtre, SANS_ID).limit(500):
        if hmac_sawali.verifier(c, ts, sig, brut):
            return c
    return None


@router.post("/webhooks/sawali/{code}")
@router.post("/webhooks/sawali")
async def webhook(request: Request, code: Optional[str] = None):
    brut = (await request.body()).decode("utf-8", "replace")        # le corps BRUT est signé : on ne le reformate pas
    client = await _client_du_webhook(code, brut, request.headers)
    if not client:
        raise HTTPException(401, "Signature invalide.")
    try:
        msg = json.loads(brut)
        type_msg = str(msg.get("type", ""))
    except Exception:  # noqa: BLE001
        raise HTTPException(400, "Corps JSON invalide.")
    if type_msg == "statut":                      # envoyé / remis / lu / échec d'un message que GeMAO a transmis
        await db.wa_messages.update_one({"client_id": client["id"], "id_externe": str(msg.get("id", ""))},
                                        {"$set": {"statut": STATUTS_SAWALI.get(str(msg.get("statut")), str(msg.get("statut"))),
                                                  "statut_le": maintenant(), **({"erreur": msg["erreur"]} if msg.get("erreur") else {})}})
        return {"ok": True}
    if type_msg == "desinscription":              # la personne a répondu STOP : SAWALI n'enverra plus rien, on le trace
        await db.wa_messages.insert_one({"id": nouvel_id(), "client_id": client["id"], "sens": "entrant", "telephone": chiffres(msg.get("de")),
                                         "texte": "STOP (désinscription)", "reference": "", "statut": "desinscrit", "le": maintenant()})
        return {"ok": True}
    if type_msg != "reponse":
        return {"ok": True, "ignore": type_msg or "sans type"}   # type inconnu : accusé de réception, rien à faire
    de, texte = chiffres(msg.get("de")), str(msg.get("texte", "")).strip()
    # Identifiant anti-rejeu : celui de WhatsApp, sinon empreinte (numéro, date, texte)
    mid = str(msg.get("message_id") or hashlib.sha256(f"{de}|{msg.get('date')}|{texte}".encode()).hexdigest())
    try:
        await db.wa_vus.insert_one({"client_id": client["id"], "message_id": mid, "le": maintenant()})
    except DuplicateKeyError:
        return {"ok": True, "doublon": True}                         # rejeu : déjà traité, rien à refaire
    await db.wa_messages.insert_one({"id": nouvel_id(), "client_id": client["id"], "sens": "entrant", "telephone": de,
                                     "texte": texte, "reference": mid, "statut": "recu", "le": maintenant()})
    reponse = await traiter(client, de, texte)
    whatsapp.en_arriere_plan(whatsapp.envoyer(client, de, reponse, mid))   # règle 7 : la réponse WhatsApp part en arrière-plan
    return {"ok": True}


async def traiter(client: dict, de: str, texte: str) -> str:
    """Interprète le message reçu et renvoie le texte de la réponse WhatsApp."""
    users = [u async for u in db.users.find({"client_id": client["id"], "actif": True}, SANS_ID) if chiffres(u.get("telephone"))]
    auteur = next((u for u in users if chiffres(u["telephone"]) == de), None)
    if not auteur:
        return "GeMAO : votre numéro n'est pas enregistré chez ce client."
    m = re.match(r"^\s*panne\s+(\S+)\s*(.*)$", texte, re.IGNORECASE | re.DOTALL)
    if not m:
        return AIDE
    eq = await db.equipements.find_one({"client_id": client["id"], "code": {"$regex": f"^{re.escape(m.group(1))}$", "$options": "i"}}, SANS_ID)
    if not eq:
        return f"GeMAO : équipement « {m.group(1)} » introuvable."
    if eq.get("actif", True) is False:
        return f"GeMAO : l'équipement « {eq['code']} » est inactif. Contactez votre administrateur."
    descr = m.group(2).strip()
    if len(descr) < 3:                       # le titre d'une demande compte 3 caractères au moins
        descr = "Panne signalée par WhatsApp"
    ot = await creer_ot(client["id"], auteur["id"], Demande(equipement_id=eq["id"], titre=descr[:160], description=descr,
                                                             priorite="haute", arret_production=True), source="whatsapp")
    return f"GeMAO : demande {ot['numero']} enregistrée pour {eq['nom']}. Un technicien va être affecté."
