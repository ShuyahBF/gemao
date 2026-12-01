"""Parcours complet : clients, isolation, interventions, stock, préventif, WhatsApp signé."""
import hashlib
import hmac
import json
import time

from conftest import attendre, connecter, entete


def signer_webhook(cle, emetteur, corps, ts=None):
    """Retour SAWALI : en-tête X-Emetteur = « sawali » (jamais le code du client), signature HMAC avec la clé du client."""
    ts = str(ts or int(time.time()))
    sig = hmac.new(cle.encode(), f"{ts}.{corps}".encode(), hashlib.sha256).hexdigest()
    return {"X-Emetteur": "sawali", "X-Timestamp": ts, "X-Signature": sig, "Content-Type": "application/json"}


def reponse(mid, de, texte):
    """Corps « reponse » tel que SAWALI l'envoie à l'URL de retour."""
    return json.dumps({"type": "reponse", "id_origine": "x", "de": de, "texte": texte, "media": None,
                       "date": "2026-11-28T10:00:00+00:00", "message_id": mid}, ensure_ascii=False)


def test_cle_hmac_montree_une_seule_fois(app_client, monde):
    root = monde["root"]
    liste = app_client.get("/api/clients", headers=entete(root)).json()
    assert {c["code"] for c in liste} >= {"alpha", "beta"}
    assert all("cle_hmac" not in c and "cle_hmac_chiffree" not in c for c in liste)
    assert all(c["cle_hmac_empreinte"] for c in liste)
    # Un admin de client ne peut pas gérer les clients
    assert app_client.get("/api/clients", headers=entete(monde["Alpha"]["jeton"])).status_code == 403


def test_rotation_invalide_ancienne_cle(app_client, monde, faux_sawali):
    z = monde["Alpha"]
    vieille = z["cle"]
    r = app_client.post(f"/api/clients/{z['client']['id']}/rotation-cle", headers=entete(monde["root"]))
    z["cle"] = r.json()["cle_hmac"]
    assert z["cle"] != vieille
    corps = reponse("r1", "+22670000001", "bonjour")
    h = signer_webhook(vieille, z["client"]["emetteur"], corps)
    assert app_client.post("/api/webhooks/sawali", content=corps, headers=h).status_code == 401


def test_isolation_entre_clients(app_client, monde):
    za, al = monde["Alpha"], monde["Beta"]
    r = app_client.post("/api/equipements", headers=entete(za["jeton"]), json={"code": "GEN-1", "nom": "Groupe électrogène"})
    assert r.status_code == 201
    # Même code autorisé chez un autre client, mais les listes sont étanches
    assert app_client.post("/api/equipements", headers=entete(al["jeton"]), json={"code": "GEN-1", "nom": "Autre"}).status_code == 201
    assert [e["nom"] for e in app_client.get("/api/equipements", headers=entete(za["jeton"])).json()] == ["Groupe électrogène"]
    assert [e["nom"] for e in app_client.get("/api/equipements", headers=entete(al["jeton"])).json()] == ["Autre"]
    # Un admin ne peut pas se faire passer pour un autre client avec X-Client-Id
    e = app_client.get("/api/equipements", headers=entete(za["jeton"], al["client"]["id"])).json()
    assert [x["nom"] for x in e] == ["Groupe électrogène"]
    # Le super-admin doit choisir un client
    assert app_client.get("/api/equipements", headers=entete(monde["root"])).status_code == 400


def test_intervention_cloture_stock_et_whatsapp(app_client, monde, faux_sawali):
    z = monde["Alpha"]
    H = entete(z["jeton"])
    cid = z["client"]["id"]
    tech = app_client.post("/api/utilisateurs", headers=H, json={"nom": "Issa", "email": "issa@alpha.bf", "telephone": "22670111111",
                                                                "role": "technicien", "mot_de_passe": "technicien-1"}).json()
    eq = [e for e in app_client.get("/api/equipements", headers=H).json() if e["code"] == "GEN-1"][0]
    piece = app_client.post("/api/pieces", headers=H, json={"code": "FIL-1", "nom": "Filtre", "stock": 5, "seuil": 3, "prix_unitaire": 2000}).json()
    ot = app_client.post("/api/interventions", headers=H, json={"equipement_id": eq["id"], "titre": "Ne démarre plus", "arret_production": True}).json()
    assert ot["numero"].startswith("OT-") and ot["numero"].endswith("-0001")
    assert [e for e in app_client.get("/api/equipements", headers=H).json() if e["id"] == eq["id"]][0]["etat"] == "en_panne"

    faux_sawali.clear()
    assert app_client.post(f"/api/interventions/{ot['id']}/planifier", headers=H, json={"technicien_id": tech["id"]}).status_code == 200
    # WhatsApp sortant (arrière-plan) signé avec la clé de CE client, émetteur de CE client
    wa = attendre(faux_sawali)[-1]
    assert wa["url"] == "https://sawali.test/api/wa"
    assert wa["entetes"]["x-emetteur"] == z["client"]["emetteur"]
    ts, sig = wa["entetes"]["x-timestamp"], wa["entetes"]["x-signature"]
    assert sig == hmac.new(z["cle"].encode(), f"{ts}.{wa['corps']}".encode(), hashlib.sha256).hexdigest()
    corps_wa = json.loads(wa["corps"])
    assert corps_wa["to"] == "+22670111111" and corps_wa["source"] == "GeMAO" and corps_wa["id"]   # protocole ZandGo

    # Transition interdite : clôturer sans avoir démarré
    assert app_client.post(f"/api/interventions/{ot['id']}/cloturer", headers=H, json={"rapport": "Rapport ok"}).status_code == 409
    assert app_client.post(f"/api/interventions/{ot['id']}/demarrer", headers=H).status_code == 200
    # Stock insuffisant : rien n'est sorti
    assert app_client.post(f"/api/interventions/{ot['id']}/cloturer", headers=H,
                           json={"rapport": "Rapport ok", "pieces": [{"piece_id": piece["id"], "quantite": 9}]}).status_code == 409
    assert [p for p in app_client.get("/api/pieces", headers=H).json() if p["id"] == piece["id"]][0]["stock"] == 5
    r = app_client.post(f"/api/interventions/{ot['id']}/cloturer", headers=H,
                        json={"rapport": "Filtre remplacé", "pieces": [{"piece_id": piece["id"], "quantite": 3}], "cout_main_oeuvre": 5000})
    assert r.status_code == 200, r.text
    assert r.json()["cout_total"] == 11000 and r.json()["statut"] == "terminee"
    assert [e for e in app_client.get("/api/equipements", headers=H).json() if e["id"] == eq["id"]][0]["etat"] == "en_service"
    t = app_client.get("/api/tableau", headers=H).json()
    assert t["interventions_par_statut"]["terminee"] == 1 and t["cout_total"] == 11000
    assert [p["code"] for p in t["pieces_sous_seuil"]] == ["FIL-1"]       # stock 2 <= seuil 3


def test_webhook_whatsapp_cree_une_panne(app_client, monde, faux_sawali):
    z = monde["Alpha"]
    H = entete(z["jeton"])
    corps = reponse("wamid-1", "+22670000001", "PANNE gen-1 Fuite d'huile")
    h = signer_webhook(z["cle"], z["client"]["emetteur"], corps)
    faux_sawali.clear()
    r = app_client.post("/api/webhooks/sawali", content=corps, headers=h)
    assert r.status_code == 200, r.text
    assert "OT-" in json.loads(attendre(faux_sawali)[-1]["corps"])["message"]    # réponse WhatsApp avec le numéro
    assert any(o["source"] == "whatsapp" and o["titre"] == "Fuite d'huile" for o in app_client.get("/api/interventions", headers=H).json())
    # Rejeu du même message : ignoré, pas de seconde intervention
    n = len(app_client.get("/api/interventions", headers=H).json())
    assert app_client.post("/api/webhooks/sawali", content=corps, headers=h).json().get("doublon") is True
    assert len(app_client.get("/api/interventions", headers=H).json()) == n


def test_webhook_refuse_mauvaise_signature_et_autre_client(app_client, monde):
    z, al = monde["Alpha"], monde["Beta"]
    corps = reponse("x", "+22670000001", "PANNE GEN-1 test")
    # Signé avec la clé de Beta mais présenté comme Alpha -> refusé
    h = signer_webhook(al["cle"], z["client"]["emetteur"], corps)
    assert app_client.post(f"/api/webhooks/sawali/{z['client']['code']}", content=corps, headers=h).status_code == 401
    # Émetteur inconnu / sans en-têtes
    assert app_client.post("/api/webhooks/sawali", content=corps, headers={"X-Emetteur": "inconnu"}).status_code == 401
    assert app_client.post("/api/webhooks/sawali", content=corps).status_code == 401
    # Horodatage trop ancien
    h = signer_webhook(z["cle"], z["client"]["emetteur"], corps, ts=int(time.time()) - 3600)
    assert app_client.post("/api/webhooks/sawali", content=corps, headers=h).status_code == 401


def test_numero_inconnu_et_aide(app_client, monde, faux_sawali):
    z = monde["Alpha"]
    # Numéro INCONNU : il peut écrire, GeMAO ne lui répond pas. Utilisateur connu : l'aide.
    corps = reponse("m1", "+22699999999", "PANNE GEN-1 x")
    faux_sawali.clear()
    assert app_client.post("/api/webhooks/sawali", content=corps, headers=signer_webhook(z["cle"], z["client"]["emetteur"], corps)).status_code == 200
    assert not attendre(faux_sawali, 1, delai=0.3)
    corps = reponse("m2", "+22670000001", "bonjour")
    faux_sawali.clear()
    assert app_client.post("/api/webhooks/sawali", content=corps, headers=signer_webhook(z["cle"], z["client"]["emetteur"], corps)).status_code == 200
    assert "PANNE <code" in json.loads(attendre(faux_sawali)[-1]["corps"])["message"]


def test_message_inconnu_enregistre_comme_client_puis_reponse(app_client, monde, faux_sawali):
    """Un numéro sans correspondance écrit : message gardé ; l'administrateur l'enregistre comme client ; GeMAO peut alors lui répondre,
    et ce client signale une panne sur SON équipement seulement."""
    z = monde["Alpha"]
    H = entete(z["jeton"])
    corps = reponse("m-inconnu", "+22677777777", "PANNE CLI-1 ne marche plus")
    app_client.post("/api/webhooks/sawali", content=corps, headers=signer_webhook(z["cle"], z["client"]["emetteur"], corps))
    msg = next(m for m in app_client.get("/api/whatsapp/messages", headers=H).json() if m["reference"] == "m-inconnu")
    assert msg["connu"] is False
    f = app_client.post(f"/api/whatsapp/messages/{msg['id']}/enregistrer-client", headers=H, json={"nom": "Dispensaire Zongo", "type": "sante"})
    assert f.status_code == 201 and f.json()["whatsapp"] == "22677777777"
    assert app_client.post(f"/api/whatsapp/messages/{msg['id']}/enregistrer-client", headers=H, json={"nom": "Autre nom"}).status_code == 409   # déjà connu
    assert next(m for m in app_client.get("/api/whatsapp/messages", headers=H).json() if m["reference"] == "m-inconnu")["client_nom"] == "Dispensaire Zongo"
    # Deux équipements : un à lui, un à personne
    mien = app_client.post("/api/equipements", headers=H, json={"code": "CLI-1", "nom": "Stérilisateur", "clientele_id": f.json()["id"]}).json()
    app_client.post("/api/equipements", headers=H, json={"code": "CLI-2", "nom": "Autre machine"})
    for mid, code, attendu in (("m-c1", "CLI-1", "enregistrée pour Stérilisateur"), ("m-c2", "CLI-2", "introuvable")):
        corps = reponse(mid, "+22677777777", f"PANNE {code} arrêt total")
        faux_sawali.clear()
        app_client.post("/api/webhooks/sawali", content=corps, headers=signer_webhook(z["cle"], z["client"]["emetteur"], corps))
        assert attendu in json.loads(attendre(faux_sawali)[-1]["corps"])["message"]
    assert mien["id"]


def test_preventif_genere_les_ot_echus(app_client, monde):
    z = monde["Alpha"]
    H = entete(z["jeton"])
    eq = [e for e in app_client.get("/api/equipements", headers=H).json() if e["code"] == "GEN-1"][0]
    p = app_client.post("/api/preventif", headers=H, json={"equipement_id": eq["id"], "titre": "Vidange 250 h", "periodicite_jours": 30, "prochaine_date": "2020-01-01"})
    assert p.status_code == 201
    assert app_client.post("/api/preventif/generer", headers=H).json()["nombre"] == 1
    assert app_client.post("/api/preventif/generer", headers=H).json()["nombre"] == 0   # pas de doublon


def test_demandeur_ne_voit_que_ses_demandes(app_client, monde):
    z = monde["Alpha"]
    H = entete(z["jeton"])
    app_client.post("/api/utilisateurs", headers=H, json={"nom": "Awa", "email": "awa@alpha.bf", "role": "demandeur", "mot_de_passe": "demandeur-1"})
    jd = connecter(app_client, "awa@alpha.bf", "demandeur-1")
    eq = app_client.get("/api/equipements", headers=H).json()[0]
    assert app_client.post("/api/interventions", headers=entete(jd), json={"equipement_id": eq["id"], "titre": "Bruit anormal"}).status_code == 201
    assert len(app_client.get("/api/interventions", headers=entete(jd)).json()) == 1
    assert app_client.get("/api/tableau", headers=entete(jd)).status_code == 403
    assert app_client.post("/api/equipements", headers=entete(jd), json={"code": "Z", "nom": "z"}).status_code == 403


def test_connexion_refusee(app_client, monde):
    assert app_client.post("/api/auth/connexion", json={"email": "admin@alpha.bf", "mot_de_passe": "faux"}).status_code == 401
    assert app_client.get("/api/equipements").status_code == 401


def test_cle_fournie_par_sawali_sortant_et_retour(app_client, monde, faux_sawali):
    """SAWALI GÉNÈRE la clé de l'émetteur : GeMAO la reçoit (création ou saisie), signe avec elle et vérifie les retours avec elle."""
    root = monde["root"]
    cle_sawali = "cle-generee-par-sawali-0123456789abcdef"
    r = app_client.post("/api/clients", headers=entete(root), json={
        "nom": "Alpha Centaury", "pays": "BF", "admin_nom": "BADINI Awa", "admin_email": "admin@centaury.bf",
        "admin_mot_de_passe": "motdepasse-ok", "admin_telephone": "70 00 00 09", "cle_hmac": cle_sawali})
    assert r.status_code == 201 and "cle_hmac" not in r.json() and r.json()["cle_fournie"] is True
    assert r.json()["emetteur"] == "gemao-alpha-centaury" and r.json()["url_retour"] == "/webhooks/sawali/alpha-centaury"
    H = entete(connecter(app_client, "admin@centaury.bf", "motdepasse-ok"))
    # Sortant : signé avec la clé de SAWALI, émetteur = code SAWALI
    faux_sawali.clear()
    assert app_client.post("/api/whatsapp/test", headers=H, json={"telephone": "70 00 00 09"}).json()["statut"] == "envoye"
    wa = faux_sawali[-1]
    sig = hmac.new(cle_sawali.encode(), f"{wa['entetes']['x-timestamp']}.{wa['corps']}".encode(), hashlib.sha256).hexdigest()
    assert wa["entetes"]["x-emetteur"] == "gemao-alpha-centaury" and wa["entetes"]["x-signature"] == sig
    # Retour : URL avec code ET URL générique (retrouve le client par sa clé), mêmes résultats
    for k, url in enumerate(("/api/webhooks/sawali/alpha-centaury", "/api/webhooks/sawali")):
        corps = reponse(f"w{k}", "+22670000009", "bonjour")
        assert app_client.post(url, content=corps, headers=signer_webhook(cle_sawali, "x", corps)).status_code == 200
    # Statut « remis » : met à jour le message sortant (id transmis à SAWALI)
    id_ext = json.loads(wa["corps"])["id"]
    st = json.dumps({"type": "statut", "id": id_ext, "message_id": "wamid.1", "statut": "delivered", "erreur": None, "date": "2026-11-28T10:00:00+00:00"})
    assert app_client.post("/api/webhooks/sawali/alpha-centaury", content=st, headers=signer_webhook(cle_sawali, "x", st)).status_code == 200
    msgs = app_client.get("/api/whatsapp/messages", headers=H).json()
    assert any(m.get("id_externe") == id_ext and m["statut"] == "remis" for m in msgs)
    # Désinscription et type inconnu : accusés de réception, jamais d'erreur
    for corps in (json.dumps({"type": "desinscription", "de": "+22670000009", "date": "x"}), json.dumps({"type": "nouveau-type"})):
        assert app_client.post("/api/webhooks/sawali/alpha-centaury", content=corps, headers=signer_webhook(cle_sawali, "x", corps)).status_code == 200
    # Saisie d'une nouvelle clé de SAWALI (changement de clé côté SAWALI) : l'ancienne ne marche plus
    cid = r.json()["id"]
    assert app_client.put(f"/api/clients/{cid}/cle-hmac", headers=entete(root), json={"cle": "trop court"}).status_code == 400
    nouvelle = "nouvelle-cle-sawali-0123456789abcdef"
    v = app_client.put(f"/api/clients/{cid}/cle-hmac", headers=entete(root), json={"cle": f"  {nouvelle}  "})
    assert v.status_code == 200 and "cle_hmac_chiffree" not in v.json() and nouvelle not in json.dumps(v.json())
    corps = reponse("w9", "+22670000009", "bonjour")
    assert app_client.post("/api/webhooks/sawali/alpha-centaury", content=corps, headers=signer_webhook(cle_sawali, "x", corps)).status_code == 401
    assert app_client.post("/api/webhooks/sawali/alpha-centaury", content=corps, headers=signer_webhook(nouvelle, "x", corps)).status_code == 200


def test_reinitialisation_mot_de_passe(app_client, monde):
    """Mot de passe perdu : l'admin (ou le super-admin) génère un mot de passe TEMPORAIRE, montré une fois ; changement obligatoire ; sessions fermées."""
    z = monde["Alpha"]
    H = entete(z["jeton"])
    u = app_client.post("/api/utilisateurs", headers=H, json={"nom": "Perdu", "email": "perdu@alpha.bf", "role": "technicien", "mot_de_passe": "ancien-mdp-1"}).json()
    vieux_jeton = connecter(app_client, "perdu@alpha.bf", "ancien-mdp-1")
    assert app_client.get("/api/equipements", headers=entete(vieux_jeton)).status_code == 200
    # Droits : un technicien ne peut pas réinitialiser ; on ne se réinitialise pas soi-même ; pas d'utilisateur d'un autre client
    assert app_client.post(f"/api/utilisateurs/{u['id']}/reinitialiser-mot-de-passe", headers=entete(vieux_jeton)).status_code == 403
    moi_admin = app_client.get("/api/auth/moi", headers=H).json()
    assert app_client.post(f"/api/utilisateurs/{moi_admin['id']}/reinitialiser-mot-de-passe", headers=H).status_code == 400
    assert app_client.post(f"/api/utilisateurs/{u['id']}/reinitialiser-mot-de-passe", headers=entete(monde["Beta"]["jeton"])).status_code == 404
    # Réinitialisation par l'admin du client
    r = app_client.post(f"/api/utilisateurs/{u['id']}/reinitialiser-mot-de-passe", headers=H)
    assert r.status_code == 200
    temp = r.json()["mot_de_passe_temporaire"]
    assert len(temp) == 12 and any(c.isdigit() for c in temp) and any(c.isupper() for c in temp) and any(c.islower() for c in temp)
    liste = json.dumps(app_client.get("/api/utilisateurs", headers=H).json())
    assert '"mdp"' not in liste and "scrypt$" not in liste and temp not in liste       # jamais de mot de passe ni de hachage dans une liste
    # Ancien mot de passe et ancienne session : refusés
    assert app_client.post("/api/auth/connexion", json={"email": "perdu@alpha.bf", "mot_de_passe": "ancien-mdp-1"}).status_code == 401
    assert app_client.get("/api/equipements", headers=entete(vieux_jeton)).status_code == 401
    # Connexion avec le temporaire : tout est bloqué (403) sauf « moi » et le changement
    c = app_client.post("/api/auth/connexion", json={"email": "perdu@alpha.bf", "mot_de_passe": temp}).json()
    assert c["utilisateur"]["doit_changer_mdp"] is True
    Ht = entete(c["jeton"])
    assert app_client.get("/api/equipements", headers=Ht).status_code == 403
    assert app_client.get("/api/auth/moi", headers=Ht).json()["doit_changer_mdp"] is True
    # Changement : mauvais ancien, trop court, identique -> refusés ; puis accepté
    ch = lambda a, n: app_client.post("/api/auth/changer-mot-de-passe", headers=Ht, json={"ancien": a, "nouveau": n})
    assert ch("faux", "nouveau-mdp-9").status_code == 401 and ch(temp, "court").status_code == 400 and ch(temp, temp).status_code == 400
    ok = ch(temp, "nouveau-mdp-9")
    assert ok.status_code == 200
    nouveau_jeton = ok.json()["jeton"]
    assert app_client.get("/api/equipements", headers=entete(nouveau_jeton)).status_code == 200
    assert app_client.get("/api/equipements", headers=Ht).status_code == 401                          # l'ancien jeton est fermé
    assert connecter(app_client, "perdu@alpha.bf", "nouveau-mdp-9")
    # Le super-administrateur peut aussi le faire (client choisi)
    root = monde["root"]
    r2 = app_client.post(f"/api/utilisateurs/{u['id']}/reinitialiser-mot-de-passe", headers=entete(root, z["client"]["id"]))
    assert r2.status_code == 200 and r2.json()["mot_de_passe_temporaire"] != temp


def test_modifier_equipement_et_piece_deja_crees(app_client, monde):
    """Un équipement / une pièce existants se modifient ; le code reste unique ; la correction de stock est tracée."""
    h = entete(monde["Alpha"]["jeton"])
    a = app_client.post("/api/equipements", json={"code": "MOD-1", "nom": "Pompe"}, headers=h).json()
    app_client.post("/api/equipements", json={"code": "MOD-2", "nom": "Autre"}, headers=h)
    r = app_client.patch(f"/api/equipements/{a['id']}", json={"code": "MOD-9", "nom": "Pompe B", "etat": "en_panne"}, headers=h)
    assert r.status_code == 200 and r.json()["code"] == "MOD-9" and r.json()["etat"] == "en_panne"
    assert app_client.patch(f"/api/equipements/{a['id']}", json={"code": "MOD-2"}, headers=h).status_code == 409
    p = app_client.post("/api/pieces", json={"code": "PM-1", "nom": "Joint", "stock": 5}, headers=h).json()
    r = app_client.patch(f"/api/pieces/{p['id']}", json={"nom": "Joint torique", "stock": 8, "seuil": 2, "prix_unitaire": 150}, headers=h).json()
    assert r["nom"] == "Joint torique" and r["stock"] == 8 and r["seuil"] == 2 and r["prix_unitaire"] == 150
    mv = app_client.get(f"/api/pieces/{p['id']}/mouvements", headers=h).json()
    assert mv[0]["motif"] == "Correction de stock" and mv[0]["quantite"] == 3 and mv[0]["sens"] == "entree"
    assert app_client.patch("/api/pieces/inconnu", json={"nom": "x"}, headers=h).status_code == 404


def test_modifier_intervention_plan_client_inactiver_et_supprimer(app_client, monde):
    """Lot 17 : modifications, inactivation, suppression réservée au super-admin et seulement sans donnée."""
    c, root = app_client, monde["root"]
    h = entete(monde["Alpha"]["jeton"])
    hr = entete(root, monde["Alpha"]["client"]["id"])
    eq = c.post("/api/equipements", json={"code": "L17-1", "nom": "Groupe"}, headers=h).json()
    vide = c.post("/api/equipements", json={"code": "L17-2", "nom": "Vide"}, headers=h).json()
    # Intervention : modifiable tant qu'ouverte ; terminée / annulée = refus
    ot = c.post("/api/interventions", json={"equipement_id": eq["id"], "titre": "Fuite d'huile"}, headers=h).json()
    r = c.patch(f"/api/interventions/{ot['id']}", json={"titre": "Fuite d'huile moteur", "priorite": "haute"}, headers=h)
    assert r.status_code == 200 and r.json()["priorite"] == "haute" and r.json()["titre"] == "Fuite d'huile moteur"
    # Plan préventif : modification, inactivation, réactivation
    pl = c.post("/api/preventif", json={"equipement_id": eq["id"], "titre": "Graissage", "periodicite_jours": 30}, headers=h).json()
    assert c.patch(f"/api/preventif/{pl['id']}", json={"periodicite_jours": 15, "actif": False}, headers=h).json()["actif"] is False
    assert pl["id"] not in [x["id"] for x in c.get("/api/preventif", headers=h).json()]
    assert pl["id"] in [x["id"] for x in c.get("/api/preventif?inactifs=true", headers=h).json()]
    assert c.patch(f"/api/preventif/{pl['id']}", json={"actif": True}, headers=h).json()["periodicite_jours"] == 15
    # Équipement inactif : plus d'intervention possible ; suppression refusée à l'admin du client
    assert c.patch(f"/api/equipements/{vide['id']}", json={"actif": False}, headers=h).json()["actif"] is False
    assert c.post("/api/interventions", json={"equipement_id": vide["id"], "titre": "Test inactif"}, headers=h).status_code == 409
    assert c.delete(f"/api/equipements/{vide['id']}", headers=h).status_code == 403
    # Suppression super-admin : refusée avec des données (409), acceptée sans donnée
    assert c.delete(f"/api/equipements/{eq['id']}", headers=hr).status_code == 409
    assert c.delete(f"/api/equipements/{vide['id']}", headers=hr).status_code == 204
    pu = c.post("/api/pieces", json={"code": "L17-P", "nom": "Bague", "stock": 2}, headers=h).json()
    pv = c.post("/api/pieces", json={"code": "L17-V", "nom": "Neuve"}, headers=h).json()
    c.post(f"/api/pieces/{pu['id']}/mouvement", json={"quantite": 1, "sens": "entree"}, headers=h)
    assert c.delete(f"/api/pieces/{pu['id']}", headers=hr).status_code == 409
    assert c.delete(f"/api/pieces/{pv['id']}", headers=hr).status_code == 204
    # Client : modification du nom et du pays ; suppression refusée (il a des données), jamais à l'admin du client
    cl = monde["Alpha"]["client"]["id"]
    r = c.patch(f"/api/clients/{cl}", json={"nom": "Alpha SA", "pays": "ci"}, headers=entete(root)).json()
    assert r["nom"] == "Alpha SA" and r["pays"] == "CI"
    assert c.delete(f"/api/clients/{cl}", headers=entete(root)).status_code == 409
    assert c.delete(f"/api/clients/{cl}", headers=h).status_code == 403
    # Client sans aucune donnée : supprimé avec son administrateur de départ
    n = c.post("/api/clients", headers=entete(root), json={"nom": "Sans Donnee", "admin_nom": "A S", "admin_email": "admin@sansdonnee.bf",
                                                           "admin_mot_de_passe": "motdepasse-ok"})
    assert n.status_code == 201, n.text
    n = n.json()
    assert c.delete(f"/api/clients/{n['id']}", headers=entete(root)).status_code == 204


def test_utilisateurs_modifier_inactiver_proteger_dernier_admin(app_client, monde, faux_sawali):
    """Lot 18 : modification d'un utilisateur, dernier admin protégé, suppression super-admin sans donnée ; WhatsApp sur équipement inactif."""
    c = app_client
    h = entete(monde["Beta"]["jeton"]); hr = entete(monde["root"], monde["Beta"]["client"]["id"])
    u = c.post("/api/utilisateurs", headers=h, json={"nom": "Tech Un", "email": "tech1@beta.bf", "role": "technicien",
                                                      "mot_de_passe": "motdepasse-ok", "telephone": "22670001234"}).json()
    r = c.patch(f"/api/utilisateurs/{u['id']}", headers=h, json={"nom": "Tech Deux", "role": "demandeur", "telephone": ""}).json()
    assert r["nom"] == "Tech Deux" and r["role"] == "demandeur" and r["telephone"] is None and r["actif"] is True
    assert c.patch(f"/api/utilisateurs/{u['id']}", headers=h, json={"email": "admin@beta.bf"}).status_code == 409
    assert c.patch(f"/api/utilisateurs/{u['id']}", headers=h, json={"actif": False}).json()["actif"] is False
    assert c.patch(f"/api/utilisateurs/{u['id']}", headers=h, json={"actif": True}).json()["actif"] is True
    admin = next(x for x in c.get("/api/utilisateurs", headers=h).json() if x["role"] == "admin")
    assert c.patch(f"/api/utilisateurs/{admin['id']}", headers=h, json={"role": "technicien"}).status_code == 400   # son propre rôle
    assert c.delete(f"/api/utilisateurs/{admin['id']}/definitif", headers=h).status_code == 403
    assert c.delete(f"/api/utilisateurs/{admin['id']}/definitif", headers=hr).status_code == 409                  # dernier admin
    assert c.delete(f"/api/utilisateurs/{u['id']}/definitif", headers=hr).status_code == 204                     # sans donnée
    # WhatsApp (par le webhook signé) : PANNE sur équipement inactif = réponse claire ; description trop courte = pas d'erreur
    z = monde["Beta"]
    c.post("/api/equipements", json={"code": "WA-INA", "nom": "Inactif"}, headers=h)
    c.post("/api/equipements", json={"code": "WA-OK", "nom": "Actif"}, headers=h)
    e = next(x for x in c.get("/api/equipements", headers=h).json() if x["code"] == "WA-INA")
    c.patch(f"/api/equipements/{e['id']}", json={"actif": False}, headers=h)
    for mid, texte, attendu in (("l18-1", "PANNE WA-INA fuite", "inactif"), ("l18-2", "PANNE WA-OK x", "OT-")):
        corps = reponse(mid, "+22670000002", texte)
        faux_sawali.clear()
        assert c.post("/api/webhooks/sawali", content=corps, headers=signer_webhook(z["cle"], z["client"]["emetteur"], corps)).status_code == 200
        assert attendu in json.loads(attendre(faux_sawali)[-1]["corps"])["message"]


def test_fiche_equipement_pieces_liees_et_fichiers(app_client, monde):
    """Lot 19 : fiche technique, pièces de rechange liées avec cycle de vie, photos et documents isolés par client."""
    import base64
    c = app_client; h = entete(monde["Alpha"]["jeton"]); hb = entete(monde["Beta"]["jeton"])
    p = c.post("/api/pieces", json={"code": "L19-P", "nom": "Filtre", "stock": 4, "seuil": 1}, headers=h).json()
    eq = c.post("/api/equipements", headers=h, json={"code": "L19-E", "nom": "Compresseur", "numero_serie": "SN-123", "modele": "X200", "fabricant": "Atlas",
                "date_mise_en_service": "2020-01-15", "duree_vie_ans": 10, "pieces_liees": [{"piece_id": p["id"], "quantite": 2, "cycle_mois": 6}]}).json()
    assert eq["fabricant"] == "Atlas" and eq["pieces_liees"][0]["cycle_mois"] == 6
    assert c.patch(f"/api/equipements/{eq['id']}", headers=h, json={"pieces_liees": [{"piece_id": "inconnue"}]}).status_code == 404
    lies = c.get(f"/api/equipements/{eq['id']}/pieces-liees", headers=h).json()
    assert lies[0]["statut"] == "en_retard" and lies[0]["prochain_remplacement"] == "2020-07-15" and lies[0]["nom"] == "Filtre"
    # Un remplacement réel (intervention terminée consommant la pièce) repart de sa date
    ot = c.post("/api/interventions", headers=h, json={"equipement_id": eq["id"], "titre": "Changer le filtre"}).json()
    c.post(f"/api/interventions/{ot['id']}/demarrer", headers=h)
    assert c.post(f"/api/interventions/{ot['id']}/cloturer", headers=h, json={"rapport": "Filtre changé", "pieces": [{"piece_id": p["id"], "quantite": 1}]}).status_code == 200
    l2 = c.get(f"/api/equipements/{eq['id']}/pieces-liees", headers=h).json()[0]
    assert l2["dernier_remplacement"] and l2["stock"] == 3
    assert len(c.get(f"/api/equipements/{eq['id']}/historique", headers=h).json()) == 1
    # Fichiers : signature contrôlée, isolation entre clients, catalogue
    png = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"0" * 50).decode()
    r = c.post(f"/api/equipements/{eq['id']}/fichiers", headers=h, json={"nom": "face.png", "type_mime": "image/png", "categorie": "photo", "contenu": png})
    assert r.status_code == 201 and "contenu" not in r.json()
    fid = r.json()["id"]
    assert c.post(f"/api/equipements/{eq['id']}/fichiers", headers=h, json={"nom": "faux.png", "type_mime": "image/png", "categorie": "photo",
                  "contenu": base64.b64encode(b"pas une image").decode()}).status_code == 400
    assert c.post(f"/api/equipements/{eq['id']}/fichiers", headers=h, json={"nom": "x.pdf", "type_mime": "application/pdf", "categorie": "photo", "contenu": png}).status_code == 400
    pdf = base64.b64encode(b"%PDF-1.4 test").decode()
    assert c.post(f"/api/equipements/{eq['id']}/fichiers", headers=h, json={"nom": "Notice é.pdf", "type_mime": "application/pdf", "categorie": "brochure", "contenu": pdf}).status_code == 201
    g = c.get(f"/api/fichiers/{fid}", headers=h)
    assert g.status_code == 200 and g.headers["content-type"] == "image/png" and g.content.startswith(b"\x89PNG") and g.headers["x-content-type-options"] == "nosniff"
    assert c.get(f"/api/fichiers/{fid}", headers=hb).status_code == 404                       # autre client : introuvable
    cat = c.get("/api/fichiers?categorie=photo", headers=h).json()
    assert [x["equipement_code"] for x in cat] == ["L19-E"]
    assert c.delete(f"/api/fichiers/{fid}", headers=hb).status_code == 404
    assert c.delete(f"/api/fichiers/{fid}", headers=h).status_code == 204


def test_referentiel_equipements(app_client, monde, monkeypatch):
    """Lot 20 : référentiel (suggestions pour tous, gestion et import openFDA pour le super-admin, enrichi par les fiches des clients)."""
    import routes.referentiel as ref
    c, root, h = app_client, monde["root"], entete(monde["Alpha"]["jeton"])
    s = c.get("/api/referentiel/suggestions?type=fabricant&q=dr%C3%A4g", headers=h).json()          # insensible aux accents et aux majuscules
    assert [x["nom"] for x in s] == ["Dräger"]
    assert any(x["nom"] == "Autoclave" for x in c.get("/api/referentiel/suggestions?type=categorie&domaine=medical&q=auto", headers=h).json())
    assert c.get("/api/referentiel", headers=h).status_code == 403                                   # gestion : super-admin seulement
    assert c.post("/api/referentiel", headers=h, json={"type": "fabricant", "domaine": "froid", "nom": "X"}).status_code == 403
    # Un équipement créé par un client enrichit le référentiel (fabricant, catégorie, modèle) sans doublon
    c.post("/api/equipements", headers=h, json={"code": "REF-1", "nom": "Pompe", "domaine": "industrie", "fabricant": "Pompes Sahel", "modele": "PS-9", "categorie": "Pompe doseuse"})
    c.post("/api/equipements", headers=h, json={"code": "REF-2", "nom": "Pompe 2", "domaine": "industrie", "fabricant": "pompes sahel", "modele": "PS-9", "categorie": "Pompe doseuse"})
    mod = c.get("/api/referentiel/suggestions?type=modele&fabricant=Pompes%20Sahel", headers=h).json()
    assert mod == [{"nom": "PS-9", "fabricant": "Pompes Sahel", "categorie": "Pompe doseuse", "domaine": "industrie"}]
    # Gestion par le super-administrateur : ajout, doublon refusé, modification, désactivation (disparaît des suggestions), suppression
    r = c.post("/api/referentiel", headers=entete(root), json={"type": "fabricant", "domaine": "laboratoire", "nom": "Labo Afrique"})
    assert r.status_code == 201 and r.json()["source"] == "manuel"
    assert c.post("/api/referentiel", headers=entete(root), json={"type": "fabricant", "domaine": "laboratoire", "nom": "labo afrique"}).status_code == 409
    rid = r.json()["id"]
    assert c.patch(f"/api/referentiel/{rid}", headers=entete(root), json={"actif": False}).json()["actif"] is False
    assert c.get("/api/referentiel/suggestions?type=fabricant&q=labo%20afrique", headers=h).json() == []
    assert c.get("/api/referentiel/stats", headers=entete(root)).json()["par_source"]["base"] > 100
    assert c.delete(f"/api/referentiel/{rid}", headers=entete(root)).status_code == 204
    # Import openFDA : recherche (réseau simulé) puis sélection ; rien n'est enregistré avant l'import
    async def faux(q):
        return {"meta": {"results": {"total": 2}}, "results": [
            {"company_name": "Acme Steril", "version_or_model_number": "AS-200", "device_description": "Autoclave de table", "gmdn_terms": [{"name": "Bench-top steam sterilizer"}]},
            {"company_name": "Acme Steril", "version_or_model_number": "AS-200"}, {"company_name": "", "version_or_model_number": "X"}]}
    monkeypatch.setattr(ref, "interroger_openfda", faux)
    cand = c.post("/api/referentiel/openfda/chercher", headers=entete(root), json={"q": "autoclave"}).json()
    assert cand["total"] == 2 and len(cand["candidats"]) == 1 and cand["candidats"][0]["categorie"] == "Bench-top steam sterilizer"
    assert c.get("/api/referentiel/suggestions?type=modele&q=AS-200", headers=h).json() == []
    imp = c.post("/api/referentiel/openfda/importer", headers=entete(root), json={"elements": [cand["candidats"][0]]}).json()
    assert imp["crees"] == 3
    assert c.get("/api/referentiel/suggestions?type=modele&q=AS-200", headers=h).json()[0]["fabricant"] == "Acme Steril"
    assert c.post("/api/referentiel/openfda/importer", headers=entete(root), json={"elements": [cand["candidats"][0]]}).json()["crees"] == 0   # sans doublon
    async def panne(q):
        import httpx
        raise httpx.ConnectError("hors ligne")
    monkeypatch.setattr(ref, "interroger_openfda", panne)
    assert c.post("/api/referentiel/openfda/chercher", headers=entete(root), json={"q": "autoclave"}).status_code == 502
