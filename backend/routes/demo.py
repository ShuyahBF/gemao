"""DONNÉES DE DÉMONSTRATION — réservé au super-administrateur (Paramètres → « Données De Démonstration »).

Génère deux entités fictives complètes (une au Burkina Faso, une en Côte d'Ivoire) avec leur clientèle, équipements, pièces, plans préventifs,
interventions à tous les statuts (diagnostics et résolutions dans les rapports), messages WhatsApp de déclaration de pannes, etc.
TOUT est marqué `demo: true` et SUPPRIMABLE en un clic. Rien n'est envoyé à l'extérieur : les entités de démonstration ont WhatsApp désactivé
et les données sont écrites directement en base (aucune notification, aucun appel à SAWALI)."""
import random
import secrets
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException

import hmac_sawali
import pays as catalogue_pays
from db import SANS_ID, db
from outils import exiger, maintenant, nouvel_id
from securite import hacher_mot_de_passe

router = APIRouter(prefix="/demo", tags=["demo"], dependencies=[Depends(exiger())])     # super-administrateur seul

# Collections qui portent client_id : supprimées pour chaque entité de démonstration
COLLECTIONS = ("users", "clientele", "equipements", "pieces", "plans", "interventions", "mouvements", "wa_messages", "wa_vus", "fichiers", "compteurs", "journal_securite")

# --- Description des deux entités de démonstration -----------------------------------------------------------------------------------
ENTITES = [
    {"nom": "Démo — Clinique Santé Plus", "code": "demo-sante-plus", "pays": "BF", "indicatif": "226", "domaine": "medical",
     "villes": [("Ouagadougou", 12.3714, -1.5197), ("Bobo-Dioulasso", 11.1771, -4.2979), ("Koudougou", 12.2526, -2.3627)],
     "clients": [("Centre Médical Wend Panga", "sante"), ("Laboratoire Biosanté", "laboratoire"), ("Clinique Les Cocotiers", "sante"),
                 ("Dispensaire de Tanghin", "sante"), ("Direction Régionale de la Santé", "administration")],
     "equipements": [("Autoclave 80 L", "Autoclave", "Tuttnauer", "3870EA", "haute"), ("Moniteur multiparamétrique", "Moniteur", "Mindray", "BeneVision N12", "haute"),
                     ("Échographe portable", "Imagerie", "GE HealthCare", "Vscan Air", "normale"), ("Respirateur de transport", "Respirateur", "Dräger", "Oxylog 3000", "haute"),
                     ("Centrifugeuse de paillasse", "Centrifugeuse", "Eppendorf", "5810 R", "normale"), ("Automate d'hématologie", "Analyseur", "Mindray", "BC-5000", "haute"),
                     ("Réfrigérateur à vaccins", "Froid médical", "Haier", "HBC-150", "haute"), ("Groupe électrogène 40 kVA", "Groupe électrogène", "Perkins", "1103A", "normale")],
     "pieces": [("JNT-AUT", "Joint de porte autoclave", 6, 3, 18500), ("CPT-SPO2", "Capteur SpO2 adulte", 4, 2, 42000), ("FIL-HEPA", "Filtre HEPA", 8, 4, 27500),
                ("BAT-12V", "Batterie 12 V 7 Ah", 10, 4, 15500), ("ROT-5810", "Rotor de centrifugeuse", 1, 1, 195000), ("FUS-T2A", "Fusible 2 A temporisé (boîte)", 20, 8, 3500)]},
    {"nom": "Démo — Frigo Énergie Services", "code": "demo-frigo-energie", "pays": "CI", "indicatif": "225", "domaine": "froid",
     "villes": [("Abidjan", 5.3600, -4.0083), ("Bouaké", 7.6906, -5.0300), ("Yamoussoukro", 6.8276, -5.2893)],
     "clients": [("Supermarché Palmier", "entreprise"), ("Boulangerie Le Fournil", "entreprise"), ("Hôtel Ivoire Palace", "entreprise"),
                 ("Mairie de Cocody", "administration"), ("Résidence Les Mimosas", "particulier")],
     "equipements": [("Chambre froide positive 20 m³", "Chambre froide", "Bitzer", "CS-20", "haute"), ("Groupe de climatisation 60 000 BTU", "Climatisation", "Daikin", "RZQ-71", "normale"),
                     ("Onduleur 20 kVA", "Onduleur", "Schneider Electric", "Galaxy 3500", "haute"), ("Groupe électrogène 100 kVA", "Groupe électrogène", "Cummins", "C100D5", "haute"),
                     ("Pompe de forage", "Pompe", "Grundfos", "SP 17-8", "normale"), ("Four de boulangerie", "Four", "Bongard", "Kompakt 4.68", "normale"),
                     ("Vitrine réfrigérée", "Froid commercial", "Carrier", "VR-250", "basse"), ("Serveur et baie réseau", "Informatique", "Dell", "PowerEdge R450", "haute")],
     "pieces": [("CMP-SCR", "Compresseur scroll 5 CV", 1, 1, 420000), ("CNT-40A", "Contacteur 40 A", 6, 3, 21500), ("FLT-HUI", "Filtre à huile groupe électrogène", 9, 4, 16500),
                ("SND-PT", "Sonde de température PT100", 12, 5, 9800), ("GAZ-R404", "Bouteille de fluide R404A (kg)", 18, 10, 14500), ("COU-B", "Courroie trapézoïdale B52", 7, 3, 8200)]},
]
# (titre, cause, résolution) : diagnostics réalistes pour les rapports des interventions terminées
DIAGNOSTICS = [
    ("Appareil qui ne démarre plus", "Alimentation : fusible d'entrée fondu après un pic de tension", "Fusible remplacé, tension d'entrée contrôlée, protection parafoudre recommandée"),
    ("Alarme de température haute", "Condenseur encrassé, échange thermique insuffisant", "Nettoyage complet du condenseur, vérification des ventilateurs, essai 2 h sous charge"),
    ("Bruit anormal et vibrations", "Roulement usé et courroie détendue", "Roulement et courroie remplacés, alignement refait, mesure de vibration conforme"),
    ("Résultats de mesure instables", "Capteur encrassé et dérive d'étalonnage", "Capteur nettoyé puis étalonné avec référence ; écart ramené sous la tolérance"),
    ("Fuite constatée au sol", "Joint d'étanchéité durci par vieillissement", "Joint remplacé, test d'étanchéité 30 min sans fuite"),
    ("Arrêt intempestif en charge", "Contacteur de puissance aux contacts brûlés", "Contacteur remplacé, serrage des bornes contrôlé, thermographie sans point chaud"),
]
PRENOMS = ["Awa", "Issa", "Salif", "Mariam", "Ousmane", "Fatim", "Adama", "Kader"]
NOMS = ["BADINI", "OUEDRAOGO", "KONE", "TRAORE", "SAWADOGO", "COULIBALY", "DIALLO", "KABORE"]


def _iso(jours: float, heure: int = 9) -> str:
    """Date-heure UTC d'il y a `jours` jours (négatif = dans le futur), à l'heure donnée."""
    d = datetime.now(timezone.utc).replace(hour=heure, minute=0, second=0, microsecond=0) - timedelta(days=jours)
    return d.isoformat()


def _jour(decalage: int) -> str:
    return (date.today() + timedelta(days=decalage)).isoformat()


async def _numero(cid: str, nom: str, prefixe: str) -> str:
    annee = datetime.now(timezone.utc).year
    r = await db.compteurs.find_one_and_update({"client_id": cid, "nom": f"{nom}-{annee}"}, {"$inc": {"n": 1}}, upsert=True, return_document=True)
    return f"{prefixe}-{annee}-{r['n']:04d}"


async def _creer_entite(e: dict, graine: int) -> dict:
    """Crée UNE entité de démonstration complète ; renvoie son résumé (avec le mot de passe, montré une seule fois)."""
    alea = random.Random(graine)
    flag = {"demo": True}
    cid = nouvel_id()
    mdp = secrets.token_urlsafe(9)
    cle = hmac_sawali.generer_cle()
    await db.clients.insert_one({"id": cid, "nom": e["nom"], "code": e["code"], "pays": e["pays"], "emetteur": f"gemao-{e['code']}", "actif": True,
                                 "wa_actif": False, "cree_le": maintenant(), **hmac_sawali.champs_cle(cle), **flag})     # WhatsApp coupé : aucun envoi
    # --- Équipe : 1 administrateur, 2 techniciens, 1 demandeur
    hache = hacher_mot_de_passe(mdp)
    equipe = {}
    for i, (role, nom) in enumerate((("admin", "Administrateur"), ("technicien", "Technicien 1"), ("technicien", "Technicien 2"), ("demandeur", "Demandeur"))):
        u = {"id": nouvel_id(), "client_id": cid, "nom": f"{NOMS[(graine + i) % 8]} {PRENOMS[(graine + i) % 8]} ({nom})",
             "email": f"{role}{i}@{e['code']}.gemao-demo.test", "telephone": f"{e['indicatif']}7000{graine}{i}0{i}", "role": role, "mdp": hache,
             "actif": True, "cree_le": _iso(90), **flag}
        await db.users.insert_one(dict(u)); equipe[i] = u
    admin, tech1, tech2, demandeur = equipe[0], equipe[1], equipe[2], equipe[3]
    # --- Clientèle (adresse, géolocalisation, contact, téléphone, WhatsApp) ; un client inactif
    clientele = []
    for i, (nom, type_) in enumerate(e["clients"]):
        ville, lat, lon = e["villes"][i % 3]
        tel = f"{e['indicatif']}7{graine}{i}1{i}2{i}3"
        f = {"id": nouvel_id(), "client_id": cid, "nom": nom, "type": type_, "adresse": f"Avenue {10 + i * 7}, secteur {i + 1}", "ville": ville,
             "latitude": round(lat + i * 0.004, 5), "longitude": round(lon - i * 0.003, 5), "contact_nom": f"{NOMS[(i + graine) % 8]} {PRENOMS[(i + 3) % 8]}",
             "contact_fonction": ("Responsable technique", "Directeur", "Gestionnaire", "Chef d'atelier", "Intendant")[i % 5], "telephone": tel, "whatsapp": tel,
             "email": f"contact{i}@{e['code']}.gemao-demo.test", "notes": "Client de démonstration.", "actif": i != 4 or e["pays"] == "CI", "cree_le": _iso(80 - i), **flag}
        await db.clientele.insert_one(dict(f)); clientele.append(f)
    # --- Pièces
    pieces = []
    for code, nom, stock, seuil, prix in e["pieces"]:
        p = {"id": nouvel_id(), "client_id": cid, "code": code, "nom": nom, "unite": "pièce", "stock": float(stock + 5), "seuil": float(seuil),
             "prix_unitaire": float(prix), "actif": True, "cree_le": _iso(85), **flag}
        await db.pieces.insert_one(dict(p)); pieces.append(p)
    # --- Équipements (rattachés aux clients, avec pièces liées et cycle de vie)
    equipements = []
    for i, (nom, cat, fab, modele, crit) in enumerate(e["equipements"]):
        eq = {"id": nouvel_id(), "client_id": cid, "code": f"DEM-{i + 1:03d}", "nom": nom, "localisation": f"Bâtiment {'AB'[i % 2]}, local {i + 1}", "categorie": cat,
              "criticite": crit, "etat": "en_service", "actif": True, "domaine": e["domaine"] if i < 6 else "energie", "numero_serie": f"SN-{graine}{i}{alea.randint(1000, 9999)}",
              "modele": modele, "fabricant": fab, "date_mise_en_service": _jour(-365 * (1 + i % 4)), "duree_vie_ans": 8 + i % 5, "garantie_fin": _jour(-365 * (1 + i % 4) + 730 + i * 20),
              "notes": "Équipement de démonstration.", "pieces_liees": [{"piece_id": pieces[i % 6]["id"], "quantite": 1.0, "cycle_mois": 12 + 6 * (i % 3), "note": "Remplacement préventif"}],
              "clientele_id": clientele[i % 5]["id"], "cree_le": _iso(75 - i), **flag}
        await db.equipements.insert_one(dict(eq)); equipements.append(eq)
    # --- Plans préventifs : en retard, du jour, à venir (alimentent le calendrier et le Gantt)
    for i, (decalage, periode, duree) in enumerate(((-10, 90, 1), (0, 30, 2), (3, 180, 1), (12, 90, 3), (25, 30, 1))):
        eq = equipements[i]
        await db.plans.insert_one({"id": nouvel_id(), "client_id": cid, "equipement_id": eq["id"], "equipement_nom": eq["nom"],
                                   "titre": ("Contrôle de sécurité", "Nettoyage et étalonnage", "Vidange et filtres", "Maintenance complète annuelle", "Inspection visuelle")[i],
                                   "periodicite_jours": periode, "prochaine_date": _jour(decalage), "duree_jours": duree, "prevenir_client": True, "actif": True,
                                   "cree_le": _iso(70), **flag})
    # --- Interventions : tous les statuts, sources écran / WhatsApp / préventif, diagnostics et résolutions dans les rapports
    messages = []

    async def ot(i, statut, type_, priorite, source, age, **plus):
        eq = equipements[i % 8]
        dem = plus.pop("demandeur", demandeur["id"])
        o = {"id": nouvel_id(), "client_id": cid, "numero": await _numero(cid, "ot", "OT"), "equipement_id": eq["id"], "titre": plus.pop("titre"),
             "description": plus.pop("description", None), "type": type_, "priorite": priorite, "arret_production": plus.pop("arret", False),
             "equipement_code": eq["code"], "equipement_nom": eq["nom"], "statut": statut, "technicien_id": None, "demandeur_id": dem,
             "source": source, "cree_le": _iso(age), **flag, **plus}
        await db.interventions.insert_one(dict(o))
        return o

    # Terminées (diagnostic, cause, résolution, pièces, coûts) : on sort réellement le stock, avec mouvements
    for k in range(4):
        titre, cause, resol = DIAGNOSTICS[(graine + k) % 6]
        piece = pieces[(k + 1) % 6]
        qte = 1.0
        coût_p = piece["prix_unitaire"] * qte
        main = float(15000 + 5000 * k)
        o = await ot(k, "terminee", "corrective", ("haute", "normale", "urgente", "normale")[k], ("whatsapp", "web", "whatsapp", "web")[k], 40 - k * 8, titre=titre,
                     arret=(k % 2 == 0), technicien_id=(tech1, tech2)[k % 2]["id"], date_prevue=_jour(-(35 - k * 8)),
                     debut=_iso(39 - k * 8, 8), fin=_iso(39 - k * 8, 12), duree_heures=4.0,
                     rapport=f"Diagnostic : {titre.lower()}. Cause identifiée : {cause}. Résolution : {resol}. Essai de fonctionnement concluant.",
                     pieces=[{"piece_id": piece["id"], "code": piece["code"], "nom": piece["nom"], "quantite": qte, "cout": coût_p}],
                     cout_pieces=coût_p, cout_main_oeuvre=main, cout_total=coût_p + main)
        piece["stock"] -= qte
        await db.pieces.update_one({"id": piece["id"]}, {"$inc": {"stock": -qte}})
        await db.mouvements.insert_one({"id": nouvel_id(), "client_id": cid, "piece_id": piece["id"], "sens": "sortie", "quantite": qte, "motif": f"Intervention {o['numero']}",
                                        "le": _iso(39 - k * 8, 12), **flag})
        if o["source"] == "whatsapp":
            messages.append((o, "dem_terminee"))
    # Préventive terminée (issue d'un plan)
    await ot(5, "terminee", "preventive", "normale", "preventif", 20, titre="Contrôle de sécurité", technicien_id=tech1["id"], debut=_iso(19, 8), fin=_iso(19, 10),
             duree_heures=2.0, rapport="Contrôle périodique réalisé : tous les points conformes, aucune anomalie. Prochain passage selon le plan.", pieces=[], cout_pieces=0.0,
             cout_main_oeuvre=12000.0, cout_total=12000.0)
    # En cours (2), planifiées (2, avec date prévue), demandes (2, dont une par WhatsApp d'un client), annulée (1)
    await ot(1, "en_cours", "corrective", "urgente", "whatsapp", 2, titre="Arrêt complet en pleine activité", arret=True, technicien_id=tech1["id"], debut=_iso(1, 8), date_prevue=_jour(0))
    await ot(6, "en_cours", "amelioration", "basse", "web", 5, titre="Pose d'une protection contre les surtensions", technicien_id=tech2["id"], debut=_iso(3, 9))
    await ot(2, "planifiee", "preventive", "normale", "preventif", 4, titre="Maintenance complète annuelle", technicien_id=tech2["id"], date_prevue=_jour(4))
    await ot(7, "planifiee", "corrective", "haute", "web", 3, titre="Démarrage laborieux le matin", technicien_id=tech1["id"], date_prevue=_jour(2))
    d1 = await ot(3, "demande", "corrective", "haute", "whatsapp", 1, titre="Température affichée incohérente", description="Signalé par WhatsApp par le client.", demandeur=f"clientele:{clientele[3]['id']}")
    await ot(4, "demande", "corrective", "normale", "web", 0, titre="Porte qui ferme mal")
    await ot(0, "annulee", "corrective", "basse", "web", 12, titre="Signalement en double", fin=_iso(11))
    for eq_i in (1, 3):
        await db.equipements.update_one({"id": equipements[eq_i]["id"]}, {"$set": {"etat": "en_panne"}})     # équipements en panne (arrêt de production ouvert)
    # --- Messages WhatsApp : déclarations de pannes, réponses, rappels, numéro inconnu, refus hors clientèle
    def msg(sens, tel, texte, ref, statut, age, **plus):
        return {"id": nouvel_id(), "client_id": cid, "sens": sens, "telephone": tel, "texte": texte, "reference": ref, "statut": statut, "le": _iso(age, 14), **flag, **plus}
    c0, c3 = clientele[0], clientele[3]
    lignes = [
        msg("entrant", c3["whatsapp"], "PANNE DEM-004 Température affichée incohérente", "dem-1", "recu", 1),
        msg("sortant", c3["whatsapp"], f"GeMAO : demande {d1['numero']} enregistrée pour {d1['equipement_nom']}. Un technicien va être affecté.", d1["numero"], "lu", 1, id_externe=nouvel_id()),
        msg("entrant", c0["whatsapp"], "PANNE DEM-002 Arrêt complet en pleine activité", "dem-2", "recu", 2),
        msg("sortant", c0["whatsapp"], "GeMAO : demande enregistrée pour " + equipements[1]["nom"] + ". Un technicien va être affecté.", "dem-2", "remis", 2, id_externe=nouvel_id()),
        msg("sortant", tech1["telephone"], "GeMAO — une intervention urgente vous est affectée : " + equipements[1]["nom"] + ".", "aff-1", "envoye", 2, id_externe=nouvel_id()),
        msg("entrant", e["indicatif"] + "70999999", "Bonjour, j'ai un équipement en panne, pouvez-vous passer ?", "dem-inconnu", "recu", 0),   # numéro inconnu : à enregistrer comme client
        msg("entrant", c0["whatsapp"], "bonjour", "dem-3", "recu", 6),
        msg("sortant", c0["whatsapp"], "GeMAO : pour signaler une panne, envoyez « PANNE <code équipement> <description> ».", "dem-3", "lu", 6, id_externe=nouvel_id()),
        msg("sortant", clientele[1]["whatsapp"], f"GeMAO — {e['nom']} : maintenance préventive « Nettoyage et étalonnage » sur {equipements[1]['nom']} (DEM-002) à effectuer le {_jour(0)[8:10]}/{_jour(0)[5:7]}.", "prev-1", "envoye", 0, id_externe=nouvel_id()),
        msg("sortant", e["indicatif"] + "70123456", "Message d'essai", "essai", "refuse_hors_clientele", 4),
    ]
    for m in lignes:
        await db.wa_messages.insert_one(dict(m))
    return {"nom": e["nom"], "code": e["code"], "pays": e["pays"], "id": cid, "mot_de_passe": mdp,
            "comptes": [u["email"] for u in equipe.values()], "admin": admin["email"]}


async def _ids_demo() -> list:
    return [c["id"] async for c in db.clients.find({"demo": True}, {"id": 1})]


@router.get("/etat")
async def etat():
    """Ce qui existe en données de démonstration (comptage par type)."""
    ids = await _ids_demo()
    comptes = {}
    for nom in ("clientele", "equipements", "pieces", "plans", "interventions", "wa_messages"):
        comptes[nom] = await db[nom].count_documents({"client_id": {"$in": ids}}) if ids else 0
    entites = [{"nom": c["nom"], "code": c["code"], "pays": c["pays"]} async for c in db.clients.find({"demo": True}, SANS_ID)]
    return {"presentes": bool(ids), "entites": entites, "comptes": comptes}


@router.post("/generer", status_code=201)
async def generer():
    """Crée les deux entités de démonstration. Les mots de passe (communs aux comptes d'une entité) ne sont montrés QU'ICI, une seule fois."""
    if await _ids_demo():
        raise HTTPException(409, "Des données de démonstration existent déjà : supprimez-les d'abord.")
    for e in ENTITES:
        if await db.users.find_one({"email": {"$regex": f"@{e['code']}.gemao-demo.test$"}}) or await db.clients.find_one({"code": e["code"]}):
            raise HTTPException(409, f"Le code « {e['code']} » est déjà utilisé.")
    resume = [await _creer_entite(e, graine) for graine, e in enumerate(ENTITES, start=1)]
    return {"entites": resume, "avertissement": "Notez ces mots de passe maintenant : ils ne seront plus affichés."}


@router.delete("")
async def supprimer():
    """Supprime TOUTES les données de démonstration : les entités marquées « demo » et chacune de leurs données, rien d'autre."""
    ids = await _ids_demo()
    supprimes = {}
    if ids:
        for nom in COLLECTIONS:
            supprimes[nom] = (await db[nom].delete_many({"client_id": {"$in": ids}})).deleted_count
        supprimes["clients"] = (await db.clients.delete_many({"id": {"$in": ids}, "demo": True})).deleted_count
    return {"supprimes": supprimes, "total": sum(supprimes.values())}
