"""Connexion par code WhatsApp : envoi par le modèle « authentification » de SAWALI, code haché, limites, mêmes réponses pour tous."""
import json
import time

import pytest

import codes_connexion
from conftest import attendre, entete

URL = "/api/auth/code-wa"


_dernier = [time.time()]


@pytest.fixture
def horloge():
    """Temps simulé : le code expire / les limites jouent sans attendre vraiment.
    Chaque test démarre 2 heures après la fin du précédent, pour que les limites par heure ne s'additionnent pas d'un test à l'autre."""
    t = [_dernier[0] + 7200]
    ancienne = codes_connexion.horloge
    codes_connexion.horloge = lambda: t[0]
    yield t
    _dernier[0] = t[0]
    codes_connexion.horloge = ancienne


def demander(c, email):
    return c.post(f"{URL}/demander", json={"email": email})


def code_recu(c, faux, email):
    """Demande un code et le relit dans ce que SAWALI a reçu (la seule trace en clair, comme sur le téléphone)."""
    faux.clear()
    assert demander(c, email).status_code == 200
    corps = json.loads(attendre(faux)[-1]["corps"])
    return corps


def test_envoi_du_code_par_le_modele_authentification(app_client, monde, faux_sawali, horloge):
    corps = code_recu(app_client, faux_sawali, "admin@alpha.bf")
    code = corps["code_otp"]
    assert len(code) == 6 and code.isdigit() and code in corps["message"]
    assert corps["to"] == "+22670000001" and corps["source"] == "GeMAO"
    # Jamais de code en clair dans le journal des messages
    # (on contrôle le TEXTE des messages : le code peut apparaître par hasard dans un identifiant hexadécimal)
    textes = [m["texte"] for m in app_client.get("/api/whatsapp/messages", headers=entete(monde["Alpha"]["jeton"])).json()]
    assert not any(code in t for t in textes) and "🔐 Code de connexion (non conservé)" in textes


def test_connexion_avec_le_bon_code_a_usage_unique(app_client, monde, faux_sawali, horloge):
    code = code_recu(app_client, faux_sawali, "admin@alpha.bf")["code_otp"]
    faux = "000000" if code != "000000" else "111111"
    assert app_client.post(f"{URL}/verifier", json={"email": "admin@alpha.bf", "code": faux}).status_code == 401
    ok = app_client.post(f"{URL}/verifier", json={"email": "ADMIN@alpha.bf ", "code": f" {code} "})
    assert ok.status_code == 200 and ok.json()["utilisateur"]["role"] == "admin"
    assert app_client.get("/api/equipements", headers=entete(ok.json()["jeton"])).status_code == 200
    # À usage unique
    assert app_client.post(f"{URL}/verifier", json={"email": "admin@alpha.bf", "code": code}).status_code == 401


def test_expiration_et_limites(app_client, monde, faux_sawali, horloge):
    code = code_recu(app_client, faux_sawali, "admin@alpha.bf")["code_otp"]
    horloge[0] += codes_connexion.DUREE_S + 1                       # 5 minutes passées
    assert app_client.post(f"{URL}/verifier", json={"email": "admin@alpha.bf", "code": code}).status_code == 401
    code2 = code_recu(app_client, faux_sawali, "admin@alpha.bf")["code_otp"]
    # Au plus un code par minute : une 2e demande IMMÉDIATE n'envoie rien
    faux_sawali.clear()
    demander(app_client, "admin@alpha.bf")
    time.sleep(0.4)
    assert len(faux_sawali) == 0
    horloge[0] += codes_connexion.INTERVALLE_S + 1
    # Un nouveau code annule le précédent
    horloge[0] += codes_connexion.INTERVALLE_S + 1
    code3 = code_recu(app_client, faux_sawali, "admin@alpha.bf")["code_otp"]
    if code2 != code3:
        assert app_client.post(f"{URL}/verifier", json={"email": "admin@alpha.bf", "code": code2}).status_code == 401
    assert app_client.post(f"{URL}/verifier", json={"email": "admin@alpha.bf", "code": code3}).status_code == 200


def test_cinq_essais_au_plus(app_client, monde, faux_sawali, horloge):
    horloge[0] += 4000                                              # repart d'un compteur horaire vide
    code = code_recu(app_client, faux_sawali, "admin@alpha.bf")["code_otp"]
    mauvais = "000000" if code != "000000" else "111111"
    for _ in range(codes_connexion.ESSAIS_MAX):
        assert app_client.post(f"{URL}/verifier", json={"email": "admin@alpha.bf", "code": mauvais}).status_code == 401
    # Même le BON code est refusé une fois la limite atteinte
    assert app_client.post(f"{URL}/verifier", json={"email": "admin@alpha.bf", "code": code}).status_code == 401


def test_cinq_codes_par_heure(app_client, monde, faux_sawali, horloge):
    horloge[0] += 8000
    for _ in range(codes_connexion.PAR_HEURE):
        code_recu(app_client, faux_sawali, "admin@alpha.bf")
        horloge[0] += codes_connexion.INTERVALLE_S + 1
    faux_sawali.clear()
    demander(app_client, "admin@alpha.bf")                          # le 6e dans l'heure : rien ne part
    time.sleep(0.5)
    assert len(faux_sawali) == 0


def test_meme_reponse_pour_tous_et_rien_ne_part(app_client, monde, faux_sawali, horloge):
    """Compte inconnu, super-administrateur, utilisateur sans numéro : réponse identique, aucun envoi, aucune fuite."""
    app_client.post("/api/utilisateurs", headers=entete(monde["Alpha"]["jeton"]),
                    json={"nom": "Sans Tel", "email": "sanstel@alpha.bf", "role": "technicien", "mot_de_passe": "technicien-1"})
    reponses = []
    faux_sawali.clear()
    for email in ("inconnu@nulle.part", "root@test.bf", "sanstel@alpha.bf"):
        r = demander(app_client, email)
        assert r.status_code == 200
        reponses.append(r.json())
    time.sleep(0.6)
    assert len(faux_sawali) == 0
    assert all(r == reponses[0] for r in reponses)
    # Vérifier un code sur ces comptes : même refus
    for email in ("inconnu@nulle.part", "root@test.bf", "sanstel@alpha.bf"):
        assert app_client.post(f"{URL}/verifier", json={"email": email, "code": "123456"}).status_code == 401


def test_client_suspendu_ou_whatsapp_coupe(app_client, monde, faux_sawali, horloge):
    horloge[0] += 20000
    cid = monde["Beta"]["client"]["id"]
    root = entete(monde["root"])
    app_client.patch(f"/api/clients/{cid}", headers=root, json={"wa_actif": False})
    faux_sawali.clear()
    demander(app_client, "admin@beta.bf")
    time.sleep(0.5)
    assert len(faux_sawali) == 0                                    # WhatsApp coupé pour ce client : aucun code
    app_client.patch(f"/api/clients/{cid}", headers=root, json={"wa_actif": True})
