"""Cartes « Nouveautés » de la page Paramètres (règle 5 : une entrée par lot déployé, MÊME numéro que lot.py).
`rubrique` = titre EXACT d'une rubrique de la page Paramètres (RUBRIQUES) : la carte ouvre le réglage, jamais l'écran d'usage."""
RUBRIQUES = ("Version Et Nouveautés", "WhatsApp Et Clés HMAC", "Pays Et Devises", "Performances")

NOUVEAUTES = [
    {"lot": "5", "titre": "Démarrage plus clair",
     "description": "Si MONGO_URL n'est pas saisie, l'API le dit clairement au démarrage au lieu d'une erreur obscure.",
     "date": "2026-11-28", "rubrique": "Version Et Nouveautés"},
    {"lot": "4", "titre": "Deux services Render",
     "description": "L'API et le site sont de nouveau deux services séparés (offre Render Pro, services illimités).",
     "date": "2026-11-28", "rubrique": "Version Et Nouveautés"},
    {"lot": "2", "titre": "GeMAO multi-pays",
     "description": "Chaque client appartient à un pays : numéros WhatsApp au format international, devise et fuseau horaire du pays.",
     "date": "2026-11-28", "rubrique": "Pays Et Devises"},
    {"lot": "1", "titre": "Première version de GeMAO",
     "description": "GMAO multi-clients : équipements, interventions, stock, préventif, WhatsApp signé par une clé HMAC par client.",
     "date": "2026-11-28", "rubrique": "WhatsApp Et Clés HMAC"},
]
