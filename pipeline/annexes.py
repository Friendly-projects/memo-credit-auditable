"""Annexes : relit dans le document officiel les passages recensés dans societes/<société>/annexes.json.

La configuration dit où regarder ; la valeur, elle, est toujours relue dans le document. Un passage introuvable,
un nombre illisible ou un constat qui cite un nombre absent de son passage arrête la construction.
"""
from __future__ import annotations

import json
import re
from decimal import Decimal

from .extraction import RACINE, SOCIETES

ANNEXES = {s["slug"]: json.loads((RACINE / f"societes/{s['slug']}/annexes.json").read_text("utf8")) for s in SOCIETES}
UNITES = ("pct", "fois", "annees", "nombre")
CROCHET = re.compile(r"\[([^\]]+)\]")


def lire_nombre(texte: str) -> Decimal:
    """'1 234,5' -> 1234.5 ; '-0,26' -> -0.26 ; '4.5' -> 4.5"""
    t = re.sub(r"[\s\u00a0\u202f\u2009]", "", texte).replace("−", "-").replace(",", ".")
    if not re.fullmatch(r"-?\d+(\.\d+)?", t):
        raise ValueError(f"Nombre illisible dans une annexe : {texte!r}")
    return Decimal(t)


def nombres(texte: str, anglais: bool = False) -> set[str]:
    """Les nombres d'un texte, sans séparateur de milliers ni signe, pour comparer un constat à son passage."""
    t = re.sub(r"\{\{[^}]*\}\}", "", texte)
    # « S&P » et « B2 », « Aa1 », « 1L » sont des notations ou des rangs, comparés tels quels ailleurs.
    if anglais:
        t = re.sub(r"(?<=\d),(?=\d{3}(?!\d))", "", t)
    else:
        t = re.sub(r"(?<=\d)[ \u00a0\u202f](?=\d{3}(?!\d))", "", t).replace(",", ".")
    return {n.rstrip(".") for n in re.findall(r"\d+(?:\.\d+)?", t)}


def verifier_constat(c: dict) -> list[str]:
    permis = set().union(*(nombres(p) for p in c["passages"]))
    return [f"{c['id']} ({langue}) : {n} absent du passage cité" for langue in ("fr", "en") for n in sorted(nombres(c[langue], langue == "en") - permis)]


def decouper(passage: str) -> tuple[str, list[tuple[int, int, str, str]]]:
    """Passage à crochets -> texte sans crochets ni espaces, et pour chaque crochet (début, fin, texte, intitulé de ligne)."""
    brut, zones, fin = "", [], 0
    for m in CROCHET.finditer(passage):
        brut += re.sub(r"\s", "", passage[fin:m.start()])
        zones.append((len(brut), len(brut) + len(re.sub(r"\s", "", m[1])), m[1], _intitule(passage[:m.start()])))
        brut += re.sub(r"\s", "", m[1])
        fin = m.end()
    return brut + re.sub(r"\s", "", passage[fin:]), zones


def _intitule(avant: str) -> str:
    """Le dernier groupe de mots avant le nombre : c'est l'intitulé de la ligne du tableau."""
    propre = CROCHET.sub(" ", avant)
    mots = re.findall(r"[^\d()%+*⁽⁾¹²]*[A-Za-zÀ-ÿ]{3}[^\d()%+*⁽⁾¹²]*", propre)
    return re.sub(r"\s+", " ", mots[-1]).strip(" -:;,.•")[-90:] if mots else ""


def demandes(slug: str) -> dict[str, dict]:
    """nom -> passage à localiser. Les noms commencent par 'm' (montant) ou 'c' (constat)."""
    a, res = ANNEXES[slug], {}
    for i, m in enumerate(a["montants"]):
        texte, zones = decouper(m["passage"])
        if len(zones) != len(m["vers"]):
            raise ValueError(f"{slug} : {len(zones)} crochets pour {len(m['vers'])} postes dans {m['passage'][:60]!r}")
        res[f"m{i}"] = {"texte": texte, "zones": [z[:2] for z in zones]}
    for c in a["constats"]:
        fautes = verifier_constat(c)
        if fautes:
            raise ValueError(f"{slug} : {fautes}")
        for k, p in enumerate(c["passages"]):
            texte = re.sub(r"\s", "", p)
            res[f"c{c['id']}#{k}"] = {"texte": texte, "zones": [(0, len(texte))]}
    return res


def montants(slug: str, clotures: list[str], document: str, positions: dict) -> list[dict]:
    a, res = ANNEXES[slug], {}
    for i, m in enumerate(a["montants"]):
        _, zones = decouper(m["passage"])
        for k, (vers, (_, _, texte, intitule)) in enumerate(zip(m["vers"], zones)):
            poste, _, decalage = vers.partition("@")
            cloture = clotures[-1 + int(decalage or 0)]
            pos = positions[f"m{i}"][k]
            if lire_nombre(pos["texte"]) != lire_nombre(texte):
                raise ValueError(f"{slug} : {pos['texte']!r} relu à la place de {texte!r}")
            ident = f"{poste}_{cloture[:4]}"
            entree = res.setdefault(ident, {
                "id": ident, "poste": poste, "exercice": int(cloture[:4]), "cloture": cloture, "unite": m["unite"] if m.get("unite") in UNITES else "EUR",
                "perimetre": "consolidé", "valeur": Decimal(0), "statut": "ok", "source": {"type": "annexe", "document": document}, "lignes": []})
            valeur = lire_nombre(pos["texte"]).scaleb(m["echelle"])
            entree["valeur"] += valeur
            entree["lignes"].append({"concept": "", "signe": 1, "valeur": float(valeur), "libelle": intitule, "texte": texte, "page": pos["page"], "rect": pos["rects"][0], "echelle": m["echelle"]})
    for poste, raison in a.get("absents", {}).items():
        ident = f"{poste}_{clotures[-1][:4]}"
        if ident in res:
            raise ValueError(f"{slug} : {poste} est à la fois relevé et déclaré absent")
        res[ident] = {"id": ident, "poste": poste, "exercice": int(clotures[-1][:4]), "cloture": clotures[-1], "unite": "EUR", "perimetre": "consolidé", "valeur": None,
                      "statut": "indisponible", "raison": raison, "source": {"type": "annexe", "document": document}, "lignes": []}
    return [{**m, "valeur": None if m["valeur"] is None else float(m["valeur"])} for m in res.values()]


def fiche(slug: str, positions: dict) -> dict:
    a = ANNEXES[slug]
    return {
        **{k: a[k] for k in ("activite", "segments", "echeancier", "continuite") if k in a},
        "constats": [{"id": c["id"], "theme": c["theme"], "sens": c["sens"], "texte": {"fr": c["fr"], "en": c["en"]},
                      "extraits": [{"page": z["page"], "rects": z["rects"], "texte": re.sub(r"\s+", " ", p)} for k, p in enumerate(c["passages"]) for z in positions[f"c{c['id']}#{k}"]]}
                     for c in a["constats"]],
    }
