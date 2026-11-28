"""Cartes « Nouveautés » de la page Paramètres (règle 5 : une entrée par lot déployé, MÊME numéro que lot.py).
`rubrique` = titre EXACT d'une rubrique de la page Paramètres (RUBRIQUES) : la carte ouvre le réglage, jamais l'écran d'usage."""
RUBRIQUES = ("Version Et Nouveautés", "WhatsApp Et Clés HMAC", "Pays Et Devises", "Performances")

NOUVEAUTES = [
    {"lot": "10", "titre": "Envoyer un message WhatsApp",
     "description": "Menu WhatsApp pour l'administrateur : choix du destinataire dans la liste des utilisateurs (ou autre numéro) et message libre.",
     "date": "2026-11-28", "rubrique": "WhatsApp Et Clés HMAC"},
    {"lot": "9", "titre": "Mot de passe perdu",
     "description": "Le super-administrateur ou l'administrateur du client réinitialise le mot de passe d'un utilisateur (mot de passe temporaire à copier, changement obligatoire, anciennes sessions fermées).",
     "date": "2026-11-28", "rubrique": "Version Et Nouveautés"},
    {"lot": "8", "titre": "Ouvrir un client",
     "description": "Le super-administrateur choisit un client dans le menu : il accède à son tableau de bord, ses interventions, son stock et son WhatsApp.",
     "date": "2026-11-28", "rubrique": "Version Et Nouveautés"},
    {"lot": "7", "titre": "Raccordement SAWALI",
     "description": "La clé HMAC générée par SAWALI se colle dans GeMAO ; URL de retour propre à chaque client ; statuts remis / lu des messages suivis.",
     "date": "2026-11-28", "rubrique": "WhatsApp Et Clés HMAC"},
    {"lot": "6", "titre": "Menu des clients à jour",
     "description": "Après création, changement de clé ou suspension d'un client, le tableau et le menu déroulant des clients se mettent à jour tout de suite.",
     "date": "2026-11-28", "rubrique": "Version Et Nouveautés"},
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
