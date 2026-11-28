"""Connexion par Google (flux à code, comme auRor) avec un faux Google : seuls les comptes DÉJÀ liés se connectent."""
import base64
import json
import time
from urllib.parse import parse_qs, urlparse

import httpx
import pytest

import google_auth
from conftest import connecter, entete

CLIENT_ID = "id-test.apps.googleusercontent.com"


def jeton_google(sub="google-sub-1", email="awa@gmail.com", verifie=True, aud=CLIENT_ID, exp=None):
    b = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("=")
    return f"{b({'alg': 'none'})}.{b({'iss': 'https://accounts.google.com', 'aud': aud, 'exp': exp or int(time.time()) + 600, 'sub': sub, 'email': email, 'email_verified': verifie, 'name': 'BADINI Awa'})}.x"


@pytest.fixture
def faux_google():
    import routes.google as rg
    etat = {"id_token": jeton_google(), "appels": []}

    def repondre(req: httpx.Request):
        etat["appels"].append(req.content.decode())
        return httpx.Response(200, json={"id_token": etat["id_token"]})

    ancien = rg._transport
    rg._transport = httpx.MockTransport(repondre)
    yield etat
    rg._transport = ancien


def etat_de(url):
    return parse_qs(urlparse(url).query)["state"][0]


def retour(c, etat, code="code-google"):
    return c.get("/api/auth/google/retour", params={"code": code, "state": etat}, follow_redirects=False)


def lier(c, monde, who="Alpha", sub="google-sub-1"):
    u = c.post("/api/auth/google/lier-url", headers=entete(monde[who]["jeton"])).json()["url"]
    assert u.startswith("https://accounts.google.com/") and f"client_id={CLIENT_ID}" in u and "select_account" in u
    return retour(c, etat_de(u))


def test_config_et_demarrage(app_client):
    assert app_client.get("/api/auth/google/config").json() == {"disponible": True}
    r = app_client.get("/api/auth/google/demarrer", follow_redirects=False)
    assert r.status_code == 302 and r.headers["location"].startswith("https://accounts.google.com/")


def test_liaison_puis_connexion(app_client, monde, faux_google):
    r = lier(app_client, monde)
    assert r.status_code == 302 and "lie=1" in r.headers["location"] and "/connexion-google" in r.headers["location"]
    assert app_client.get("/api/auth/google/etat", headers=entete(monde["Alpha"]["jeton"])).json()["lie"] is True
    assert "grant_type=authorization_code" in faux_google["appels"][-1] and "client_secret=secret-test" in faux_google["appels"][-1]   # échange côté serveur avec le secret
    # Connexion : démarrer -> retour -> code à usage unique -> session
    loc = app_client.get("/api/auth/google/demarrer", follow_redirects=False).headers["location"]
    code = parse_qs(urlparse(retour(app_client, etat_de(loc)).headers["location"]).query)["code"][0]
    ok = app_client.post("/api/auth/google/echange", json={"code": code})
    assert ok.status_code == 200 and ok.json()["utilisateur"]["email"] == "admin@alpha.bf"
    assert app_client.get("/api/equipements", headers=entete(ok.json()["jeton"])).status_code == 200
    assert app_client.post("/api/auth/google/echange", json={"code": code}).status_code == 401           # usage unique


def test_aucun_compte_cree_ni_rapproche_par_email(app_client, monde, faux_google):
    faux_google["id_token"] = jeton_google(sub="inconnu", email="admin@alpha.bf")       # même e-mail que le compte, mais pas lié
    loc = app_client.get("/api/auth/google/demarrer", follow_redirects=False).headers["location"]
    assert "erreur=aucun_compte" in retour(app_client, etat_de(loc)).headers["location"]


def test_identite_deja_liee_a_un_autre_compte(app_client, monde, faux_google):
    faux_google["id_token"] = jeton_google(sub="google-sub-1")                          # déjà liée à Alpha par le test précédent
    r = lier(app_client, monde, "Beta")
    assert "erreur=deja_lie" in r.headers["location"]


def test_refus_etat_faux_email_non_verifie_mauvaise_audience(app_client, monde, faux_google):
    assert "erreur=etat" in retour(app_client, "faux.etat").headers["location"]
    loc = app_client.get("/api/auth/google/demarrer", follow_redirects=False).headers["location"]
    for jeton in (jeton_google(verifie=False), jeton_google(aud="autre-client"), jeton_google(exp=int(time.time()) - 5)):
        faux_google["id_token"] = jeton
        assert "erreur=google" in retour(app_client, etat_de(loc)).headers["location"]
    assert "erreur=refuse" in app_client.get("/api/auth/google/retour", params={"state": etat_de(loc), "error": "access_denied"}, follow_redirects=False).headers["location"]


def test_delier_demande_le_mot_de_passe(app_client, monde, faux_google):
    H = entete(monde["Alpha"]["jeton"])
    assert app_client.post("/api/auth/google/delier", headers=H, json={"mot_de_passe": "faux"}).status_code == 401
    assert app_client.post("/api/auth/google/delier", headers=H, json={"mot_de_passe": "motdepasse-ok"}).status_code == 200
    assert app_client.get("/api/auth/google/etat", headers=H).json()["lie"] is False
