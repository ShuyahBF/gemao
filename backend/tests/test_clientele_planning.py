"""Lot 21 : clientèle de l'entité (fiches, isolation, rattachement des équipements) et planning préventif (calendrier / Gantt)."""
from datetime import date, timedelta

import pytest
from conftest import connecter, entete


@pytest.fixture()
def duo(app_client, monde):
    """Deux entités NEUVES propres à ce fichier (le monde de la session est partagé : on n'y écrit pas pour ne pas fausser les autres tests)."""
    root, sortie = monde["root"], {}
    for nom in ("Zeta", "Eta"):
        r = app_client.post("/api/clients", headers=entete(root), json={"nom": f"{nom} {id(app_client)}{date.today().toordinal()}{nom}", "admin_nom": f"Admin {nom}",
                            "admin_email": f"admin@{nom.lower()}-planning.bf", "admin_mot_de_passe": "motdepasse-ok", "admin_telephone": "70000011"})
        assert r.status_code in (201, 409), r.text
        sortie[nom] = entete(connecter(app_client, f"admin@{nom.lower()}-planning.bf", "motdepasse-ok"))
    return sortie


def _fiche(c, H, nom="Clinique Wend Panga", **plus):
    r = c.post("/api/clientele", headers=H, json={"nom": nom, "type": "sante", "adresse": "Rue 12.34, Ouagadougou", "latitude": 12.37, "longitude": -1.52,
                                                  "contact_nom": "BADINI Awa", "telephone": "70 11 22 33", "whatsapp": "70 11 22 33", **plus})
    assert r.status_code == 201, r.text
    return r.json()


def test_clientele_creation_isolation_et_suppression(app_client, duo):
    a, b = duo["Zeta"], duo["Eta"]
    f = _fiche(app_client, a)
    assert f["telephone"].startswith("226") and f["whatsapp"] == f["telephone"]           # numéro au format international
    assert app_client.post("/api/clientele", headers=a, json={"nom": "Clinique Wend Panga"}).status_code == 409   # nom unique par entité
    assert [x["nom"] for x in app_client.get("/api/clientele", headers=b).json()] == []     # Beta ne voit pas la clientèle d'Alpha
    assert app_client.patch(f"/api/clientele/{f['id']}", headers=b, json={"ville": "X"}).status_code == 404
    m = app_client.patch(f"/api/clientele/{f['id']}", headers=a, json={"ville": "Ouagadougou", "actif": False})
    assert m.status_code == 200 and m.json()["ville"] == "Ouagadougou" and m.json()["actif"] is False
    assert app_client.delete(f"/api/clientele/{f['id']}", headers=a).status_code == 403      # suppression : super-administrateur seulement


def test_equipement_rattache_a_un_client(app_client, duo):
    a, b = duo["Zeta"], duo["Eta"]
    f = _fiche(app_client, a, "Laboratoire Central")
    e = app_client.post("/api/equipements", headers=a, json={"code": "CL-1", "nom": "Centrifugeuse", "clientele_id": f["id"]})
    assert e.status_code == 201 and e.json()["clientele_id"] == f["id"]
    assert [x["code"] for x in app_client.get(f"/api/equipements?clientele_id={f['id']}", headers=a).json()] == ["CL-1"]
    assert next(c for c in app_client.get("/api/clientele", headers=a).json() if c["id"] == f["id"])["nb_equipements"] == 1
    # Un client d'une AUTRE entité est refusé
    assert app_client.post("/api/equipements", headers=b, json={"code": "CL-9", "nom": "X", "clientele_id": f["id"]}).status_code == 404
    # Détacher : chaîne vide
    assert app_client.patch(f"/api/equipements/{e.json()['id']}", headers=a, json={"clientele_id": ""}).json()["clientele_id"] is None


def test_planning_calendrier_et_gantt(app_client, duo):
    a = duo["Zeta"]
    f1, f2 = _fiche(app_client, a, "Hôpital Nord"), _fiche(app_client, a, "Hôpital Sud")
    e1 = app_client.post("/api/equipements", headers=a, json={"code": "PL-1", "nom": "Groupe électrogène", "clientele_id": f1["id"]}).json()
    e2 = app_client.post("/api/equipements", headers=a, json={"code": "PL-2", "nom": "Autoclave", "clientele_id": f2["id"]}).json()
    j = date.today()
    app_client.post("/api/preventif", headers=a, json={"equipement_id": e1["id"], "titre": "Vidange", "periodicite_jours": 10, "prochaine_date": j.isoformat(), "duree_jours": 2})
    app_client.post("/api/preventif", headers=a, json={"equipement_id": e2["id"], "titre": "Contrôle", "periodicite_jours": 15, "prochaine_date": (j + timedelta(days=3)).isoformat()})
    du, au = j.isoformat(), (j + timedelta(days=30)).isoformat()
    r = app_client.get(f"/api/preventif/planning?du={du}&au={au}", headers=a).json()
    plans = [x for x in r["evenements"] if x["type"] == "plan"]
    assert len([x for x in plans if x["titre"] == "Vidange"]) == 4 and len([x for x in plans if x["titre"] == "Contrôle"]) == 2
    v = next(x for x in plans if x["titre"] == "Vidange")
    assert v["duree_jours"] == 2 and v["fin"] == (j + timedelta(days=1)).isoformat() and v["clientele_nom"] == "Hôpital Nord"
    # Filtre par client final
    r2 = app_client.get(f"/api/preventif/planning?du={du}&au={au}&clientele_id={f2['id']}", headers=a).json()
    assert {x["titre"] for x in r2["evenements"]} == {"Contrôle"}
    # Période invalide ou trop longue
    assert app_client.get("/api/preventif/planning?du=2026-01-01&au=2028-01-01", headers=a).status_code == 400
    assert app_client.get("/api/preventif/planning?du=bonjour&au=2026-01-01", headers=a).status_code == 400


def test_import_en_lot(app_client, duo):
    a = duo["Zeta"]
    lignes = [{"nom": "Import Un", "type": "sante", "telephone": "70 00 00 01", "ville": "Bobo"},
              {"nom": "Import Deux", "latitude": 12.3, "longitude": -1.5},
              {"nom": "I", "type": "sante"},                                # nom trop court : refusée
              {"nom": "Import Trois", "type": "inconnu"},                  # type hors liste : refusée
              {"nom": "import un"}]                                         # doublon du fichier (casse ignorée)
    r = app_client.post("/api/clientele/import", headers=a, json={"lignes": lignes}).json()
    assert (r["crees"], r["mis_a_jour"], r["rejetes"]) == (2, 0, 3)
    assert {d["ligne"] for d in r["details"]} == {3, 4, 5}
    # Second passage avec mise à jour : une cellule vide n'efface rien
    r2 = app_client.post("/api/clientele/import", headers=a, json={"lignes": [{"nom": "Import Un", "ville": "", "adresse": "Rue 5"}], "mettre_a_jour": True}).json()
    assert r2["mis_a_jour"] == 1
    fiche = next(c for c in app_client.get("/api/clientele", headers=a).json() if c["nom"] == "Import Un")
    assert fiche["ville"] == "Bobo" and fiche["adresse"] == "Rue 5"
    assert app_client.post("/api/clientele/import", headers=a, json={"lignes": [{"nom": f"C{n}"} for n in range(501)]}).status_code == 422


def test_import_equipements_en_lot(app_client, duo):
    a = duo["Zeta"]
    _fiche(app_client, a, "Clinique Import")
    lignes = [{"code": "IMP-1", "nom": "Autoclave", "client": "clinique import", "domaine": "medical", "fabricant": "Tuttnauer"},
              {"code": "IMP-2", "nom": "Compresseur"},
              {"code": "IMP-3", "nom": "Sans client valable", "client": "Inconnu SA"},      # client introuvable : refusée
              {"code": "IMP-4", "nom": "X", "criticite": "extreme"},                       # criticité hors liste : refusée
              {"code": "imp-1", "nom": "Doublon"}]                                          # même code (casse ignorée) : ignorée
    r = app_client.post("/api/equipements/import", headers=a, json={"lignes": lignes}).json()
    assert (r["crees"], r["rejetes"]) == (2, 3) and {d["ligne"] for d in r["details"]} == {3, 4, 5}
    liste = {e["code"]: e for e in app_client.get("/api/equipements", headers=a).json()}
    assert liste["IMP-1"]["clientele_id"] and liste["IMP-2"]["clientele_id"] is None
    r2 = app_client.post("/api/equipements/import", headers=a, json={"lignes": [{"code": "IMP-1", "nom": "Autoclave", "modele": "3870", "fabricant": ""}], "mettre_a_jour": True}).json()
    assert r2["mis_a_jour"] == 1
    e1 = {e["code"]: e for e in app_client.get("/api/equipements", headers=a).json()}["IMP-1"]
    assert e1["modele"] == "3870" and e1["fabricant"] == "Tuttnauer" and e1["clientele_id"]      # cellule vide : rien d'effacé


def test_import_pieces_en_lot(app_client, duo):
    a = duo["Zeta"]
    r = app_client.post("/api/pieces/import", headers=a, json={"lignes": [
        {"code": "P-1", "nom": "Filtre", "stock": 10, "seuil": 3, "prix_unitaire": 8500}, {"code": "P-2", "nom": "Joint"},
        {"code": "P-3", "nom": "Négatif", "stock": -1}, {"code": "p-1", "nom": "Doublon"}]}).json()
    assert (r["crees"], r["rejetes"]) == (2, 2) and {d["ligne"] for d in r["details"]} == {3, 4}
    r2 = app_client.post("/api/pieces/import", headers=a, json={"lignes": [{"code": "P-1", "nom": "Filtre", "stock": 4}], "mettre_a_jour": True}).json()
    assert r2["mis_a_jour"] == 1
    p1 = next(p for p in app_client.get("/api/pieces", headers=a).json() if p["code"] == "P-1")
    assert p1["stock"] == 4 and p1["prix_unitaire"] == 8500 and p1["seuil"] == 3       # seul le stock du fichier a changé


def test_whatsapp_au_client_a_l_echeance_preventive(app_client, duo, faux_sawali):
    from conftest import attendre
    import json as _json
    a = duo["Zeta"]
    f = _fiche(app_client, a, "Clinique Rappel", whatsapp="70 55 55 55")
    e = app_client.post("/api/equipements", headers=a, json={"code": "RAP-1", "nom": "Autoclave", "clientele_id": f["id"]}).json()
    e2 = app_client.post("/api/equipements", headers=a, json={"code": "RAP-2", "nom": "Sans client"}).json()
    for eq, prevenir in ((e, True), (e2, True)):
        app_client.post("/api/preventif", headers=a, json={"equipement_id": eq["id"], "titre": "Contrôle annuel", "periodicite_jours": 30, "prochaine_date": "2020-01-01", "prevenir_client": prevenir})
    faux_sawali.clear()
    assert app_client.post("/api/preventif/generer", headers=a).json()["nombre"] >= 2     # (les plans des autres tests de l'entité sont échus aussi)
    import time; attendre(faux_sawali, 1); time.sleep(0.4)
    messages = [_json.loads(x["corps"]) for x in faux_sawali]
    rappels = [m for m in messages if "Contrôle annuel" in m["message"]]
    assert len(rappels) == 1 and "RAP-1" in rappels[0]["message"]      # seul l'équipement rattaché à un client déclenche un message
    assert rappels[0]["to"].endswith("70555555")
    # Plan réglé sur « ne pas prévenir » : aucun message
    e3 = app_client.post("/api/equipements", headers=a, json={"code": "RAP-3", "nom": "Four", "clientele_id": f["id"]}).json()
    app_client.post("/api/preventif", headers=a, json={"equipement_id": e3["id"], "titre": "Silence", "periodicite_jours": 30, "prochaine_date": "2020-01-01", "prevenir_client": False})
    faux_sawali.clear()
    assert app_client.post("/api/preventif/generer", headers=a).json()["nombre"] >= 1
    time.sleep(0.4)
    assert not [x for x in faux_sawali if "Silence" in _json.loads(x["corps"])["message"]]
