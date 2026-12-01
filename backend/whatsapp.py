"""Envoi de messages WhatsApp par la « Transmission WA Universelle » de SAWALI, signé avec la clé HMAC DU CLIENT.

Protocole identique à ZandGo : POST {LILUVINE_WA_URL}, corps {"id","to":"+22670123456","message","source"},
en-têtes X-Emetteur / X-Timestamp / X-Signature = HMAC-SHA256(clé, "<horodatage>.<corps brut>").
Un seul nouvel essai (MÊME id : pas de doublon chez SAWALI) sur erreur réseau ou 5xx, jamais sur 4xx.

RÈGLE 7 : jamais d'appel à SAWALI DANS la requête d'une page. Les routes appellent `en_arriere_plan(...)` et répondent
tout de suite ; le résultat est tracé dans `wa_messages` (« envoye » / « echec » / « sans_cle » / « sans_numero » / « non_configure » / « refuse_hors_clientele »).
"""
from __future__ import annotations

import asyncio
import json
import logging
import time
import uuid
from typing import Optional, Set

import httpx

import hmac_sawali
import pays as catalogue_pays
from config import get_settings
from db import db
from outils import chiffres, maintenant, nouvel_id

log = logging.getLogger("gemao.whatsapp")
_transport: Optional[httpx.AsyncBaseTransport] = None   # les tests y mettent un faux SAWALI
_taches: Set[asyncio.Task] = set()                       # références gardées : Python n'efface pas une tâche en cours


def _meme_numero(a: str, b: str) -> bool:
    """Même numéro : chiffres identiques, ou mêmes 8 derniers chiffres (avec ou sans indicatif du pays)."""
    return bool(a) and bool(b) and (a == b or (len(a) >= 8 and len(b) >= 8 and a[-8:] == b[-8:]))


async def correspondance(client_id: str, tel: Optional[str]) -> Optional[dict]:
    """RÈGLE du propriétaire (01/12/2026) : GeMAO n'écrit qu'à un numéro CONNU de l'entité. Cherche le numéro :
      - dans la CLIENTÈLE ACTIVE de l'entité (téléphone ou WhatsApp) -> {"type": "clientele", "id", "nom"} ;
      - parmi ses UTILISATEURS actifs (équipe interne : code de connexion, affectation d'une intervention) -> {"type": "utilisateur", "id", "nom"}.
    Aucun résultat = numéro inconnu : il peut ÉCRIRE à GeMAO, mais GeMAO ne lui répond pas tant qu'il n'est pas enregistré comme client."""
    cible = chiffres(tel)
    if not cible:
        return None
    async for c in db.clientele.find({"client_id": client_id, "actif": {"$ne": False}}, {"_id": 0, "id": 1, "nom": 1, "whatsapp": 1, "telephone": 1}):
        if _meme_numero(cible, chiffres(c.get("whatsapp"))) or _meme_numero(cible, chiffres(c.get("telephone"))):
            return {"type": "clientele", "id": c["id"], "nom": c["nom"]}
    async for u in db.users.find({"client_id": client_id, "actif": True}, {"_id": 0, "id": 1, "nom": 1, "telephone": 1}):
        if _meme_numero(cible, chiffres(u.get("telephone"))):
            return {"type": "utilisateur", "id": u["id"], "nom": u["nom"]}
    return None


async def envoyer(client: dict, telephone: str, texte: str, reference: str = "", code_otp: Optional[str] = None) -> str:
    """Envoie et trace. Retourne le statut. Ne lève JAMAIS d'exception.
    `code_otp` : code de CONNEXION. SAWALI l'envoie par son modèle WhatsApp « authentification » (arrive même hors de la fenêtre de 24 h).
    Le code n'est alors JAMAIS écrit dans le journal des messages (le texte y est remplacé)."""
    s = get_settings()
    tel = catalogue_pays.normaliser_tel(telephone, client.get("pays"))   # international, selon le pays du client
    statut = "sans_numero"
    id_externe = str(uuid.uuid4())          # identifiant transmis à SAWALI : il le rappelle dans ses « statut » (remis, lu, échec)
    if tel and not await correspondance(client["id"], tel):
        statut = "refuse_hors_clientele"      # numéro absent de la clientèle et des utilisateurs : rien n'est envoyé
    elif tel:
        corps = {"id": id_externe, "to": f"+{tel}", "message": texte, "source": s.liluvine_wa_source}
        if code_otp:
            corps["code_otp"] = code_otp
        # Corps sérialisé UNE fois : c'est ce texte exact qui est signé (et renvoyé tel quel au nouvel essai)
        brut = json.dumps(corps, ensure_ascii=False, separators=(",", ":"))
        if not s.url_envoi_wa:
            statut = "non_configure"
        else:
            statut = "echec"
            for _essai in (1, 2):
                entetes = hmac_sawali.entetes_signes(client, brut)
                if entetes is None:
                    statut = "sans_cle"
                    break
                try:
                    async with httpx.AsyncClient(timeout=s.sawali_delai_secondes, transport=_transport) as c:
                        r = await c.post(s.url_envoi_wa, content=brut.encode("utf-8"), headers=entetes)
                except httpx.HTTPError as exc:
                    log.warning("WhatsApp : erreur réseau (%s)", type(exc).__name__)
                    continue
                if r.status_code >= 500:
                    continue
                statut = "envoye" if r.status_code < 400 else "echec"
                break
    await db.wa_messages.insert_one({"id": nouvel_id(), "client_id": client["id"], "sens": "sortant", "telephone": tel,
                                     "texte": "🔐 Code de connexion (non conservé)" if code_otp else texte,
                                     "reference": reference, "id_externe": id_externe, "statut": statut, "le": maintenant()})
    return statut


def en_arriere_plan(coroutine) -> None:
    """Lance la coroutine sans l'attendre : la page répond tout de suite (règle 7)."""
    tache = asyncio.get_running_loop().create_task(coroutine)
    _taches.add(tache)
    tache.add_done_callback(_taches.discard)


async def _notifier(client_id: str, user_id: Optional[str], texte: str, reference: str) -> None:
    try:
        client = await db.clients.find_one({"id": client_id}, {"_id": 0})
        u = await db.users.find_one({"id": user_id, "client_id": client_id}, {"_id": 0}) if user_id else None
        if client and u and u.get("telephone") and client.get("wa_actif", True):
            await envoyer(client, u["telephone"], texte, reference)
    except Exception as exc:  # noqa: BLE001
        log.warning("Notification WhatsApp abandonnée (%s)", type(exc).__name__)


def notifier_utilisateur(client_id: str, user_id: Optional[str], texte: str, reference: str = "") -> None:
    """Prévient un utilisateur du client par WhatsApp (arrière-plan ; rien s'il n'a pas de numéro)."""
    if user_id:
        en_arriere_plan(_notifier(client_id, user_id, texte, reference))
