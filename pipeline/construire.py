"""Orchestrateur hors ligne : prépare le portefeuille d'exemple dans public/data. Usage : python -m pipeline.construire [slug...]"""
from __future__ import annotations

import concurrent.futures as cf
import hashlib
import json
import re
import shutil
import sys
import time
from pathlib import Path

from . import annexes, collecte
from .extraction import METIERS, RACINE, SOCIETES, Depot, lire_document, regles_du_poste, relire_nombre, total
from .localisation import localiser

SORTIE = RACINE / "public/data"
NON_BALISE = {"fr": "Poste non balisé séparément dans les états financiers du document officiel.", "en": "Item not separately tagged in the financial statements of the official document."}
SIGNE = {"fr": "Montant balisé avec un signe contraire à celui attendu dans ce document : non retenu.", "en": "Amount tagged with an unexpected sign in this document: not used."}
NON_RETROUVE = {"fr": "Chiffre extrait mais non retrouvé à l'identique sur la page affichée.", "en": "Figure extracted but not found identically on the displayed page."}


def nettoyer_libelles(montants: list[dict]) -> None:
    """Certains documents convertis depuis un PDF coupent les mots (« Chiff re d'aff aires »). Quand un autre exercice
    donne le même libellé, aux espaces près, avec moins d'espaces, c'est cette version qui est gardée."""
    lignes = [l for m in montants for l in m["lignes"] if l.get("libelle")]
    propres: dict[str, str] = {}
    for l in lignes:
        cle = re.sub(r"\s", "", l["libelle"]).lower().replace("\u2019", "'")
        if cle not in propres or len(l["libelle"]) < len(propres[cle]):
            propres[cle] = l["libelle"]
        l["_cle"] = cle
    for l in lignes:
        l["libelle"] = propres[l.pop("_cle")]


def construire(societe: dict) -> dict:
    debut = time.time()
    slug = societe["slug"]
    dossier = SORTIE / slug
    shutil.rmtree(dossier, ignore_errors=True)

    documents, depots = [], []
    for rang, url in zip((2, 1), societe["depots"]):  # du plus récent au plus ancien
        chemin = collecte.depot(slug, rang, url)
        nom, xhtml = lire_document(chemin)
        local = collecte.CACHE / "xhtml" / f"{slug}_{rang}.xhtml"
        local.parent.mkdir(parents=True, exist_ok=True)
        local.write_bytes(xhtml)
        d = Depot(xhtml)
        doc = {"id": f"deu-{d.clotures[-1][:4]}", "titre": f"Document d'enregistrement universel, exercice clos le {d.clotures[-1]}",
               "cloture": d.clotures[-1], "fichier": nom, "url": url, "empreinte": hashlib.sha256(xhtml).hexdigest(), "pages": []}
        documents.append(doc)
        depots.append((doc, d, local))

    # Chaque exercice est lu dans le document le plus récent qui le présente ; l'autre sert de recoupement.
    clotures = sorted({c for _, d, _ in depots for c in d.clotures})[-3:]
    montants, besoins = [], {doc["id"]: {} for doc in documents}
    for cloture in clotures:
        presents = [(doc, d) for doc, d, _ in depots if cloture in d.clotures]
        doc, d = presents[0]
        for poste in METIERS[societe["metier"]]:
            regles = regles_du_poste(poste, societe)
            ident = f"{poste['id']}_{cloture[:4]}"
            lignes = d.poste(regles, cloture)
            m = {"id": ident, "poste": poste["id"], "exercice": int(cloture[:4]), "cloture": cloture, "unite": "EUR", "perimetre": "consolidé"}
            absence = societe.get("absents", {}).get(poste["id"])
            if lignes is None or absence:
                m |= {"valeur": None, "statut": "indisponible", "raison": absence or NON_BALISE, "source": {"type": "ixbrl", "document": doc["id"]}, "lignes": []}
            elif poste.get("positif") and total(lignes) < 0:
                m |= {"valeur": None, "statut": "indisponible", "raison": SIGNE, "source": {"type": "ixbrl", "document": doc["id"]}, "lignes": []}
            else:
                m |= {"valeur": float(total(lignes)), "statut": "ok", "source": {"type": "ixbrl", "document": doc["id"]}, "lignes": []}
                for k, l in enumerate(lignes):
                    besoins[doc["id"]][f"{ident}#{k}"] = l["occurrences"]
                    m["lignes"].append({"concept": l["concept"], "signe": l["signe"], "valeur": float(l["valeur"]), "_l": l})
            for autre_doc, autre in presents[1:]:
                avant = autre.poste(regles, cloture)
                if avant is not None:
                    m["publie_avant"] = {"document": autre_doc["id"], "valeur": float(total(avant))}
            montants.append(m)

    notes = {}
    for doc, _, local in depots:
        recent = doc is documents[0]
        if not besoins[doc["id"]] and not recent:
            continue
        # Les annexes sont lues dans le document le plus récent.
        positions, extraits, doc["pages"] = localiser(local, besoins[doc["id"]], dossier, doc["id"], annexes.demandes(slug) if recent else None)
        if recent:
            notes = extraits
        for m in montants:
            if m["source"]["document"] != doc["id"]:
                continue
            for k, ligne in enumerate(m["lignes"]):
                l = ligne.pop("_l")
                pos = positions.get(f"{m['id']}#{k}")
                relu = relire_nombre(pos["texte"], l["format"], str(l["echelle"]), l["signe_ix"]) if pos else None
                if pos is None or relu != l["valeur"]:
                    m["statut"], m["raison"] = "a_revoir", NON_RETROUVE
                    ligne |= {"libelle": None, "texte": l["texte"]}
                    continue
                ligne |= {"libelle": pos["libelle"], "texte": pos["texte"], "page": pos["page"], "rect": pos["rect"], "balise": pos["fact_id"], "echelle": l["echelle"]}

    releves = annexes.montants(slug, clotures, documents[0]["id"], notes)
    fiche = {
        "version": 3, "slug": slug, "metier": societe["metier"], "nom": societe["nom"], "siren": societe["siren"], "lei": societe["lei"], "referentiel": "IFRS",
        "perimetre": "consolidé", "collecte": collecte.aujourdhui(), "clotures": clotures, "note": societe.get("note_depots"), "note_en": societe.get("note_depots_en"),
        "identite": collecte.identite(societe["siren"]), "procedures": collecte.procedures(societe["siren"]),
        "documents": documents, "montants": montants + releves, "annexes": annexes.fiche(slug, notes),
    }
    nettoyer_libelles(fiche["montants"])
    (SORTIE / f"{slug}.json").write_text(json.dumps(fiche, ensure_ascii=False, separators=(",", ":")), "utf8")
    ko = [m["id"] for m in montants if m["statut"] != "ok"]
    print(f"{slug:18} {len(montants) - len(ko)}/{len(montants)} montants localisés, {len(releves)} relevés d'annexe, {len(fiche['annexes']['constats'])} constats, {sum(len(d['pages']) for d in documents)} pages, {time.time() - debut:.0f}s {ko}", flush=True)
    return fiche


def main() -> int:
    voulus = [s for s in SOCIETES if len(sys.argv) == 1 or s["slug"] in sys.argv[1:]]
    SORTIE.mkdir(parents=True, exist_ok=True)
    echecs = 0
    with cf.ProcessPoolExecutor(3) as pool:
        taches = {pool.submit(construire, s): s["slug"] for s in voulus}
        for t in cf.as_completed(taches):
            if t.exception():
                echecs += 1
                print(f"{taches[t]:18} ÉCHEC : {t.exception()!r}"[:600], flush=True)
    presents = [s["slug"] for s in SOCIETES if (SORTIE / f"{s['slug']}.json").exists()]
    (SORTIE / "index.json").write_text(json.dumps(presents), "utf8")
    return 1 if echecs else 0


if __name__ == "__main__":
    raise SystemExit(main())
