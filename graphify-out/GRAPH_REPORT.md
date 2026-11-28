# Graph Report - gemao  (2026-11-28)

## Corpus Check
- Corpus is ~30,348 words - fits in a single context window. You may not need a graph.

## Summary
- 677 nodes · 1819 edges · 30 communities (21 shown, 9 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 23 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- App.jsx
- test_regles.py
- server.py
- Règles permanentes du propriétaire (Shuy
- routes/passkeys.py
- pays.py
- entete()
- outils.py
- routes/whatsapp.py
- package.json
- codes_connexion.py
- interventions.py
- google.py
- auth.py
- securite.py
- test_passkeys.py
- services
- time
- test_google.py
- conftest.py
- tri.js
- BaseAvecPrefixe
- ModifEquipement
- historique()
- lister()
- desactiver()
- messages()
- src/main.jsx (point d'entrée React)
- Réinitialisation du mot de passe par mot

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
- `preparer()` --calls--> `horloge()`  [INFERRED]
  backend/codes_connexion.py → backend/tests/test_code_wa.py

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
- **Chaîne WhatsApp via SAWALI** — readme_cles_hmac_sawali, readme_webhook_retour_sawali, readme_activation_client, readme_cle_maitre [EXTRACTED 1.00]
- **Chaîne WhatsApp via SAWALI** — readme_cles_hmac_sawali, readme_webhook_retour_sawali, readme_activation_client, readme_cle_maitre [EXTRACTED 1.00]
- **Modes de connexion alternatifs au mot de passe** — readme_connexion_code_whatsapp, readme_connexion_google, readme_webauthn [EXTRACTED 1.00]
- **Modes de connexion alternatifs au mot de passe** — readme_connexion_code_whatsapp, readme_connexion_google, readme_webauthn [EXTRACTED 1.00]
- **Dépendances de sécurité des clés** — backend_requirements_cryptography, backend_requirements_webauthn, backend_requirements_pyopenssl [EXTRACTED 1.00]
- **Dépendances de sécurité des clés** — backend_requirements_cryptography, backend_requirements_webauthn, backend_requirements_pyopenssl [EXTRACTED 1.00]

## Communities (30 total, 9 thin omitted)

### Community 0 - "App.jsx"
Cohesion: 0.15
Nodes (48): App(), Cadre(), initiales(), MENU, Moi, useMoi(), Attente(), ChampMotDePasse() (+40 more)

### Community 1 - "test_regles.py"
Cohesion: 0.06
Nodes (18): Settings, middleware(), noter(), rapport(), boucle(), corps(), signaler(), nouveautes() (+10 more)

### Community 2 - "server.py"
Cohesion: 0.09
Nodes (21): ensure_indexes(), maintenant(), nouvel_id(), pays_du_client(), creer(), NouveauClient, creer(), Equipement (+13 more)

### Community 3 - "Règles permanentes du propriétaire (Shuy"
Cohesion: 0.05
Nodes (43): cryptography 44.0.2 (Fernet), mongomock-motor, Dépendances de test backend, fastapi 0.110.1 et uvicorn 0.29.0, httpx 0.27.0, motor 3.4.0 et pymongo 4.6.3, Dépendances backend de production, pydantic 2.7.1 et pydantic-settings 2.2.1 (+35 more)

### Community 4 - "routes/passkeys.py"
Cohesion: 0.09
Nodes (19): domaine_actif(), normaliser_domaine(), origines_attendues(), connexion_options(), connexion_verifier(), _consommer_defi(), _creer_defi(), definir_domaine() (+11 more)

### Community 5 - "pays.py"
Cohesion: 0.07
Nodes (17): aujourdhui(), existe(), info(), liste(), normaliser_tel(), cle_valide(), CleSawali, liste_pays() (+9 more)

### Community 6 - "entete()"
Cohesion: 0.14
Nodes (20): attendre(), connecter(), entete(), monde(), test_client_ivoirien_numeros_devise_et_whatsapp(), test_filtre_par_pays_dans_la_liste_des_clients(), test_message_whatsapp_libre_borne(), reponse() (+12 more)

### Community 7 - "outils.py"
Cohesion: 0.09
Nodes (12): _charger_utilisateur(), client_actif(), date_locale(), exiger(), slug(), utilisateur_courant(), utilisateur_sans_blocage(), creer() (+4 more)

### Community 8 - "routes/whatsapp.py"
Cohesion: 0.09
Nodes (9): chiffres(), _client_du_webhook(), Essai, essai(), traiter(), webhook(), en_arriere_plan(), envoyer() (+1 more)

### Community 9 - "package.json"
Cohesion: 0.09
Nodes (28): dependencies, @fontsource-variable/montserrat@^5.3.0, lucide-react@^0.468.0, react@^19.2.8, react-dom@^19.2.8, react-router-dom@^7.18.3, @simplewebauthn/browser@^11.0.0, devDependencies (+20 more)

### Community 10 - "codes_connexion.py"
Cohesion: 0.11
Nodes (12): empreinte(), nouveau_code(), preparer(), verifier(), _b64(), _b64_inverse(), empreinte_code(), identite_depuis_jeton() (+4 more)

### Community 11 - "interventions.py"
Cohesion: 0.13
Nodes (17): prochain_numero(), annuler(), changer_statut(), charger(), Cloture, cloturer(), creer_ot(), Demande (+9 more)

### Community 12 - "google.py"
Cohesion: 0.15
Nodes (13): get_settings(), url_demarrage(), config(), _configure(), Deliaison, delier(), demarrer(), Echange (+5 more)

### Community 13 - "auth.py"
Cohesion: 0.14
Nodes (15): ChangementMdp, changer_mot_de_passe(), connexion(), Connexion, DemandeCode, demander_code(), _envoyer_code(), moi() (+7 more)

### Community 14 - "securite.py"
Cohesion: 0.16
Nodes (12): champs_cle(), cle_du_client(), empreinte(), entetes_signes(), signer(), verifier(), chiffrer(), dechiffrer() (+4 more)

### Community 15 - "test_passkeys.py"
Cohesion: 0.19
Nodes (10): Authentificateur, b64u(), definir_domaine(), inscrire(), test_changement_de_domaine_et_suppression(), test_client_suspendu_refuse(), test_desactive_sans_domaine(), test_inscription_connexion_et_rejeu() (+2 more)

### Community 16 - "services"
Cohesion: 0.10
Nodes (20): generateValue, key, sync, value, destination, source, type, services (+12 more)

### Community 17 - "time"
Cohesion: 0.22
Nodes (10): code_recu(), demander(), horloge(), test_cinq_codes_par_heure(), test_cinq_essais_au_plus(), test_client_suspendu_ou_whatsapp_coupe(), test_connexion_avec_le_bon_code_a_usage_unique(), test_envoi_du_code_par_le_modele_authentification() (+2 more)

### Community 18 - "test_google.py"
Cohesion: 0.27
Nodes (10): etat_de(), faux_google(), jeton_google(), lier(), retour(), test_aucun_compte_cree_ni_rapproche_par_email(), test_delier_demande_le_mot_de_passe(), test_identite_deja_liee_a_un_autre_compte() (+2 more)

### Community 19 - "conftest.py"
Cohesion: 0.17
Nodes (3): app_client(), faux_sawali(), test_mongo_url_manquante_message_clair()

### Community 20 - "tri.js"
Cohesion: 0.33
Nodes (7): comparer(), sansAccents(), sensSuivant(), titreMenu(), trierLignes(), vide(), l

## Knowledge Gaps
- **21 isolated node(s):** `Contrôles avant livraison (oxlint, tests du tri, pytest)`, `Règles 1, 2 et 5 : version, lot et nouveautés`, `Règle 7 : performances et appels externes en arrière-plan`, `Style visuel GeMAO (graphite, blanc, orange, Montserrat)`, `Règles tableaux 3, 19 et 24` (+16 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 244 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `entete()` connect `entete()` to `test_regles.py`, `test_passkeys.py`, `time`, `test_google.py`, `conftest.py`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **What connects `Contrôles avant livraison (oxlint, tests du tri, pytest)`, `Règles 1, 2 et 5 : version, lot et nouveautés`, `Règle 7 : performances et appels externes en arrière-plan` to the rest of the system?**
  _21 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `test_regles.py` be split into smaller, more focused modules?**
  _Cohesion score 0.05803921568627451 - nodes in this community are weakly interconnected._
- **Why does `maintenant()` connect `server.py` to `routes/passkeys.py`, `outils.py`, `routes/whatsapp.py`, `codes_connexion.py`, `interventions.py`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **Should `server.py` be split into smaller, more focused modules?**
  _Cohesion score 0.08603145235892692 - nodes in this community are weakly interconnected._
- **Why does `nouvel_id()` connect `server.py` to `routes/passkeys.py`, `outils.py`, `routes/whatsapp.py`, `codes_connexion.py`, `interventions.py`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._
- **Should `Règles permanentes du propriétaire (Shuy` be split into smaller, more focused modules?**
  _Cohesion score 0.052525252525252523 - nodes in this community are weakly interconnected._