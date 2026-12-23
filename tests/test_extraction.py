"""Tests de l'extracteur. Les documents ci-dessous sont des cas synthétiques, nommés comme tels."""
import json
from decimal import Decimal

import pytest

from pipeline.annexes import decouper, lire_nombre, nombres
from pipeline.construire import nettoyer_libelles
from pipeline.collecte import _citee
from pipeline.extraction import METIERS, SOCIETES, Depot, analyser_regle, lire_document, regles_du_poste, relire_nombre, total
from pipeline.localisation import choisir_pages
from pipeline.secteurs import SECTEURS, absents, serrer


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
    for s in SOCIETES:
        postes = METIERS[s["metier"]]
        connus = {p["id"] for p in postes}
        assert set(s["regles"]) <= connus and len(s["depots"]) == 2
        for p in postes:
            for r in regles_du_poste(p, s):
                analyser_regle(r)


def test_libelles_coupes_repris_de_l_autre_exercice():
    m = [{"lignes": [{"libelle": "Chiff re d'aff aires"}]}, {"lignes": [{"libelle": "Chiffre d’affaires"}]}, {"lignes": [{"libelle": "Stocks"}, {"libelle": None}]}]
    nettoyer_libelles(m)
    assert [l["libelle"] for x in m for l in x["lignes"]] == ["Chiffre d’affaires", "Chiffre d’affaires", "Stocks", None]


@pytest.mark.parametrize("texte,attendu", [("1 234,5", "1234.5"), ("1\u00a0288", "1288"), ("4.5", "4.5"), ("-0,26", "-0.26")])
def test_lire_nombre_des_annexes(texte, attendu):
    assert lire_nombre(texte) == Decimal(attendu)


def test_un_nombre_du_constat_se_compare_dans_les_deux_langues():
    assert nombres("Covenant à 4,5x, 1 200 millions") == nombres("Covenant at 4.5x, 1,200 million", True)


def test_decouper_repere_les_crochets():
    texte, marques = decouper("Dettes financières [1 288] au total")
    assert "[" not in texte and len(marques) == 1
    debut, fin, valeur, _ = marques[0]
    assert texte[debut:fin] == valeur.replace(" ", "")


def test_un_nombre_sectoriel_doit_figurer_dans_ses_preuves():
    p = {"fr": "Le marché recule de 2,1 % en 2025.", "en": "The market fell 2.1% in 2025.", "preuves": [{"extrait": "dans le bâtiment (-2,1%)"}]}
    assert absents(p) == []
    assert absents({**p, "en": "The market fell 3.1% in 2025."}) == ["en : 3.1"]


def test_points_sectoriels_de_la_configuration():
    fichiers = sorted(SECTEURS.glob("*.json"))
    assert fichiers
    for s in (json.loads(f.read_text("utf8")) for f in fichiers):
        for p in s["points"]:
            assert absents(p) == [], (s["id"], p["theme"])


def test_serrer_ignore_espaces_et_apostrophes():
    assert serrer("l’excédent\u00a0brut\n5,1 %") == serrer("l'excédent brut 5,1%")


def test_une_annonce_vise_la_premiere_personne_nommee():
    """Cas synthétique : le SIREN d'un créancier figure aussi dans l'annonce, sans que la procédure le concerne."""
    def annonce(*sirens):
        p = [{"numeroImmatriculation": {"numeroIdentification": s}} for s in sirens]
        return {"listepersonnes": json.dumps({"personne": p if len(p) > 1 else p[0]})}
    assert _citee(annonce("111 111 111", "222 222 222"), "222222222")
    assert not _citee(annonce("222 222 222", "111 111 111"), "222222222")
    assert not _citee(annonce("222 222 222"), "222222222")
