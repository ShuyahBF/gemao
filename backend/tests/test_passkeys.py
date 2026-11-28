"""Clés d'accès (WebAuthn) : désactivées sans domaine ; avec domaine, vraies cérémonies d'inscription et de connexion."""
import pytest

from authentificateur import Authentificateur
from conftest import connecter, entete

DOMAINE = "gemao.exemple.bf"
P = "/api/auth/passkey"


def definir_domaine(c, monde, domaine):
    return c.put("/api/parametres/domaine-webauthn", headers=entete(monde["root"]), json={"domaine": domaine})


def inscrire(c, monde, auth, nom="Mon téléphone", jeton=None):
    H = entete(jeton or monde["Alpha"]["jeton"])
    o = c.post(f"{P}/inscription/options", headers=H).json()
    r = c.post(f"{P}/inscription/verifier", headers=H, json={"defi_id": o["defi_id"], "credential": auth.inscrire(o["options"]), "nom": nom})
    return r


def test_desactive_sans_domaine(app_client, monde):
    definir_domaine(app_client, monde, "")
    assert app_client.get(f"{P}/etat").json() == {"actif": False, "domaine": None}
    H = entete(monde["Alpha"]["jeton"])
    assert app_client.post(f"{P}/inscription/options", headers=H).status_code == 403
    assert app_client.post(f"{P}/connexion/options", json={}).status_code == 403
    assert app_client.post(f"{P}/connexion/verifier", json={"defi_id": "x", "credential": {}}).status_code == 403


def test_reglage_du_domaine_reserve_au_super_admin(app_client, monde):
    assert app_client.put("/api/parametres/domaine-webauthn", headers=entete(monde["Alpha"]["jeton"]), json={"domaine": DOMAINE}).status_code == 403
    assert app_client.put("/api/parametres/domaine-webauthn", headers=entete(monde["root"]), json={"domaine": "192.168.1.5"}).status_code == 400
    assert app_client.put("/api/parametres/domaine-webauthn", headers=entete(monde["root"]), json={"domaine": "gemao.exemple.bf:8443"}).status_code == 400
    assert app_client.put("/api/parametres/domaine-webauthn", headers=entete(monde["root"]), json={"domaine": "gemao"}).status_code == 400
    ok = definir_domaine(app_client, monde, " https://GeMAO.Exemple.bf/accueil ")      # URL collée : nettoyée
    assert ok.json() == {"domaine": DOMAINE}
    assert app_client.get(f"{P}/etat").json() == {"actif": True, "domaine": DOMAINE}


def test_inscription_connexion_et_rejeu(app_client, monde):
    definir_domaine(app_client, monde, DOMAINE)
    tel = Authentificateur(DOMAINE)
    r = inscrire(app_client, monde, tel)
    assert r.status_code == 201
    liste = app_client.get(f"{P}/liste", headers=entete(monde["Alpha"]["jeton"])).json()
    assert [(c["nom"], c["utilisable"]) for c in liste] == [("Mon téléphone", True)]
    # Connexion SANS e-mail (clé découvrable) puis AVEC e-mail
    for email in (None, "admin@alpha.bf"):
        o = app_client.post(f"{P}/connexion/options", json={"email": email}).json()
        res = app_client.post(f"{P}/connexion/verifier", json={"defi_id": o["defi_id"], "credential": tel.authentifier(o["options"])})
        assert res.status_code == 200 and res.json()["utilisateur"]["email"] == "admin@alpha.bf"
        assert app_client.get("/api/equipements", headers=entete(res.json()["jeton"])).status_code == 200
    # Rejeu : la même demande ne peut servir qu'une fois
    o = app_client.post(f"{P}/connexion/options", json={}).json()
    rep = tel.authentifier(o["options"])
    assert app_client.post(f"{P}/connexion/verifier", json={"defi_id": o["defi_id"], "credential": rep}).status_code == 200
    assert app_client.post(f"{P}/connexion/verifier", json={"defi_id": o["defi_id"], "credential": rep}).status_code == 400
    # Même clé enregistrée deux fois : refusée
    assert inscrire(app_client, monde, tel).status_code in (400, 409)


def test_refus_mauvaise_origine_signature_ou_inconnue(app_client, monde):
    definir_domaine(app_client, monde, DOMAINE)
    tel = Authentificateur(DOMAINE)
    assert inscrire(app_client, monde, tel).status_code == 201
    # Origine pirate (autre site) : refusée à l'inscription comme à la connexion
    pirate = Authentificateur(DOMAINE, origine="https://pirate.exemple.bf")
    assert inscrire(app_client, monde, pirate, "Pirate").status_code == 400
    o = app_client.post(f"{P}/connexion/options", json={}).json()
    tel_pirate_origine = Authentificateur(DOMAINE, origine="https://pirate.exemple.bf")
    tel_pirate_origine.id, tel_pirate_origine.cle = tel.id, tel.cle                # même clé, mauvais site
    assert app_client.post(f"{P}/connexion/verifier", json={"defi_id": o["defi_id"], "credential": tel_pirate_origine.authentifier(o["options"])}).status_code == 401
    # Clé inconnue
    inconnue = Authentificateur(DOMAINE)
    o = app_client.post(f"{P}/connexion/options", json={}).json()
    assert app_client.post(f"{P}/connexion/verifier", json={"defi_id": o["defi_id"], "credential": inconnue.authentifier(o["options"])}).status_code == 401
    # Signature faite avec une autre clé privée
    faux = Authentificateur(DOMAINE)
    faux.id = tel.id
    o = app_client.post(f"{P}/connexion/options", json={}).json()
    assert app_client.post(f"{P}/connexion/verifier", json={"defi_id": o["defi_id"], "credential": faux.authentifier(o["options"])}).status_code == 401
    # Mauvais domaine dans l'empreinte signée
    o = app_client.post(f"{P}/connexion/options", json={}).json()
    assert app_client.post(f"{P}/connexion/verifier", json={"defi_id": o["defi_id"], "credential": tel.authentifier(o["options"], domaine="autre.exemple.bf")}).status_code == 401


def test_changement_de_domaine_et_suppression(app_client, monde):
    definir_domaine(app_client, monde, DOMAINE)
    tel = Authentificateur(DOMAINE)
    assert inscrire(app_client, monde, tel, "Ancien").status_code == 201
    definir_domaine(app_client, monde, "autre.exemple.bf")                          # nouveau domaine : l'ancienne clé ne marche plus
    H = entete(monde["Alpha"]["jeton"])
    liste = app_client.get(f"{P}/liste", headers=H).json()
    assert any(c["nom"] == "Ancien" and c["utilisable"] is False for c in liste)
    o = app_client.post(f"{P}/connexion/options", json={}).json()
    assert app_client.post(f"{P}/connexion/verifier", json={"defi_id": o["defi_id"], "credential": tel.authentifier(o["options"])}).status_code == 401
    # Suppression : seulement ses propres clés
    pid = liste[0]["id"]
    assert app_client.delete(f"{P}/{pid}", headers=entete(monde["Beta"]["jeton"])).status_code == 404
    assert app_client.delete(f"{P}/{pid}", headers=H).status_code == 204
    # Retour au domaine d'origine puis désactivation
    definir_domaine(app_client, monde, "")
    assert app_client.get(f"{P}/etat").json()["actif"] is False


def test_client_suspendu_refuse(app_client, monde):
    definir_domaine(app_client, monde, DOMAINE)
    tel = Authentificateur(DOMAINE)
    assert inscrire(app_client, monde, tel, jeton=monde["Beta"]["jeton"]).status_code == 201
    cid = monde["Beta"]["client"]["id"]
    app_client.patch(f"/api/clients/{cid}", headers=entete(monde["root"]), json={"actif": False})
    try:
        o = app_client.post(f"{P}/connexion/options", json={}).json()
        assert app_client.post(f"{P}/connexion/verifier", json={"defi_id": o["defi_id"], "credential": tel.authentifier(o["options"])}).status_code == 403
    finally:
        app_client.patch(f"/api/clients/{cid}", headers=entete(monde["root"]), json={"actif": True})
        definir_domaine(app_client, monde, "")
