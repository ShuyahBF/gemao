"""RÉFÉRENTIEL DE DÉPART des équipements : domaines, fabricants et catégories usuels.

Ce n'est PAS une liste exhaustive : elle donne de bonnes suggestions dès le premier jour. Elle s'enrichit ensuite de trois façons
(voir routes/referentiel.py) : saisie manuelle par le super-administrateur, import openFDA (dispositifs médicaux) et valeurs saisies
par les clients dans leurs fiches équipement. Chaque ligne est chargée une seule fois (idempotent)."""

# code -> libellé (liste finie : règle 10, affichée en liste déroulante)
DOMAINES = {
    "medical": "Médical (cliniques, hôpitaux)", "laboratoire": "Laboratoire", "energie": "Énergie et électricité",
    "froid": "Froid et climatisation", "industrie": "Industrie et production", "batiment": "Bâtiment et ascenseurs",
    "informatique": "Informatique et réseaux", "autre": "Autre domaine",
}

FABRICANTS = {
    "medical": ["Philips", "GE HealthCare", "Siemens Healthineers", "Mindray", "Dräger", "Medtronic", "Fresenius Medical Care", "Baxter",
                "Olympus", "Canon Medical", "Hologic", "Getinge", "STERIS", "Belimed", "Tuttnauer", "Welch Allyn", "Masimo",
                "Nihon Kohden", "Stryker", "Hillrom", "Mortara", "Zoll", "Fujifilm", "Carestream", "Linet", "Hamilton Medical"],
    "laboratoire": ["Sysmex", "Roche Diagnostics", "Abbott", "Beckman Coulter", "Bio-Rad", "Thermo Fisher Scientific", "Eppendorf",
                    "Agilent", "Horiba", "bioMérieux", "Hettich", "Memmert", "Binder", "Mindray", "Siemens Healthineers", "Sartorius",
                    "Mettler Toledo", "Olympus", "Zeiss", "Labnet"],
    "energie": ["Cummins", "Caterpillar", "Perkins", "Kohler", "Volvo Penta", "Mitsubishi Heavy Industries", "Schneider Electric", "ABB",
                "Legrand", "Eaton", "APC", "Socomec", "Deye", "Victron Energy", "Huawei", "SMA", "Hitachi Energy", "Siemens", "Himoinsa", "FG Wilson"],
    "froid": ["Carrier", "Daikin", "Trane", "LG", "Samsung", "Midea", "Mitsubishi Electric", "Danfoss", "Bitzer", "Copeland",
              "Haier", "Liebherr", "Gree", "Toshiba", "Hisense", "Panasonic", "Frigoscandia", "Embraco"],
    "industrie": ["Atlas Copco", "Ingersoll Rand", "Kaeser", "Siemens", "Grundfos", "KSB", "Schneider Electric", "Rockwell Automation",
                  "SKF", "Festo", "Sulzer", "Wilo", "Lincoln Electric", "Bosch Rexroth", "Parker", "Gardner Denver", "Fluke", "Yaskawa"],
    "batiment": ["Otis", "Schindler", "KONE", "TK Elevator", "Fermator", "Hörmann", "Chubb", "Siemens", "Honeywell", "Grundfos", "Pentair"],
    "informatique": ["HP", "Dell", "Lenovo", "Cisco", "Ubiquiti", "MikroTik", "Epson", "Canon", "Huawei", "TP-Link", "Brother", "Apple"],
    "autre": [],
}

CATEGORIES = {
    "medical": ["Autoclave", "Stérilisateur", "Moniteur multiparamétrique", "Respirateur", "Concentrateur d'oxygène", "Table d'opération",
                "Scialytique", "Électrocardiographe", "Défibrillateur", "Échographe", "Appareil de radiographie", "Générateur de rayons X",
                "Pousse-seringue", "Pompe à perfusion", "Aspirateur chirurgical", "Incubateur néonatal", "Lit médicalisé", "Oxymètre de pouls",
                "Générateur de dialyse", "Bistouri électrique", "Fauteuil dentaire", "Laveur désinfecteur"],
    "laboratoire": ["Analyseur d'hématologie", "Analyseur de biochimie", "Analyseur d'immunologie", "Microscope", "Centrifugeuse", "Étuve",
                    "Incubateur", "Réfrigérateur de laboratoire", "Congélateur de laboratoire", "Hotte à flux laminaire", "Spectrophotomètre",
                    "Pipette automatique", "Balance de précision", "Autoclave de laboratoire", "Bain-marie", "Agitateur"],
    "energie": ["Groupe électrogène", "Onduleur", "Armoire électrique", "Transformateur", "Panneau solaire", "Batterie", "Régulateur solaire",
                "Disjoncteur", "Tableau de distribution", "Redresseur", "Compensation d'énergie réactive"],
    "froid": ["Climatiseur split", "Groupe froid", "Chambre froide", "Réfrigérateur", "Congélateur", "Centrale de traitement d'air",
              "Groupe de production d'eau glacée", "Armoire à vaccins", "Ventilo-convecteur", "Compresseur frigorifique"],
    "industrie": ["Compresseur d'air", "Pompe", "Moteur électrique", "Convoyeur", "Chaudière", "Presse", "Tour", "Poste de soudure",
                  "Variateur de vitesse", "Réducteur", "Générateur de vapeur", "Pont roulant"],
    "batiment": ["Ascenseur", "Monte-charge", "Porte automatique", "Extincteur", "Détection incendie", "Surpresseur", "Portail motorisé", "Interphone"],
    "informatique": ["Serveur", "Imprimante", "Routeur", "Commutateur réseau", "Poste de travail", "Borne Wi-Fi", "Onduleur informatique", "Vidéosurveillance"],
    "autre": [],
}
