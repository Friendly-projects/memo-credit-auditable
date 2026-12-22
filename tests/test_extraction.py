"""Tests de l'extracteur. Les documents ci-dessous sont des cas synthétiques, nommés comme tels."""
from decimal import Decimal

import pytest

from pipeline.construire import nettoyer_libelles
from pipeline.extraction import POSTES, SOCIETES, Depot, analyser_regle, lire_document, regles_du_poste, relire_nombre, total
from pipeline.localisation import choisir_pages


@pytest.mark.parametrize("texte,fmt,echelle,signe,attendu", [
    ("44\u00a0052,0", "ixt:num-comma-decimal", "6", None, "44052000000"),
    ("1.234,5", "ixt4:num-comma-decimal", "3", "-", "-1234500"),
    ("1,234.5", "ixt:num-dot-decimal", "3", None, "1234500"),
    ("–", "ixt:fixed-zero", "6", None, "0"),
    ("(12)", "ixt:num-dot-decimal", "6", None, None),
    ("n.c.", "ixt:num-comma-decimal", "6", None, None),
])
def test_relire_nombre(texte, fmt, echelle, signe, attendu):
    assert relire_nombre(texte, fmt, echelle, signe) == (None if attendu is None else Decimal(attendu))


SYNTHETIQUE = """<html xmlns="http://www.w3.org/1999/xhtml" xmlns:ix="http://www.xbrl.org/2013/inlineXBRL" xmlns:xbrli="http://www.xbrl.org/2003/instance" xmlns:xbrldi="http://xbrl.org/2006/xbrldi"><body>
<xbrli:context id="A"><xbrli:entity/><xbrli:period><xbrli:startDate>2025-01-01</xbrli:startDate><xbrli:endDate>2025-12-31</xbrli:endDate></xbrli:period></xbrli:context>
<xbrli:context id="S"><xbrli:entity/><xbrli:period><xbrli:startDate>2025-07-01</xbrli:startDate><xbrli:endDate>2025-12-31</xbrli:endDate></xbrli:period></xbrli:context>
<xbrli:context id="B"><xbrli:entity/><xbrli:period><xbrli:instant>2025-12-31</xbrli:instant></xbrli:period></xbrli:context>
<xbrli:context id="X"><xbrli:entity/><xbrli:period><xbrli:instant>2025-12-31</xbrli:instant></xbrli:period><xbrli:scenario><xbrldi:explicitMember>x</xbrldi:explicitMember></xbrli:scenario></xbrli:context>
<xbrli:unit id="E"><xbrli:measure>iso4217:EUR</xbrli:measure></xbrli:unit>
%s</body></html>"""


def fait(nom, ident, ctx, texte, extra=""):
    return f'<p><ix:nonFraction id="{ident}" name="ifrs-full:{nom}" contextRef="{ctx}" unitRef="E" scale="3" format="ixt:num-comma-decimal" {extra}>{texte}</ix:nonFraction></p>'


def depot(*faits):
    return Depot((SYNTHETIQUE % "".join(faits)).encode())


def test_lecture_ignore_axes_et_semestres():
    d = depot(fait("Revenue", "s", "S", "5"), fait("Revenue", "r", "A", "10"), fait("Assets", "x", "X", "1"), fait("Assets", "a", "B", "7"))
    assert d.clotures == ["2025-12-31"]
    assert [f["fact_id"] for f in d.faits[("Revenue", "2025-12-31")]] == ["r"]
    assert total(d.poste(["Assets"], "2025-12-31")) == 7000


def test_regles_signees_facultatives_et_repli():
    d = depot(fait("A", "a", "B", "10"), fait("B", "b", "B", "3"))
    assert analyser_regle("A +B? -C") == [(1, "A", False), (1, "B", True), (-1, "C", False)]
    assert total(d.poste(["A -B"], "2025-12-31")) == 7000
    assert total(d.poste(["A +Z?"], "2025-12-31")) == 10000
    assert total(d.poste(["Z", "B"], "2025-12-31")) == 3000
    assert d.poste(["A +Z"], "2025-12-31") is None  # une somme incomplète n'est jamais renvoyée


def test_document_tronque_refuse(tmp_path):
    f = tmp_path / "d.zip"
    f.write_bytes(b"PK\x03\x04 incomplet")
    with pytest.raises(ValueError, match="incomplet"):
        lire_document(f)


def test_moins_de_pages_possible():
    rep = {"a1": {"trouve": True, "page": {"cle": 0}}, "a2": {"trouve": True, "page": {"cle": 1}}, "b1": {"trouve": True, "page": {"cle": 1}}, "c": {"trouve": False}}
    assert choisir_pages(rep, {"a": ["a1", "a2"], "b": ["b1"], "c": ["c"]}) == {"a": "a2", "b": "b1"}


def test_configuration_lisible():
    connus = {p["id"] for p in POSTES}
    for s in SOCIETES:
        assert set(s["regles"]) <= connus and len(s["depots"]) == 2
        for p in POSTES:
            for r in regles_du_poste(p, s):
                analyser_regle(r)


def test_libelles_coupes_repris_de_l_autre_exercice():
    m = [{"lignes": [{"libelle": "Chiff re d'aff aires"}]}, {"lignes": [{"libelle": "Chiffre d’affaires"}]}, {"lignes": [{"libelle": "Stocks"}, {"libelle": None}]}]
    nettoyer_libelles(m)
    assert [l["libelle"] for x in m for l in x["lignes"]] == ["Chiffre d’affaires", "Chiffre d’affaires", "Stocks", None]
