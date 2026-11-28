"""CATALOGUE DES PAYS de GeMAO (plateforme multi-pays).

Chaque client appartient à UN pays, qui fixe : l'indicatif téléphonique (numéros WhatsApp), la devise (affichage des coûts),
le fuseau horaire (dates des échéances préventives). Liste finie = liste déroulante dans l'interface (règle 10).
Pour ajouter un pays : une ligne ici, rien d'autre."""
from __future__ import annotations

import re
from datetime import date, datetime
from typing import Optional
from zoneinfo import ZoneInfo

# code ISO : (nom, indicatif, code devise, symbole affiché, fuseau IANA)
_PAYS = {
    "BF": ("Burkina Faso", "226", "XOF", "FCFA", "Africa/Ouagadougou"),
    "CI": ("Côte d'Ivoire", "225", "XOF", "FCFA", "Africa/Abidjan"),
    "ML": ("Mali", "223", "XOF", "FCFA", "Africa/Bamako"),
    "SN": ("Sénégal", "221", "XOF", "FCFA", "Africa/Dakar"),
    "NE": ("Niger", "227", "XOF", "FCFA", "Africa/Niamey"),
    "TG": ("Togo", "228", "XOF", "FCFA", "Africa/Lome"),
    "BJ": ("Bénin", "229", "XOF", "FCFA", "Africa/Porto-Novo"),
    "GW": ("Guinée-Bissau", "245", "XOF", "FCFA", "Africa/Bissau"),
    "GN": ("Guinée", "224", "GNF", "GNF", "Africa/Conakry"),
    "CM": ("Cameroun", "237", "XAF", "FCFA", "Africa/Douala"),
    "GA": ("Gabon", "241", "XAF", "FCFA", "Africa/Libreville"),
    "CG": ("Congo", "242", "XAF", "FCFA", "Africa/Brazzaville"),
    "TD": ("Tchad", "235", "XAF", "FCFA", "Africa/Ndjamena"),
    "CF": ("Centrafrique", "236", "XAF", "FCFA", "Africa/Bangui"),
    "GQ": ("Guinée équatoriale", "240", "XAF", "FCFA", "Africa/Malabo"),
    "CD": ("RD Congo", "243", "CDF", "FC", "Africa/Kinshasa"),
    "MA": ("Maroc", "212", "MAD", "MAD", "Africa/Casablanca"),
    "DZ": ("Algérie", "213", "DZD", "DZD", "Africa/Algiers"),
    "TN": ("Tunisie", "216", "TND", "TND", "Africa/Tunis"),
    "GH": ("Ghana", "233", "GHS", "GHS", "Africa/Accra"),
    "NG": ("Nigeria", "234", "NGN", "NGN", "Africa/Lagos"),
    "FR": ("France", "33", "EUR", "€", "Europe/Paris"),
}
DEFAUT = "BF"


def liste() -> list:
    return [{"code": c, "nom": v[0], "indicatif": v[1], "devise": v[2], "symbole": v[3], "fuseau": v[4]}
            for c, v in sorted(_PAYS.items(), key=lambda kv: kv[1][0])]


def existe(code: Optional[str]) -> bool:
    return (code or "").upper() in _PAYS


def info(code: Optional[str]) -> dict:
    """Pays demandé, ou le pays par défaut si le code est absent/inconnu (anciens clients : jamais de plantage)."""
    c = (code or DEFAUT).upper()
    c = c if c in _PAYS else DEFAUT
    v = _PAYS[c]
    return {"code": c, "nom": v[0], "indicatif": v[1], "devise": v[2], "symbole": v[3], "fuseau": v[4]}


def normaliser_tel(tel: Optional[str], code_pays: Optional[str]) -> str:
    """Numéro en chiffres au format INTERNATIONAL (sans « + »), prêt pour WhatsApp.
      « +226 70 12 34 56 » ou « 00226… » -> international tel quel ;
      « 70 12 34 56 » (local) -> l'indicatif du pays du client est ajouté ;
      « 22670123456 » (indicatif déjà saisi, sans +) -> gardé tel quel.
    Aucun zéro de tête n'est retiré : certains pays (ex. Côte d'Ivoire) le font partie du numéro."""
    brut = (tel or "").strip()
    chiffres = re.sub(r"\D", "", brut)
    if not chiffres:
        return ""
    ind = info(code_pays)["indicatif"]
    if brut.startswith("+"):
        return chiffres
    if chiffres.startswith("00"):
        return chiffres[2:]
    if chiffres.startswith(ind) and len(chiffres) - len(ind) >= 8:
        return chiffres
    return ind + chiffres


def aujourdhui(code_pays: Optional[str]) -> date:
    """Date du jour DANS le fuseau du pays (échéances préventives justes même quand le serveur est en UTC)."""
    return datetime.now(ZoneInfo(info(code_pays)["fuseau"])).date()
