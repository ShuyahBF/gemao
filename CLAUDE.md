# Règles permanentes du propriétaire (ShuyahBF) — GeMAO

Reconstituées le 28/11/2026 à partir des `CLAUDE.md` de ZandGo et d'ALBARKA (mêmes règles communes à tous les projets du propriétaire).
GeMAO = GMAO multi-clients (FastAPI + MongoDB + React) ; chaque client a son émetteur et sa clé HMAC SAWALI pour WhatsApp.

## Livraison
- Après chaque livraison : compte rendu par e-mail HTML à jfrancois.ouoba@gmail.com (outil Gmail, chargé avec ToolSearch), AUTOMATIQUE, sans exception de
  taille : date et heure, identification (dépôt, branche, commit, version, lot), périmètre, comment vérifier, à activer, points d'attention, reste à faire.
- Commits : auteur ET committer `ShuyahBF <jfrancois.ouoba@gmail.com>`, messages et commentaires en français, aucune mention d'IA ni de Co-Authored-By.
- Commentaires clairs sur chaque bloc de code (le propriétaire vient de WinDev). Jamais de secret dans le dépôt, un e-mail ou le chat : variables d'environnement.
- Outils de maintenance : INTERFACE GRAPHIQUE dans la plateforme (page Paramètres), jamais un script Python / PowerShell à manipuler (règle 9).

## Avant toute livraison
- `cd frontend && npm test` : contrôle du code (`oxlint`, détecte un nom non défini, par exemple un import oublié qui fait planter l'écran) puis tests du tri ;
  `cd backend && python -m pytest -q`. Le `npm run build` seul ne voit PAS un import oublié.

## Multi-pays (règle du propriétaire, 28/11/2026 : « GeMAO doit être aussi multi pays »)
- Un client = un pays (`backend/pays.py` : indicatif, devise, fuseau). Numéros normalisés au format international, devise et dates locales du pays du client.
- Nouveau pays : une ligne dans `pays.py` ; jamais de « FCFA » ni d'indicatif écrit en dur dans un écran ou une route.
- **Numéros de téléphone (règle ancienne du propriétaire, rappelée le 28/11/2026)** : certains numéros commencent par « 0 » APRÈS l'indicatif (ex. +226 07 33 23 13).
  Ce « 0 » est CONSERVÉ : on n'enlève jamais un zéro de tête, on ajoute seulement l'indicatif quand il manque (`normaliser_tel`, test `test_zero_apres_l_indicatif_est_conserve`).

## Version et lot (règles 1 et 2) · Nouveautés (règle 5)
- `backend/lot.py` (LOT, VERSION `1.N`, LOT_LIBELLE) : à mettre à jour à CHAQUE déploiement ; exposé par `/api/version`.
- Affichage : connexion et portail « Version X · déployée le JJ/MM/AAAA HH:MM » ; Paramètres « Version X · Lot N · commit · déployée le … ».
- Chaque lot ajoute sa carte dans `backend/nouveautes.py` (même numéro que `lot.py`) qui ouvre la rubrique des Paramètres où se règle la nouveauté
  (test `tests/test_regles.py::test_regle_nouveautes_le_lot_courant_a_sa_carte`).

## Présence auprès de SAWALI (règle 4) · Performances (règle 7)
- `backend/presence_sawali.py` : POST `https://api.sawalismartsystems.com/api/presence-logiciel` au démarrage puis toutes les 5 min, en arrière-plan, sans secret.
- Chaque appel est mesuré (`backend/mesure.py`, rubrique « Performances » des Paramètres) ; objectif < 1 s par route.
- Jamais d'appel externe (WhatsApp, SMS, e-mail…) dans la requête d'une page : `whatsapp.en_arriere_plan` ; pas de boucle N+1 ; lectures en parallèle
  (`asyncio.gather`) ; index sur les filtres fréquents. Un test prouve que la requête n'attend pas SAWALI.

## WhatsApp via SAWALI (clés HMAC par client)
- Protocole « Transmission WA Universelle » (identique à ZandGo) : `POST LILUVINE_WA_URL`, corps `{"id","to","message","source"}`, en-têtes `X-Emetteur`,
  `X-Timestamp`, `X-Signature = HMAC-SHA256(clé, "<horodatage>.<corps brut>")` ; un nouvel essai (même id) sur erreur réseau ou 5xx, jamais sur 4xx.
- Une clé par client, chiffrée en base (`CLE_MAITRE` à conserver), jamais renvoyée. La clé est GÉNÉRÉE PAR SAWALI (« Ajouter (génère la clé) ») : GeMAO la reçoit
  (fenêtre « Raccordement SAWALI »). Retour de SAWALI : `POST /api/webhooks/sawali/<code client>`, en-tête `X-Emetteur: sawali`, corps `reponse` / `statut` / `desinscription`.

## Connexion par code WhatsApp (règle du propriétaire, 28/11/2026 : « go pour le code WhatsApp »)
- `backend/codes_connexion.py` + `routes/auth.py` (`/auth/code-wa/demander`, `/auth/code-wa/verifier`). Le code n'est JAMAIS gardé en clair ni journalisé ; réponse identique que le compte existe ou non ; envoi en arrière-plan.
- Compte Google (même identifiant OAuth que SAWALI / auRor, `routes/google.py`, `google_auth.py`) : seuls les comptes déjà liés se connectent ; inactif sans `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.
- Clés d'accès / biométrie (`routes/passkeys.py`) : DÉSACTIVÉES tant que le super-administrateur n'a pas défini le domaine (Paramètres → Connexion Sécurisée).

## Interface
- Style visuel (28/11/2026) : navigation en haut, grands titres légers, cartes sobres, chiffres clés en grand, pied de page sombre (inspiration : sites de constructeurs automobiles, sans copie d'éléments protégés) ;
  palette graphite / blanc / orange ; police **Montserrat** (`@fontsource-variable/montserrat`, libre, servie par le site). **Pictogrammes expressifs et intuitifs plutôt que gros boutons** (règle du propriétaire) : `components/Pico.jsx` (`BoutonIcone` = pictogramme seul avec info-bulle ; `Bouton` = pilule compacte avec libellé court).
- Tableaux (règles 3, 19, 24) : nombres à DROITE ; survol bleu clair `rgba(56,189,248,.16)` ; sélection `#f6a35b` + police `#0A1E3D` ; TOUTES les colonnes de
  données triables (▲ ▼ ⇅, vides en dernier) ; plus de 30 lignes = défilement avec en-tête fixe.
- Mots de passe, PIN, clés (règle 22) : pictogramme œil, un seul composant `ChampMotDePasse`. Captures d'écran découragées (`lib/securiteEcran.js`).
- Listes finies = listes déroulantes (règle 10) ; modales 28 rem / 36 rem, 85 % de hauteur (règle 11) ; menus « Majuscule À Chaque Mot » (règle 18, `titreMenu`).
- Pictogrammes sur toutes les actions (règle 15), enregistrement jamais deviné ; écrans colorés sobrement, jamais la couleur seule (règle 16).
- Bouton « Actualiser » avec toast « … en cours » puis résultat (règle 17) ; attente longue = « Patientez… » + jauge circulaire.
- Exemples d'identification locaux (règle 13) : « BADINI Awa », « awa.badini@gmail.com » (`lib/exemplesIdentite.js`).
- Page de connexion centrée avec logo, état du serveur et version.

## Dépôt
| Plateforme | Dépôt | Branche |
|---|---|---|
| GeMAO | `ShuyahBF/gemao` | `main` (Render y déploie) |

## Accès aux dépôts (règle permanente du propriétaire, 28/11/2026 : « autorise l'accès en écriture à ShuyahBF/gemao. J'en fais une règle permanente »)
- L'accès EN ÉCRITURE à `ShuyahBF/gemao` est AUTORISÉ de façon permanente : attacher le dépôt avec `add_repo` (accès « push »), cloner une fois,
  puis `register_repo_root`, sans redemander l'autorisation au propriétaire. Cette autorisation vaut pour ce dépôt, pas pour les autres.

## Graphe de connaissances Graphify : le consulter AVANT de répondre (règle du propriétaire, 28/11/2026 : « ajoute la règle aux CLAUDE.md »)
- Avant de répondre à une question sur un projet ou de modifier son code : lire d'abord `graphify-out/GRAPH_REPORT.md` du dépôt s'il existe
  (modules principaux, liens entre fichiers, communautés), puis, si `graphify-out/graph.json` est présent, interroger le graphe
  (`graphify query "<question>"`, `graphify path "A" "B"`, `graphify explain "X"`). Ensuite seulement, chercher dans les fichiers.
- Dépôt sans dossier `graphify-out/` : les graphes PUBLICS sont dans `ShuyahBF/Claude`, dossier `extensions et performances/graphify/graphes/<dépôt>/` ;
  les graphes PRIVÉS (ZandGo, Aizenta, Loois, Déplacés internes, DentalCare, e-Kol) sont dans Google Drive, dossier « Graphes ShuyahBF (privés) »
  (`<dépôt>-GRAPH_REPORT.md` et `<dépôt>-graph.json.gz`).
- Un graphe peut être en retard sur le code : en cas de doute, vérifier dans le code et le dire ; après un gros changement, proposer `graphify update`.
- Jamais de secret dans un graphe ou un rapport ; un graphe de dépôt privé n'est jamais publié dans un dépôt public.

## Fenêtres de création et de modification (règle 16, rappelée par le propriétaire le 01/12/2026 : « tristes, monochromes, champs sans mise en valeur »)
- TOUTE création ou modification se fait dans une fenêtre construite avec `components/Formulaire.jsx` (`Fenetre`, `Section`, `Champ`, `PiedEnregistrer`, `Onglets`) : bandeau d'en-tête sombre avec pastille de pictogramme colorée, sections à liseré et pastille de couleur,
  libellés en majuscules fines AU-DESSUS des champs, pictogramme coloré dans chaque champ, astérisque orange sur les champs obligatoires, aide sous le champ, focus coloré, pied avec « Modifié, non enregistré » (règle 15). Jamais de formulaire en ligne ni de fenêtre à champs nus.
- Une seule fenêtre sert à créer ET à modifier (bouton « Nouveau … » dans l'en-tête de page, crayon dans la ligne). Largeur 36 rem (règle 11).
- Équipement : fiche à onglets (Identité, Pièces, Historique, Photos, Documents) ; photos et documents en base (`routes/fichiers.py`, signature contrôlée, 3 Mo / 8 Mo, 40 par équipement), servis seulement à un utilisateur connecté du même client ; catalogue du client dans « Catalogue ».

## Ergonomie et convivialité (recommandations du propriétaire, 01/12/2026 : « ajoute mes recommandations aux règles »)
- **Saisie assistée, jamais bloquée** : tout champ dont les valeurs courantes sont connues (fabricant, modèle, catégorie…) propose des suggestions (`components/SaisieAssistee.jsx`, référentiel `routes/referentiel.py`) mais accepte une saisie libre ;
  un modèle connu pré-remplit les champs liés SANS écraser ce que l'utilisateur a déjà saisi. Ce que les clients saisissent enrichit le référentiel (noms seulement, jamais de donnée d'un client).
- **Listes** : liste finie = liste déroulante (règle 10) ; plus d'une dizaine d'options = liste déroulante (choisir puis configurer l'élément), jamais toutes les options empilées sur la page.
- **Import de données externes** (openFDA…) : action explicite du super-administrateur en trois temps — chercher, cocher, importer ; jamais d'import en bloc aveugle ; toast « … en cours » puis résultat (règle 17).
- **Nouvelle version** : un bandeau (`components/AvisMiseAJour.jsx`) prévient l'utilisateur dès qu'une version plus récente est déployée (contrôle toutes les 5 minutes et au retour sur l'onglet) avec « Actualiser maintenant » / « Plus tard » ; personne ne reste sur une page périmée sans le savoir.
- **Une fenêtre, un geste** : « Nouveau … » dans l'en-tête, crayon dans la ligne, même fenêtre pour créer et modifier, onglets pour les fiches riches (règle 16) ; pictogrammes expressifs plutôt que gros boutons.
- **Outils et scripts livrés** : compte rendu concis (ce que fait l'outil, pas le détail de l'implémentation) pour garder une vue d'ensemble.
- **Référentiel** : sources et rôle de chaque domaine décrits dans `referentiel_donnees.py` ; gestion (ajout, désactivation, suppression, import) par le super-administrateur dans « Référentiel ».

## Clientèle, planning et bulles flottantes (lot 21, propriétaire 01/12/2026 : « gérer toutes les maintenances, équipements par Clients… calendrier comme les RDV de SAWALI, Gantt comme ALBARKA »)
- **Clientèle de l'entité** (`routes/clientele.py`, collection `clientele`, page `pages/Clientele.jsx`) = les clients FINAUX d'une société cliente de GeMAO (nom, type, adresse, latitude / longitude, contact, téléphone, WhatsApp, e-mail) ; ne pas confondre avec `routes/clients.py` (les sociétés clientes de GeMAO). Un équipement porte `clientele_id` ; Équipements, Plans préventifs et Interventions se filtrent par client (liste déroulante). Suppression : super-administrateur seulement et sans équipement rattaché, sinon inactivation.
- **Planning** : `GET /preventif/planning?du&au&clientele_id` (échéances des plans actifs + interventions ouvertes ayant une date prévue ; 400 jours au plus) alimente `components/PlanningMaintenance.jsx` : `Calendrier` (mois, 6 semaines, clic sur un jour = détail) et `Gantt` (lignes regroupées par client, barres de `duree_jours`, échelle 30 / 60 / 90 jours). Boutons Actualiser avec toasts (règle 17).
- **Bulles flottantes** (`BullesFlottantes` dans `App.jsx`) : Interventions (avec le nombre d'ouvertes), Maintenance préventive et WhatsApp ne sont plus dans la barre du haut.
- Tests : `tests/test_clientele_planning.py` (entités neuves propres au fichier : le « monde » de la session est partagé).

## Import en lot de la clientèle (lot 22, propriétaire 01/12/2026)
- Clientèle → « Importer » (`Import` dans `pages/Clientele.jsx`) : fichier CSV d'Excel lu dans le navigateur (`lib/importClientele.js`, testé : séparateur ; , ou tabulation, titres sans accents, virgule décimale, type par clé ou libellé), aperçu ligne par ligne, puis `POST /clientele/import` (500 lignes au plus, chaque ligne validée séparément, doublon de nom ignoré ou mis à jour au choix, une cellule vide n'efface rien). Modèle CSV téléchargeable. Test : `tests/importClientele.test.mjs`, `test_import_en_lot`.

## Import en lot des équipements (lot 23, propriétaire 01/12/2026)
- Équipements → « Importer » : `lib/importEquipements.js` (testé : titres avec ou sans accents, domaine / criticité / état par clé, libellé ou premier mot, dates JJ/MM/AAAA, durée de vie entière) + `POST /equipements/import` (500 lignes, validation ligne par ligne, clé = code, client rattaché par son NOM : inconnu = ligne rejetée, une cellule vide n'efface rien).
- Fenêtre d'import GÉNÉRIQUE `components/ImportCsv.jsx` (fichier → aperçu → import), utilisée par la clientèle et les équipements : tout nouvel import (pièces…) l'utilise avec son analyseur. Tests : `tests/importEquipements.test.mjs`, `test_import_equipements_en_lot`.

## WhatsApp : clientèle seulement (lot 24, propriétaire 01/12/2026 : « aucun message WA ne peut se faire vers un numéro WA qui n'est pas dans la base clientèle ; tout numéro peut envoyer »)
- `whatsapp.correspondance(client_id, tel)` : numéro connu = clientèle ACTIVE (téléphone ou WhatsApp) ou utilisateur actif de l'entité (équipe interne : code de connexion, affectation) ; `envoyer` refuse tout autre numéro (statut `refuse_hors_clientele`, rien n'est envoyé, tracé dans le journal). Comparaison sur les 8 derniers chiffres.
- Message ENTRANT d'un numéro inconnu : gardé dans le journal, AUCUNE réponse ; `POST /whatsapp/messages/{id}/enregistrer-client` (bouton « Enregistrer comme client ») crée la fiche (numéro = téléphone et WhatsApp) ; ensuite GeMAO peut répondre. Un client de la clientèle signale une panne (`PANNE <code> …`) sur SES équipements seulement.
- Plus tard : une ligne WhatsApp privée par entité (comme ALBARKA dans SAWALI). Tests : `test_message_inconnu_enregistre_comme_client_puis_reponse`.

## Pièces en lot, WhatsApp à l'échéance (lot 25, propriétaire 01/12/2026 : « oui implémente »)
- Pièces et stock → « Importer » : `lib/importPieces.js` (testé) + `POST /pieces/import` (clé = code ; mise à jour : seuls les champs du fichier changent, un changement de stock est tracé « Correction par import »), via `ImportCsv.jsx`.
- `preventif._prevenir_client` : à la génération d'une échéance (`POST /preventif/generer`), WhatsApp au CLIENT de l'équipement (numéro WhatsApp, sinon téléphone) en arrière-plan ; case « Prévenir le client » par plan (`prevenir_client`, vrai par défaut) ; la règle « numéro de la clientèle » du lot 24 s'applique. La génération reste déclenchée par le bouton « Générer les échéances » (pas de tâche planifiée).
- Bulle Interventions sur fond JAUNE (demande du propriétaire : invisible sur le pied de page sombre).

## Données de démonstration (lot 26, propriétaire 01/12/2026 : « données de tests qu'il sera possible de supprimer plus tard »)
- Paramètres → « Données De Démonstration » (super-administrateur, `routes/demo.py`, `components/DonneesDemo.jsx`) : génère 2 entités fictives (BF et CI : « Démo — … », codes `demo-sante-plus` et `demo-frigo-energie`) avec équipe (4 comptes, mot de passe aléatoire montré UNE fois), clientèle géolocalisée, équipements, pièces, plans préventifs (en retard / du jour / à venir), interventions à tous les statuts (diagnostic, cause, résolution dans le rapport, pièces et coûts, mouvements de stock cohérents) et messages WhatsApp (déclarations de pannes, réponses, rappel préventif, numéro inconnu, refus hors clientèle).
- Tout est marqué `demo: true`, WhatsApp coupé (`wa_actif: false`), aucune notification ni appel externe ; « Supprimer » retire les entités marquées et toutes leurs données (`COLLECTIONS`), jamais les vraies. Une nouvelle collection par entité doit être ajoutée à `COLLECTIONS`. Test : `tests/test_demo.py`.
