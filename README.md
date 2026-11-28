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

## Multi-pays
Chaque client appartient à UN pays (liste déroulante, catalogue dans `backend/pays.py`, 22 pays dont Burkina Faso, Côte d'Ivoire, Mali, Sénégal, Cameroun…) qui fixe :
l'**indicatif** (numéros saisis en local ou en international, stockés au format international pour WhatsApp), la **devise** des coûts et le **fuseau horaire** des échéances préventives.
Ajouter un pays = une ligne dans `pays.py`. Les clients de pays différents restent étanches, avec chacun son émetteur et sa clé HMAC.

## Clés HMAC SAWALI (WhatsApp)
Schéma identique aux autres plateformes (auRor) : `X-Emetteur`, `X-Timestamp` (secondes), `X-Signature = HMAC-SHA256(clé, "<horodatage>.<corps brut>")`.
| Sens | Rôle de la clé du client |
|---|---|
| **Sortant** GeMAO → SAWALI (`POST {LILUVINE_WA_URL}`, corps `{"id","to":"+226…","message","source"}`, un nouvel essai sur 5xx, même `id`) | signe l'envoi (technicien prévenu à l'affectation, demandeur à la clôture) |
| **Entrant** SAWALI → GeMAO (`POST /api/webhooks/sawali`, corps `{"id","de","message"}` — à confirmer côté SAWALI) | vérifie la signature : émetteur connu, horodatage < 5 min, comparaison en temps constant, rejeu de `id` ignoré |

- La clé (256 bits) n'est **montrée qu'une fois** à la création / rotation ; en base elle est **chiffrée** (Fernet, `CLE_MAITRE`) avec une empreinte de 8 caractères.
- Message WhatsApp entrant : `PANNE <code équipement> <description>` depuis le numéro d'un utilisateur du client crée une intervention et répond avec son numéro.

## Activer un nouveau client (ex. Alpha)
1. Super-admin → « Clients Et Clés HMAC » → créer le client (l'émetteur par défaut est `gemao-alpha`).
2. Noter la clé affichée ; dans SAWALI, déclarer l'émetteur `gemao-alpha` avec cette clé, et pointer son webhook vers `https://<api>/api/webhooks/sawali`.
3. Admin du client → « WhatsApp » → « Envoyer un essai » : le statut doit être « Envoyé ».

## Déploiement Render (un seul service)
`render.yaml` (Blueprint) : UN service `gemao` en Docker. Le `Dockerfile` compile le site (Node) puis l'API Python le sert elle-même (`backend/site_statique.py`) :
un seul emplacement dans l'espace de travail, un seul domaine, aucun réglage CORS.
Secrets à saisir : `MONGO_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `LILUVINE_WA_URL` (`JWT_SECRET` et `CLE_MAITRE` sont générés par Render).
**Conserver `CLE_MAITRE`** : sans elle, les clés HMAC enregistrées ne se déchiffrent plus (il faudrait les renouveler).

## Lancer en local
```
cd backend && pip install -r requirements-dev.txt && python -m pytest -q          # 20 tests, base en mémoire
MONGO_URL=mongomock:// ADMIN_EMAIL=root@test.bf ADMIN_PASSWORD=… uvicorn server:app --port 8000
cd frontend && npm install && npm run dev && npm test
```

## À confirmer côté SAWALI
Le protocole d'envoi est celui de la « Transmission WA Universelle » déjà utilisée par ZandGo (URL, corps, signature, nouvel essai).
Reste à confirmer : le **webhook entrant** (`/api/webhooks/sawali`, corps `{"id","de","message"}`) et l'enregistrement d'un émetteur par client (`gemao-<code>`) dans SAWALI.

## Règles du propriétaire appliquées
Voir `CLAUDE.md` : version/lot (`backend/lot.py`), nouveautés (`backend/nouveautes.py`), présence SAWALI, mesure des appels lents,
envois externes en arrière-plan, tableaux (tri, survol, sélection, défilement), modale dimensionnée, œil sur les mots de passe, etc.
