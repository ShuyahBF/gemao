"""Lot 26 : données de démonstration (génération complète, cohérence, connexion, suppression totale)."""
from conftest import connecter, entete


def test_demo_generer_verifier_supprimer(app_client, monde):
    root = entete(monde["root"])
    avant = {c["code"] for c in app_client.get("/api/clients", headers=root).json()}
    assert app_client.get("/api/demo/etat", headers=root).json()["presentes"] is False
    r = app_client.post("/api/demo/generer", headers=root)
    assert r.status_code == 201, r.text
    entites = r.json()["entites"]
    assert [e["pays"] for e in entites] == ["BF", "CI"] and all(e["mot_de_passe"] for e in entites)
    assert app_client.post("/api/demo/generer", headers=root).status_code == 409                    # pas deux fois
    c = app_client.get("/api/demo/etat", headers=root).json()["comptes"]
    assert c["clientele"] == 10 and c["equipements"] == 16 and c["plans"] == 10 and c["interventions"] >= 24 and c["wa_messages"] >= 20
    # Connexion à une entité de démonstration, et cohérence des données
    e = entites[0]
    H = entete(connecter(app_client, e["admin"], e["mot_de_passe"]))
    ots = app_client.get("/api/interventions", headers=H).json()
    assert {o["statut"] for o in ots} == {"demande", "planifiee", "en_cours", "terminee", "annulee"}
    assert any("Diagnostic" in (o.get("rapport") or "") and o["cout_total"] > 0 for o in ots)       # diagnostics et résolutions
    msgs = app_client.get("/api/whatsapp/messages", headers=H).json()
    assert any(m["sens"] == "entrant" and m["connu"] is False for m in msgs)                       # un numéro inconnu à enregistrer comme client
    assert any(m["statut"] == "refuse_hors_clientele" for m in msgs)
    pl = app_client.get(f"/api/preventif/planning?du=2020-01-01&au=2020-12-31", headers=H)
    assert pl.status_code == 200
    # Le planning de la période courante contient des échéances
    from datetime import date, timedelta
    j = date.today()
    ev = app_client.get(f"/api/preventif/planning?du={(j - timedelta(days=15)).isoformat()}&au={(j + timedelta(days=60)).isoformat()}", headers=H).json()["evenements"]
    assert len(ev) >= 5
    # Seul le super-administrateur y accède
    assert app_client.get("/api/demo/etat", headers=H).status_code == 403
    # Suppression totale : plus rien, et les entités d'origine sont intactes
    s = app_client.delete("/api/demo", headers=root).json()
    assert s["supprimes"]["clients"] == 2 and s["total"] > 100
    assert app_client.get("/api/demo/etat", headers=root).json()["presentes"] is False
    assert {c["code"] for c in app_client.get("/api/clients", headers=root).json()} == avant
    assert app_client.post("/api/auth/connexion", json={"email": e["admin"], "mot_de_passe": e["mot_de_passe"]}).status_code == 401
