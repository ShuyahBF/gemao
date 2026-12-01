"""Multi-pays : catalogue, numéros internationaux, devise, fuseau, un client = un pays."""
import json

import pays
from conftest import attendre, connecter, entete


def test_normalisation_des_numeros():
    assert pays.normaliser_tel("70 12 34 56", "BF") == "22670123456"            # local -> indicatif du pays
    assert pays.normaliser_tel("+226 70 12 34 56", "CI") == "22670123456"       # « + » : international, le pays du client est ignoré
    assert pays.normaliser_tel("0022670123456", "BF") == "22670123456"
    assert pays.normaliser_tel("22670123456", "BF") == "22670123456"            # indicatif déjà saisi
    assert pays.normaliser_tel("07 12 34 56 78", "CI") == "2250712345678"       # le 0 de tête ivoirien est conservé
    assert pays.normaliser_tel("", "BF") == "" and pays.normaliser_tel(None, "BF") == ""


def test_pays_inconnu_ou_absent_retombe_sur_le_defaut():
    assert pays.info(None)["code"] == "BF" and pays.info("ZZ")["code"] == "BF"
    assert pays.existe("ci") and not pays.existe("ZZ")


def test_catalogue_public(app_client):
    r = app_client.get("/api/pays").json()
    assert {"BF", "CI", "SN", "CM"} <= {p["code"] for p in r}
    assert all({"nom", "indicatif", "devise", "symbole", "fuseau"} <= set(p) for p in r)


def test_client_ivoirien_numeros_devise_et_whatsapp(app_client, monde, faux_sawali):
    root = monde["root"]
    assert app_client.post("/api/clients", headers=entete(root), json={"nom": "Gamma", "pays": "ZZ", "admin_nom": "x", "admin_email": "g@g.ci",
                                                                       "admin_mot_de_passe": "motdepasse-ok"}).status_code == 400
    r = app_client.post("/api/clients", headers=entete(root), json={"nom": "Gamma", "pays": "CI", "admin_nom": "Koné Awa", "admin_email": "admin@gamma.ci",
                                                                    "admin_mot_de_passe": "motdepasse-ok", "admin_telephone": "07 12 34 56 78"})
    assert r.status_code == 201 and r.json()["pays"] == "CI" and r.json()["devise"] == "FCFA"
    cle, emetteur = r.json()["cle_hmac"], r.json()["emetteur"]
    H = entete(connecter(app_client, "admin@gamma.ci", "motdepasse-ok"))
    moi = app_client.get("/api/auth/moi", headers=H).json()
    assert moi["client"]["pays"] == "CI" and moi["telephone"] == "2250712345678"
    # Un numéro local saisi pour un utilisateur reçoit l'indicatif du pays du CLIENT
    u = app_client.post("/api/utilisateurs", headers=H, json={"nom": "Issa", "email": "i@gamma.ci", "telephone": "01 02 03 04 05", "role": "technicien", "mot_de_passe": "technicien-1"})
    assert u.json()["telephone"] == "2250102030405"
    # WhatsApp : « to » en international avec l'indicatif ivoirien
    faux_sawali.clear()
    # Règle du 01/12/2026 : un numéro absent de la clientèle est refusé ; une fois enregistré comme client, il reçoit le message
    assert app_client.post("/api/whatsapp/test", headers=H, json={"telephone": "05 06 07 08 09"}).json()["statut"] == "refuse_hors_clientele"
    assert not faux_sawali
    assert app_client.post("/api/clientele", headers=H, json={"nom": "Client Abidjan", "whatsapp": "05 06 07 08 09"}).status_code == 201
    assert app_client.post("/api/whatsapp/test", headers=H, json={"telephone": "05 06 07 08 09"}).json()["statut"] == "envoye"
    assert json.loads(attendre(faux_sawali)[-1]["corps"])["to"] == "+2250506070809"
    # Client d'un autre pays : étanche et indépendant (clé distincte)
    assert cle != monde["Alpha"]["cle"] and emetteur == "gemao-gamma"


def test_filtre_par_pays_dans_la_liste_des_clients(app_client, monde):
    liste = app_client.get("/api/clients", headers=entete(monde["root"])).json()
    assert {c["pays"] for c in liste} >= {"BF"} and all("pays" in c and "devise" in c for c in liste)


def test_message_whatsapp_libre_borne(app_client, monde, faux_sawali):
    """Message libre : texte transmis tel quel (1000 caractères au plus), vide refusé."""
    H = entete(monde["Alpha"]["jeton"])
    faux_sawali.clear()
    assert app_client.post("/api/whatsapp/test", headers=H, json={"telephone": "70 00 00 01", "texte": "Bonjour, la visite est reportée à demain."}).json()["statut"] == "envoye"
    assert json.loads(attendre(faux_sawali)[-1]["corps"])["message"] == "Bonjour, la visite est reportée à demain."
    assert app_client.post("/api/whatsapp/test", headers=H, json={"telephone": "70 00 00 01", "texte": ""}).status_code == 422
    assert app_client.post("/api/whatsapp/test", headers=H, json={"telephone": "70 00 00 01", "texte": "x" * 1001}).status_code == 422


def test_zero_apres_l_indicatif_est_conserve():
    """Règle du propriétaire : certains numéros commencent par « 0 » APRÈS l'indicatif (ex. +226 07 33 23 13). Ce « 0 » n'est JAMAIS retiré."""
    assert pays.normaliser_tel("+226 07 33 23 13", "BF") == "22607332313"
    assert pays.normaliser_tel("22607332313", "BF") == "22607332313"
    assert pays.normaliser_tel("07 33 23 13", "BF") == "22607332313"              # local : seul l'indicatif est ajouté
    assert pays.normaliser_tel("00226 07 33 23 13", "BF") == "22607332313"
    assert pays.normaliser_tel("07 33 23 13 45", "CI") == "2250733231345"          # autre pays : même principe
