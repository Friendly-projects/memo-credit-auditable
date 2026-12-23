"""Collecteur : documents officiels, registre des entreprises et annonces légales. Sources publiques, sans clé."""
from __future__ import annotations

import datetime as dt
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

from .extraction import RACINE, lire_document

CACHE = RACINE / ".cache"
REGISTRE = "https://recherche-entreprises.api.gouv.fr/search"
BODACC = "https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales/records"


def _ouvrir(url: str, delai: int):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "memo-credit-auditable/0.1"}), timeout=delai)


def lire_json(url: str, **params) -> dict:
    if params:
        url += "?" + urllib.parse.urlencode(params)
    for essai in range(3):
        try:
            with _ouvrir(url, 30) as r:
                return json.load(r)
        except Exception:
            if essai == 2:
                raise
            time.sleep(2 * (essai + 1))
    raise AssertionError


def depot(slug: str, rang: int, url: str) -> Path:
    """Télécharge un document une seule fois. Un fichier incomplet est refusé, jamais analysé."""
    cible = CACHE / "depots" / f"{slug}_{rang}.zip"
    if not cible.exists():
        cible.parent.mkdir(parents=True, exist_ok=True)
        partiel = cible.with_suffix(".partiel")
        with _ouvrir(url, 120) as r, partiel.open("wb") as f:
            while bloc := r.read(1 << 20):
                f.write(bloc)
        lire_document(partiel)
        partiel.replace(cible)
    return cible


def identite(siren: str) -> dict:
    trouves = [r for r in lire_json(REGISTRE, q=siren)["results"] if r["siren"] == siren]
    if not trouves:
        raise LookupError(f"SIREN {siren} absent du registre")
    r = trouves[0]
    siege = r.get("siege") or {}
    mandats = [
        {"nom": " ".join(x for x in ((d.get("prenoms") or "").split(" ")[0].title(), (d.get("nom") or d.get("denomination") or "").title()) if x),
         "qualite": d.get("qualite")}
        for d in r.get("dirigeants") or []
        if any(m in (d.get("qualite") or "").lower() for m in ("président", "directeur général", "gérant"))
        and "administrateur" not in (d.get("qualite") or "").lower().split(" ")[:1]
    ]
    return {
        "siren": siren, "denomination": r.get("nom_raison_sociale") or r.get("nom_complet"), "naf": r.get("activite_principale"),
        "categorie": r.get("categorie_entreprise"), "creation": r.get("date_creation"), "active": r.get("etat_administratif") == "A",
        "adresse": siege.get("adresse"), "dirigeants": mandats[:5],
        # Le registre note 0 quand le montant manque : un zéro n'est donc pas repris.
        "finances": {a: {k: v for k, v in f.items() if v} for a, f in (r.get("finances") or {}).items()},
        "source": f"{REGISTRE}?q={siren}",
    }


def _citee(annonce: dict, siren: str) -> bool:
    """Une annonce porte aussi le SIREN des créanciers et des mandataires. La société visée est la première personne nommée."""
    lu = annonce.get("listepersonnes")
    lu = json.loads(lu) if isinstance(lu, str) else (lu or {})
    personnes = lu.get("personne") or []
    if isinstance(personnes, dict):
        return False
    if len(personnes) < 2:
        return False
    numero = ((personnes[0].get("numeroImmatriculation") or {}).get("numeroIdentification") or "").replace(" ", "")
    return numero != siren


def procedures(siren: str) -> list[dict]:
    d = lire_json(BODACC, where=f'registre="{siren}" and familleavis="collective"', order_by="dateparution desc", limit=10)
    res = []
    for r in d.get("results", []):
        jugement = json.loads(r["jugement"]) if isinstance(r.get("jugement"), str) else (r.get("jugement") or {})
        res.append({"id": r["id"], "date": r["dateparution"], "nature": jugement.get("nature") or r.get("familleavis_lib"),
                    "tribunal": r.get("tribunal"), "url": f"https://www.bodacc.fr/pages/annonces-commerciales-detail/?q.id=id:{r['id']}",
                    **({"citee": True} if _citee(r, siren) else {})})
    return res


def aujourdhui() -> str:
    return dt.date.today().isoformat()
