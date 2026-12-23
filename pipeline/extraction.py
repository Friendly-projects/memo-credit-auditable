"""Extracteur : lit les chiffres balisés (iXBRL) du document officiel et les range dans le schéma pivot.

Aucun modèle de langage. La valeur vient du texte affiché dans le document, de l'échelle et du signe
déclarés par la société ; l'identifiant de la balise sert ensuite à surligner exactement ce chiffre.
"""
from __future__ import annotations

import datetime as dt
import json
import re
import zipfile
from decimal import Decimal, InvalidOperation
from pathlib import Path

from lxml import etree

RACINE = Path(__file__).resolve().parent.parent


def lire(chemin: str) -> dict:
    return json.loads((RACINE / chemin).read_text("utf8"))


# Un dossier par métier et un dossier par société : en ajouter un suffit, rien n'est à déclarer ailleurs.
METIERS = {p.parent.name: lire(f"metiers/{p.parent.name}/postes.json")["postes"] for p in (RACINE / "metiers").glob("*/postes.json")}
SOCIETES = sorted((json.loads(p.read_text("utf8")) for p in (RACINE / "societes").glob("*/societe.json")), key=lambda s: s["ordre"])

TERME = re.compile(r"([+-]?)([A-Za-z0-9]+)(\??)")


def analyser_regle(regle: str) -> list[tuple[int, str, bool]]:
    """'A +B? -C' -> [(1, 'A', False), (1, 'B', True), (-1, 'C', False)]"""
    termes = []
    for mot in regle.split():
        m = TERME.fullmatch(mot)
        if not m:
            raise ValueError(f"Terme illisible dans la règle : {mot!r}")
        termes.append((-1 if m[1] == "-" else 1, m[2], bool(m[3])))
    return termes


# Un exercice est couvert quand son bilan et ses revenus le sont. Chaque métier a sa balise de revenus : ventes, PNB, loyers.
REVENUS = {nom for postes in METIERS.values() for p in postes if p["id"] == "ca" for regle in p["regles"] for _, nom, _ in analyser_regle(regle)}


def relire_nombre(texte: str, format_: str | None, echelle: str | None, signe: str | None) -> Decimal | None:
    """Convertit le texte affiché en valeur, selon les règles de transformation iXBRL. None si illisible."""
    fmt = (format_ or "").split(":")[-1].replace("-", "").lower()
    t = re.sub(r"[\s\u00a0\u202f\u2009']", "", texte)
    if fmt in ("fixedzero", "zerodash", "numdash"):
        return Decimal(0)
    if "commadecimal" in fmt:
        t = t.replace(".", "").replace(",", ".")
    else:  # num-dot-decimal, ou aucun format
        t = t.replace(",", "")
    if not re.fullmatch(r"\d+(\.\d+)?|\.\d+", t):
        return None
    try:
        v = Decimal(t).scaleb(int(echelle or 0))
    except InvalidOperation:
        return None
    return -v if signe == "-" else v


def lire_document(paquet: Path) -> tuple[str, bytes]:
    """Le rapport XHTML contenu dans un paquet ESEF (zip), ou le XHTML lui-même s'il a été diffusé nu."""
    if zipfile.is_zipfile(paquet):
        with zipfile.ZipFile(paquet) as z:
            noms = [n for n in z.namelist() if re.search(r"\.x?html?$", n, re.I) and "META-INF" not in n]
            nom = max(noms, key=lambda n: z.getinfo(n).file_size)
            return nom.rsplit("/", 1)[-1], z.read(nom)
    brut = paquet.read_bytes()
    if brut[:2] == b"PK" or b"</html>" not in brut[-400:].lower():
        raise ValueError(f"{paquet.name} : fichier incomplet, à télécharger de nouveau")
    return paquet.stem + ".xhtml", brut


def _local(el) -> str:
    return el.tag.rsplit("}", 1)[-1] if isinstance(el.tag, str) else ""


class Depot:
    """Un dépôt annuel : ses faits monétaires sans axe d'analyse, indexés par concept et date de clôture."""

    def __init__(self, xhtml: bytes):
        racine = etree.fromstring(xhtml, etree.XMLParser(huge_tree=True, recover=False, resolve_entities=False, no_network=True))
        contextes, unites = {}, {}
        for el in racine.iter("{http://www.xbrl.org/2003/instance}context"):
            infos = {"axes": False}
            for sous in el.iter():
                nom = _local(sous)
                if nom in ("explicitMember", "typedMember"):
                    infos["axes"] = True
                elif nom in ("startDate", "endDate", "instant"):
                    infos[nom] = (sous.text or "").strip()[:10]
            contextes[el.get("id")] = infos
        for el in racine.iter("{http://www.xbrl.org/2003/instance}unit"):
            mesures = [(m.text or "").strip() for m in el.iter("{http://www.xbrl.org/2003/instance}measure")]
            unites[el.get("id")] = mesures

        self.faits: dict[tuple[str, str], list[dict]] = {}
        self.illisibles: list[dict] = []
        for el in racine.iter():
            if _local(el) != "nonFraction" or el.get("{http://www.w3.org/2001/XMLSchema-instance}nil") == "true":
                continue
            ctx = contextes.get(el.get("contextRef"))
            if not ctx or ctx["axes"] or [u.split(":")[-1] for u in unites.get(el.get("unitRef"), [])] != ["EUR"]:
                continue
            cloture = ctx.get("instant") or ctx.get("endDate")
            if ctx.get("startDate"):
                jours = (dt.date.fromisoformat(cloture) - dt.date.fromisoformat(ctx["startDate"])).days
                if not 350 <= jours <= 380:
                    continue
            texte = "".join(el.itertext()).strip()
            valeur = relire_nombre(texte, el.get("format"), el.get("scale"), el.get("sign"))
            fait = {"fact_id": el.get("id"), "concept": el.get("name"), "valeur": valeur, "texte": texte,
                    "echelle": int(el.get("scale") or 0), "format": el.get("format"), "signe_ix": el.get("sign")}
            if valeur is None or not fait["fact_id"]:
                self.illisibles.append(fait)
                continue
            self.faits.setdefault((el.get("name").split(":")[-1], cloture), []).append(fait)
        bilans = {d for (n, d) in self.faits if n == "Assets"}
        revenus = {d for (n, d) in self.faits if n in REVENUS}
        self.clotures = sorted(bilans & revenus)

    def poste(self, regles: list[str], cloture: str) -> list[dict] | None:
        """Les lignes signées qui composent un poste, ou None si aucune règle ne s'applique."""
        for regle in regles:
            lignes, complet = [], True
            for signe, nom, facultatif in analyser_regle(regle):
                faits = self.faits.get((nom, cloture))
                if faits:
                    ref = faits[0]
                    lignes.append({**ref, "signe": signe, "occurrences": [f["fact_id"] for f in faits if f["valeur"] == ref["valeur"]],
                                   "divergences": [str(f["valeur"]) for f in faits if f["valeur"] != ref["valeur"]]})
                elif not facultatif:
                    complet = False
                    break
            if complet and lignes:
                return lignes
        return None


def regles_du_poste(poste: dict, societe: dict) -> list[str]:
    propre = societe.get("regles", {}).get(poste["id"])
    return propre.split(" || ") if propre else poste["regles"]


def total(lignes: list[dict]) -> Decimal:
    return sum((l["signe"] * l["valeur"] for l in lignes), Decimal(0))
