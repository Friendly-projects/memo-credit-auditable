"""Études sectorielles : relit dans chaque étude les fragments cités par secteurs/<secteur>.json.

    python -m pipeline.secteurs <dossier de travail> [secteur...]

Télécharge les études absentes du dossier, puis refuse un fragment introuvable à la page indiquée, ou un nombre écrit
dans un point sans figurer dans ses preuves. Les études ne sont jamais copiées dans le dépôt : seuls l'adresse, la page
et un court fragment y sont conservés.
"""
from __future__ import annotations

import html
import json
import re
import sys
import urllib.request
from pathlib import Path

from .annexes import nombres
from .extraction import RACINE

SECTEURS = RACINE / "secteurs"
MOTS_MAX = 14  # au-delà, ce n'est plus un repère mais une reproduction
ANNEES = {str(a) for a in range(2010, 2041)}


def serrer(texte: str) -> str:
    """Compare sans tenir compte des espaces, des césures ni de la forme des apostrophes."""
    return re.sub(r"[\s\u00ad\u200b\u2060\ufeff]", "", html.unescape(texte)).replace("’", "'").replace("ʼ", "'").replace("‑", "-")


def absents(point: dict) -> list[str]:
    """Nombres d'un point qui ne figurent dans aucune de ses preuves. Une année se lit aussi dans la date de l'étude."""
    permis = set()
    for p in point["preuves"]:
        # L'étude peut écrire à la française ou à l'anglaise, et serrer des colonnes de chiffres.
        permis |= nombres(p["extrait"]) | nombres(p["extrait"], True) | {x.replace(",", ".") for x in re.findall(r"\d+(?:[.,]\d+)?", p["extrait"])}
    # 110,000 milliers de tonnes s'écrit 110 millions.
    permis |= {str(int(n) // 1000) for n in permis if n.isdigit() and n.endswith("000")}
    return [f"{langue} : {n}" for langue in ("fr", "en") for n in sorted(nombres(point[langue], langue == "en") - permis - ANNEES)]


def pages(fichier: Path) -> list[str]:
    if fichier.suffix == ".pdf":
        import pymupdf  # nécessaire à cette seule vérification, pas à la construction du site
        return [serrer(p.get_text()) for p in pymupdf.open(fichier)]
    brut = fichier.read_text("utf8", errors="replace")
    return [serrer(re.sub(r"<[^>]+>", " ", re.sub(r"(?s)<(script|style)\b.*?</\1>", " ", brut)))]


def verifier(dossier: Path, seuls: list[str] | None = None) -> list[str]:
    erreurs, lues = [], {}
    for s in (json.loads(f.read_text("utf8")) for f in sorted(SECTEURS.glob("*.json")) if not seuls or f.stem in seuls):
        for e in s["etudes"]:
            f = dossier / e["fichier"]
            if not f.exists():
                requete = urllib.request.Request(e["url"], headers={"User-Agent": "Mozilla/5.0"})
                f.write_bytes(urllib.request.urlopen(requete, timeout=60).read())
            lues[e["id"]] = pages(f)
        # Une année peut se lire dans la date de l'étude ; tout autre nombre doit être dans une preuve.
        preuves = [(p["theme"], x) for p in s["points"] for x in p["preuves"]] + ([("croissance", s["croissance"])] if "croissance" in s else [])
        for theme, x in preuves:
            texte = lues[x["etude"]] if x["page"] is None else lues[x["etude"]][x["page"] - 1:x["page"]]
            if len(x["extrait"].split()) > MOTS_MAX:
                erreurs.append(f"{s['id']}, {theme} : fragment trop long")
            if not any(serrer(x["extrait"]) in t for t in texte):
                erreurs.append(f"{s['id']}, {theme} : fragment introuvable, {x['etude']} page {x['page']} : {x['extrait']}")
        erreurs += [f"{s['id']}, {p['theme']}, {a} absent des preuves" for p in s["points"] for a in absents(p)]
    return erreurs


if __name__ == "__main__":
    trouvees = verifier(Path(sys.argv[1]), sys.argv[2:])
    print("\n".join(trouvees) or "Tous les fragments et tous les nombres sont retrouvés dans les études.")
    sys.exit(bool(trouvees))
