# GeMAO — GMAO multi-clients

Gestion de la maintenance assistée par ordinateur, **une plateforme, plusieurs clients étanches**, avec WhatsApp via SAWALI
signé par une **clé HMAC propre à chaque client**. FastAPI + MongoDB (Atlas) + React, comme auRor.

## Ce que fait GeMAO
- **Clients** (super-administrateur) : création d'un client = émetteur SAWALI + clé HMAC + administrateur ; suspension, WhatsApp coupé/activé, **rotation de clé**.
- **Par client** : équipements (état, criticité, historique), interventions (demande → planifiée → en cours → terminée),
  pièces et stock (seuil d'alerte, mouvements, sorties atomiques), maintenance préventive (plans périodiques, génération des échéances),
  utilisateurs (admin, technicien, demandeur), tableau de bord (MTTR, coûts, urgentes, pièces sous le seuil, préventif en retard).
- **Rôles** : `super_admin` (clients seulement, ou un client choisi via `X-Client-Id`), `admin`, `technicien`, `demandeur` (ne voit que ses demandes).
- **Isolation** : chaque document porte `client_id` ; un utilisateur ne sort jamais de son client (testé).

## Mot de passe perdu
Un mot de passe n'est jamais récupérable (stocké haché, scrypt). Le super-administrateur (client choisi) ou l'administrateur du client ouvre « Utilisateurs » → « 🔑 Réinitialiser le mot de passe » :
un mot de passe TEMPORAIRE est généré, affiché une seule fois avec un bouton Copier. La personne doit en choisir un nouveau à sa prochaine connexion, ses sessions ouvertes sont fermées,
et l'action est tracée (qui, pour qui, quand ; jamais le mot de passe). Chacun peut aussi changer le sien (« 🔑 Mon mot de passe »).

## Connexion par code WhatsApp
Page de connexion → « 📲 Se connecter par code WhatsApp » : on saisit son e-mail, GeMAO envoie un code à 6 chiffres sur le numéro WhatsApp du compte (par le modèle « authentification » de SAWALI, champ `code_otp`), on le saisit.
Code valable 5 minutes, à usage unique, 5 essais, 1 code par minute et 5 par heure et par compte, jamais gardé en clair (empreinte salée ; texte du journal remplacé). Même réponse que le compte existe ou non.
Il faut que le client ait WhatsApp activé et sa clé SAWALI enregistrée, et que l'utilisateur ait un numéro. Le super-administrateur garde son mot de passe.

## Connexion par compte Google
Même identifiant OAuth que SAWALI et auRor, même méthode qu'auRor (flux « à code », aucun compte créé ni rapproché par e-mail : seul un compte DÉJÀ LIÉ depuis « Mon compte » se connecte par Google).
**À faire pour l'activer** :
1. Google Cloud Console → l'« ID client OAuth » déjà utilisé par SAWALI / auRor → ajouter l'URI de redirection autorisée `https://<adresse de l'API GeMAO>/api/auth/google/retour` (ex. `https://gemao-api.onrender.com/api/auth/google/retour`).
2. Render → service `gemao-api` → Environment : `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET` (mêmes valeurs que sur SAWALI ; le secret est saisi par le propriétaire, jamais dans le chat).
Sans ces variables, le bouton Google n'apparaît pas.

## Clés d'accès / biométrie (WebAuthn)
Empreinte, visage, code du téléphone ou clé de sécurité. **Désactivées tant qu'aucun domaine n'est défini** : le super-administrateur le saisit dans Paramètres → « Connexion Sécurisée »
(domaine du SITE, ex. `gemao.exemple.bf`, sans port ni adresse IP ; champ vide = désactivées). Les clés sont liées au domaine : en changer rend les anciennes inutilisables (elles restent listées, marquées « autre domaine »).
Chacun enregistre ses clés dans « Mon compte ». Défi à usage unique de 5 minutes, signature vérifiée côté serveur (bibliothèque `webauthn`), origine contrôlée, compteur de signatures suivi.

## Multi-pays
Chaque client appartient à UN pays (liste déroulante, catalogue dans `backend/pays.py`, 22 pays dont Burkina Faso, Côte d'Ivoire, Mali, Sénégal, Cameroun…) qui fixe :
l'**indicatif** (numéros saisis en local ou en international, stockés au format international pour WhatsApp), la **devise** des coûts et le **fuseau horaire** des échéances préventives.
Ajouter un pays = une ligne dans `pays.py`. Les clients de pays différents restent étanches, avec chacun son émetteur et sa clé HMAC.

## Clés HMAC SAWALI (WhatsApp)
Protocole de la « Transmission WA Universelle » de SAWALI (comme ZandGo). **La clé HMAC de chaque émetteur est GÉNÉRÉE PAR SAWALI** (bouton « Ajouter (génère la clé) ») :
GeMAO la reçoit (champ à la création du client, ou fenêtre « Raccordement SAWALI »), la chiffre en base et ne la renvoie jamais.
| Sens | Détail |
|---|---|
| **Sortant** GeMAO → SAWALI | `POST {LILUVINE_WA_URL}`, corps `{"id","to":"+226…","message","source"}`, en-têtes `X-Emetteur` (= code de l'émetteur dans SAWALI), `X-Timestamp`, `X-Signature = HMAC-SHA256(clé, "<horodatage>.<corps brut>")` ; un nouvel essai sur 5xx (même `id`) |
| **Retour** SAWALI → GeMAO | `POST /api/webhooks/sawali/<code client>` (« URL de retour » de l'émetteur dans SAWALI ; l'URL sans code fonctionne aussi). En-têtes `X-Emetteur: sawali`, `X-Timestamp`, `X-Signature` (même clé). Corps `type` = `reponse` (message reçu), `statut` (envoyé / remis / lu / échec) ou `desinscription` (STOP) |
- Contrôles du retour : signature, horodatage < 5 min, rejeu ignoré (identifiant WhatsApp), même réponse 401 pour tout refus.
- SAWALI ne relaie une réponse que dans les **72 h** qui suivent un message de la plateforme : « PANNE <code équipement> <description> » doit répondre à un message de GeMAO.

## Activer un nouveau client (ex. « Alpha Centaury »)
1. GeMAO → super-admin → « Clients Et Clés HMAC » → créer le client avec son pays (l'émetteur par défaut est `gemao-alpha-centaury`).
2. Bouton « 🔗 Raccordement SAWALI » : la fenêtre donne le **code** de l'émetteur et l'**URL de retour** à copier.
3. SAWALI → Transmission WA Universelle → Émetteurs : ajouter l'émetteur avec ce code et cette URL de retour (« Ajouter (génère la clé) »), puis copier la clé générée.
4. GeMAO → même fenêtre → coller la clé → « Enregistrer la clé ».
5. Admin du client → Paramètres → « WhatsApp Et Clés HMAC » → « Envoyer un essai » : le statut doit passer à « Envoyé » puis « Remis ».

## Déploiement Render
`render.yaml` (Blueprint). Secrets à saisir : `MONGO_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `LILUVINE_WA_URL`, `FRONTEND_ORIGIN` (+ `VITE_API_URL` côté site).
**Conserver `CLE_MAITRE`** : sans elle, les clés HMAC enregistrées ne se déchiffrent plus (il faudrait les renouveler).

## Lancer en local
```
cd backend && pip install -r requirements-dev.txt && python -m pytest -q          # 20 tests, base en mémoire
MONGO_URL=mongomock:// ADMIN_EMAIL=root@test.bf ADMIN_PASSWORD=… uvicorn server:app --port 8000
cd frontend && npm install && npm run dev && npm test
```

## À confirmer côté SAWALI
Reste à vérifier en réel : un message de statut « remis » et une réponse « PANNE … » reçus par l'URL de retour.

## Règles du propriétaire appliquées
Voir `CLAUDE.md` : version/lot (`backend/lot.py`), nouveautés (`backend/nouveautes.py`), présence SAWALI, mesure des appels lents,
envois externes en arrière-plan, tableaux (tri, survol, sélection, défilement), modale dimensionnée, œil sur les mots de passe, etc.
