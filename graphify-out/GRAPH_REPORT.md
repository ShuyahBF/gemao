# Graph Report - gemao  (2026-11-28)

## Corpus Check
- Corpus is ~30,517 words - fits in a single context window. You may not need a graph.

## Summary
- 675 nodes · 1809 edges · 40 communities (31 shown, 9 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 20 edges (avg confidence: 0.84)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Interface React
- WhatsApp Et Présence SAWALI
- Clés D'Accès WebAuthn
- Dépendances Frontend
- Tests De La Plateforme
- Serveur FastAPI Et Base
- Documentation Et Dépendances Backend
- Déploiement Render
- Maintenance Préventive
- Interventions Et Stock
- Gestion Des Clients
- Connexion Google
- Webhook WhatsApp
- Session Et Jeton Google
- Pays Et Numéros
- Connexion Par Code
- Tests Clés D'Accès
- Identité Google
- Signature HMAC
- Tests Google
- Codes De Connexion
- Mesure Des Performances
- Utilisateurs
- Tests Code WhatsApp
- Sécurité Mots De Passe
- Équipements
- Fixtures De Test
- Clés Client HMAC
- Droits Et Numérotation
- Pièces Détachées
- Tri Des Tableaux
- Base Préfixée Mongo
- Test Envoi Non Bloquant
- Règles De Livraison
- Règles Du Propriétaire
- Page D'Entrée
- Routes Google
- Réinitialisation Mot De Passe

## God Nodes (most connected - your core abstractions)
1. `entete()` - 36 edges
2. `api()` - 33 edges
3. `BoutonIcone()` - 32 edges
4. `maintenant()` - 29 edges
5. `useToast()` - 29 edges
6. `nouvel_id()` - 28 edges
7. `Pico()` - 24 edges
8. `Bouton()` - 24 edges
9. `get_settings()` - 23 edges
10. `Entete()` - 23 edges

## Surprising Connections (you probably didn't know these)
- `webauthn 2.5.2` --implements--> `Clés d'accès / biométrie (WebAuthn)`  [INFERRED]
  backend/requirements.txt → README.md
- `tzdata 2024.1` --shares_data_with--> `Multi-pays (pays.py)`  [INFERRED]
  backend/requirements.txt → README.md
- `cryptography 44.0.2 (Fernet)` --shares_data_with--> `Clés HMAC SAWALI (Transmission WA Universelle)`  [INFERRED]
  backend/requirements.txt → README.md
- `mongomock-motor` --conceptually_related_to--> `Lancement local et tests`  [INFERRED]
  backend/requirements-dev.txt → README.md
- `test_delier_demande_le_mot_de_passe()` --calls--> `entete()`  [EXTRACTED]
  backend/tests/test_google.py → backend/tests/conftest.py

## Import Cycles
- 2-file cycle: `frontend/src/App.jsx -> frontend/src/pages/Clients.jsx -> frontend/src/App.jsx`
- 2-file cycle: `frontend/src/App.jsx -> frontend/src/pages/Equipements.jsx -> frontend/src/App.jsx`
- 2-file cycle: `frontend/src/App.jsx -> frontend/src/pages/Interventions.jsx -> frontend/src/App.jsx`
- 2-file cycle: `frontend/src/App.jsx -> frontend/src/pages/MonCompte.jsx -> frontend/src/App.jsx`
- 2-file cycle: `frontend/src/App.jsx -> frontend/src/pages/Parametres.jsx -> frontend/src/App.jsx`
- 2-file cycle: `frontend/src/App.jsx -> frontend/src/pages/Stock.jsx -> frontend/src/App.jsx`
- 2-file cycle: `frontend/src/App.jsx -> frontend/src/pages/TableauDeBord.jsx -> frontend/src/App.jsx`
- 2-file cycle: `frontend/src/App.jsx -> frontend/src/pages/Utilisateurs.jsx -> frontend/src/App.jsx`
- 2-file cycle: `frontend/src/App.jsx -> frontend/src/pages/WhatsApp.jsx -> frontend/src/App.jsx`
- 3-file cycle: `frontend/src/App.jsx -> frontend/src/pages/Parametres.jsx -> frontend/src/pages/WhatsApp.jsx -> frontend/src/App.jsx`

## Hyperedges (group relationships)
- **Modes de connexion alternatifs au mot de passe** — readme_connexion_code_whatsapp, readme_connexion_google, readme_webauthn [EXTRACTED 1.00]
- **Chaîne WhatsApp via SAWALI** — readme_cles_hmac_sawali, readme_webhook_retour_sawali, readme_activation_client, readme_cle_maitre [EXTRACTED 1.00]
- **Dépendances de sécurité des clés** — backend_requirements_cryptography, backend_requirements_webauthn, backend_requirements_pyopenssl [EXTRACTED 1.00]
- **Moyens de connexion GeMAO** — claude_codes_connexion, claude_routes_google, backend_routes_passkeys [EXTRACTED 0.85]
- **Version, lot et nouveautés** — claude_backend_lot_py, backend_nouveautes, claude_livraison [INFERRED 0.75]

## Communities (40 total, 9 thin omitted)

### Community 0 - "Interface React"
Cohesion: 0.15
Nodes (50): ChampMotDePasse (œil), Règles d'interface (style, tableaux, pictogrammes), App(), Cadre(), initiales(), MENU, Moi, useMoi() (+42 more)

### Community 1 - "WhatsApp Et Présence SAWALI"
Cohesion: 0.05
Nodes (22): Settings, boucle(), corps(), signaler(), Essai, essai(), test_adresse_sawali_par_defaut(), test_mongo_url_manquante_message_clair() (+14 more)

### Community 2 - "Clés D'Accès WebAuthn"
Cohesion: 0.10
Nodes (18): domaine_actif(), origines_attendues(), connexion_options(), connexion_verifier(), _consommer_defi(), _creer_defi(), definir_domaine(), DemandeConnexion (+10 more)

### Community 3 - "Dépendances Frontend"
Cohesion: 0.08
Nodes (28): dependencies, @fontsource-variable/montserrat@^5.3.0, lucide-react@^0.468.0, react@^19.2.8, react-dom@^19.2.8, react-router-dom@^7.18.3, @simplewebauthn/browser@^11.0.0, devDependencies (+20 more)

### Community 4 - "Tests De La Plateforme"
Cohesion: 0.13
Nodes (18): attendre(), connecter(), test_client_ivoirien_numeros_devise_et_whatsapp(), test_filtre_par_pays_dans_la_liste_des_clients(), test_message_whatsapp_libre_borne(), reponse(), signer_webhook(), test_cle_fournie_par_sawali_sortant_et_retour() (+10 more)

### Community 5 - "Serveur FastAPI Et Base"
Cohesion: 0.10
Nodes (6): ensure_indexes(), client_actif(), exiger(), tableau(), demarrage(), health()

### Community 6 - "Documentation Et Dépendances Backend"
Cohesion: 0.09
Nodes (25): cryptography 44.0.2 (Fernet), mongomock-motor, Dépendances de test backend, fastapi 0.110.1 et uvicorn 0.29.0, httpx 0.27.0, motor 3.4.0 et pymongo 4.6.3, Dépendances backend de production, pydantic 2.7.1 et pydantic-settings 2.2.1 (+17 more)

### Community 7 - "Déploiement Render"
Cohesion: 0.10
Nodes (20): generateValue, key, sync, value, destination, source, type, services (+12 more)

### Community 8 - "Maintenance Préventive"
Cohesion: 0.15
Nodes (10): date_locale(), creer_ot(), Demande, demander(), creer(), desactiver(), generer(), lister() (+2 more)

### Community 9 - "Interventions Et Stock"
Cohesion: 0.23
Nodes (13): maintenant(), annuler(), changer_statut(), charger(), Cloture, cloturer(), demarrer(), lister() (+5 more)

### Community 10 - "Gestion Des Clients"
Cohesion: 0.16
Nodes (10): liste(), cle_valide(), CleSawali, liste_pays(), lister(), ModifClient, modifier(), NouveauClient (+2 more)

### Community 11 - "Connexion Google"
Cohesion: 0.20
Nodes (10): get_settings(), url_demarrage(), config(), _configure(), demarrer(), etat(), lier_url(), _redirect_uri() (+2 more)

### Community 12 - "Webhook WhatsApp"
Cohesion: 0.14
Nodes (5): chiffres(), normaliser_domaine(), _client_du_webhook(), messages(), webhook()

### Community 13 - "Session Et Jeton Google"
Cohesion: 0.16
Nodes (9): connexion(), public(), Deliaison, delier(), Echange, echange(), lister(), creer_jeton() (+1 more)

### Community 14 - "Pays Et Numéros"
Cohesion: 0.14
Nodes (9): aujourdhui(), existe(), info(), normaliser_tel(), test_normalisation_des_numeros(), test_pays_inconnu_ou_absent_retombe_sur_le_defaut(), test_zero_apres_l_indicatif_est_conserve(), Multi-pays (+1 more)

### Community 15 - "Connexion Par Code"
Cohesion: 0.18
Nodes (9): ChangementMdp, changer_mot_de_passe(), Connexion, DemandeCode, demander_code(), _envoyer_code(), moi(), VerificationCode (+1 more)

### Community 16 - "Tests Clés D'Accès"
Cohesion: 0.32
Nodes (11): Authentificateur, b64u(), entete(), definir_domaine(), inscrire(), test_changement_de_domaine_et_suppression(), test_client_suspendu_refuse(), test_desactive_sans_domaine() (+3 more)

### Community 17 - "Identité Google"
Cohesion: 0.20
Nodes (7): _b64(), _b64_inverse(), empreinte_code(), identite_depuis_jeton(), lire_etat(), nouveau_code(), signer_etat()

### Community 18 - "Signature HMAC"
Cohesion: 0.24
Nodes (8): cle_du_client(), entetes_signes(), signer(), verifier(), dechiffrer(), test_cle_chiffree_au_repos(), test_format_identique_aux_autres_plateformes(), test_signature_et_verification()

### Community 19 - "Tests Google"
Cohesion: 0.27
Nodes (10): etat_de(), faux_google(), jeton_google(), lier(), retour(), test_aucun_compte_cree_ni_rapproche_par_email(), test_delier_demande_le_mot_de_passe(), test_identite_deja_liee_a_un_autre_compte() (+2 more)

### Community 20 - "Codes De Connexion"
Cohesion: 0.21
Nodes (5): empreinte(), nouveau_code(), preparer(), verifier(), horloge()

### Community 21 - "Mesure Des Performances"
Cohesion: 0.16
Nodes (7): middleware(), noter(), rapport(), nouveautes(), performances(), version(), test_rapport_de_mesure()

### Community 22 - "Utilisateurs"
Cohesion: 0.19
Nodes (6): pays_du_client(), creer(), desactiver(), NouvelUtilisateur, reinitialiser(), mot_de_passe_temporaire()

### Community 23 - "Tests Code WhatsApp"
Cohesion: 0.30
Nodes (9): code_recu(), demander(), test_cinq_codes_par_heure(), test_cinq_essais_au_plus(), test_client_suspendu_ou_whatsapp_coupe(), test_connexion_avec_le_bon_code_a_usage_unique(), test_envoi_du_code_par_le_modele_authentification(), test_expiration_et_limites() (+1 more)

### Community 24 - "Sécurité Mots De Passe"
Cohesion: 0.22
Nodes (5): empreinte(), chiffrer(), _fernet(), hacher_mot_de_passe(), lire_jeton()

### Community 25 - "Équipements"
Cohesion: 0.22
Nodes (7): nouvel_id(), creer(), Equipement, historique(), lister(), ModifEquipement, modifier()

### Community 26 - "Fixtures De Test"
Cohesion: 0.20
Nodes (3): app_client(), faux_sawali(), monde()

### Community 27 - "Clés Client HMAC"
Cohesion: 0.22
Nodes (5): champs_cle(), generer_cle(), slug(), creer(), rotation()

### Community 28 - "Droits Et Numérotation"
Cohesion: 0.24
Nodes (4): _charger_utilisateur(), prochain_numero(), utilisateur_courant(), utilisateur_sans_blocage()

### Community 29 - "Pièces Détachées"
Cohesion: 0.27
Nodes (5): creer(), lister(), Mouvement, mouvements(), Piece

### Community 30 - "Tri Des Tableaux"
Cohesion: 0.33
Nodes (7): comparer(), sansAccents(), sensSuivant(), titreMenu(), trierLignes(), vide(), l

## Knowledge Gaps
- **23 isolated node(s):** `Rôles super_admin, admin, technicien, demandeur`, `Modules métier GMAO (équipements, interventions, pièces, préventif, tableau de bord)`, `Réinitialisation du mot de passe par mot de passe temporaire`, `Connexion par code WhatsApp`, `Connexion par compte Google` (+18 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 247 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `entete()` connect `Tests Clés D'Accès` to `WhatsApp Et Présence SAWALI`, `Test Envoi Non Bloquant`, `Tests De La Plateforme`, `Tests Google`, `Tests Code WhatsApp`, `Fixtures De Test`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **What connects `Rôles super_admin, admin, technicien, demandeur`, `Modules métier GMAO (équipements, interventions, pièces, préventif, tableau de bord)`, `Réinitialisation du mot de passe par mot de passe temporaire` to the rest of the system?**
  _23 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `WhatsApp Et Présence SAWALI` be split into smaller, more focused modules?**
  _Cohesion score 0.05021173623714459 - nodes in this community are weakly interconnected._
- **Why does `maintenant()` connect `Interventions Et Stock` to `WhatsApp Et Présence SAWALI`, `Clés D'Accès WebAuthn`, `Serveur FastAPI Et Base`, `Maintenance Préventive`, `Gestion Des Clients`, `Webhook WhatsApp`, `Codes De Connexion`, `Utilisateurs`, `Équipements`, `Clés Client HMAC`, `Droits Et Numérotation`, `Pièces Détachées`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **Should `Clés D'Accès WebAuthn` be split into smaller, more focused modules?**
  _Cohesion score 0.10160427807486631 - nodes in this community are weakly interconnected._
- **Why does `nouvel_id()` connect `Équipements` to `WhatsApp Et Présence SAWALI`, `Clés D'Accès WebAuthn`, `Serveur FastAPI Et Base`, `Maintenance Préventive`, `Interventions Et Stock`, `Gestion Des Clients`, `Webhook WhatsApp`, `Codes De Connexion`, `Utilisateurs`, `Clés Client HMAC`, `Droits Et Numérotation`, `Pièces Détachées`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._
- **Should `Dépendances Frontend` be split into smaller, more focused modules?**
  _Cohesion score 0.08064516129032258 - nodes in this community are weakly interconnected._