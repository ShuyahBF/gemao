"""SITE SERVI PAR L'API (un seul service Render pour tout GeMAO : économise un emplacement et évite le CORS).

Le front compilé (dossier `dist`, copié dans l'image par le Dockerfile) est servi par FastAPI :
  - `/assets/...` : fichiers compilés ;
  - tout chemin hors `/api` : le fichier s'il existe, sinon `index.html` (le routeur React prend le relais) ;
  - un chemin `/api/...` inconnu reste une vraie erreur 404 JSON (jamais la page du site).
Si le dossier n'existe pas (développement : le site tourne avec Vite), rien n'est monté."""
from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles


def monter_site(app: FastAPI, dossier: str) -> bool:
    racine = Path(dossier or "")
    index = racine / "index.html"
    if not dossier or not index.is_file():
        return False
    if (racine / "assets").is_dir():
        app.mount("/assets", StaticFiles(directory=racine / "assets"), name="assets")

    @app.get("/{chemin:path}", include_in_schema=False)
    async def site(chemin: str):
        if chemin == "api" or chemin.startswith("api/"):
            raise HTTPException(404, "Route inconnue.")
        fichier = (racine / chemin).resolve()
        # Jamais de sortie du dossier du site (« ../ ») : sinon page d'accueil
        if chemin and racine.resolve() in fichier.parents and fichier.is_file():
            return FileResponse(fichier)
        return FileResponse(index)

    return True
