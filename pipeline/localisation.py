"""Localisateur : retrouve chaque chiffre dans le document affiché, photographie la page et note le rectangle.

Le chiffre est retrouvé par l'identifiant de sa balise, pas par recherche de texte : il n'y a pas d'ambiguïté
entre deux montants identiques. Le texte est ensuite relu à l'écran et comparé à la valeur extraite.
"""
from __future__ import annotations

import io
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

LARGEUR = 1100

# Pour chaque identifiant : la page (plus grand ancêtre ayant la taille d'une page), le rectangle, le texte, le libellé.
JS_REPERER = r"""
(ids) => {
  const pages = new Map(), sorties = [];
  const pageDe = (el) => {
    let choix = null;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const r = p.getBoundingClientRect();
      if (r.width >= 350 && r.height >= 250 && r.height <= 2000) choix = p;
    }
    return choix;
  };
  const propre = (s) => s.replace(/[\s\u00a0\u202f]+/g, ' ').trim();
  const libelle = (el, page) => {
    const tr = el.closest('tr');
    if (tr) for (const td of tr.children) { const t = propre(td.textContent); if (/[A-Za-zÀ-ÿ]{3}/.test(t)) return t; }
    const c = el.getBoundingClientRect(), y = (c.top + c.bottom) / 2, morceaux = [];
    if (!page) return null;
    const w = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
    const zone = document.createRange();
    while (w.nextNode()) {
      const n = w.currentNode; if (!n.data.trim()) continue;
      zone.selectNodeContents(n);
      const r = zone.getBoundingClientRect();
      if (r.right <= c.left + 2 && r.top < y && r.bottom > y && r.height < 40) morceaux.push([r.left, n.data]);
    }
    const t = propre(morceaux.sort((a, b) => a[0] - b[0]).map(m => m[1]).join(' '));
    const m = t.match(/^.*?[A-Za-zÀ-ÿ]{3}[^\d]*/);
    return m ? m[0].replace(/[\s(–-]+$/, '') : null;
  };
  for (const id of ids) {
    const el = document.getElementById(id);
    if (!el) { sorties.push({ id, trouve: false }); continue; }
    const page = pageDe(el), r = el.getBoundingClientRect();
    if (!page || r.width < 1) { sorties.push({ id, trouve: false }); continue; }
    if (!pages.has(page)) {
      const soeurs = [...page.parentElement.children].filter(e => Math.abs(e.getBoundingClientRect().width - page.getBoundingClientRect().width) < 3);
      page.setAttribute('data-page-memo', String(pages.size));
      const q = page.getBoundingClientRect(), forme = q.height / q.width;
      const paginee = page.tagName !== 'TABLE' && soeurs.length > 20 && forme > 1.2 && forme < 1.6;
      pages.set(page, { cle: pages.size, rang: paginee ? soeurs.indexOf(page) + 1 : null, total: paginee ? soeurs.length : null });
    }
    sorties.push({ id, trouve: true, page: pages.get(page), texte: propre(el.textContent), libelle: libelle(el, page) });
  }
  return sorties;
}
"""

JS_MESURER = r"""
({ cle, ids }) => {
  const page = document.querySelector(`[data-page-memo="${cle}"]`);
  document.documentElement.style.scrollBehavior = document.body.style.scrollBehavior = 'auto';
  page.scrollIntoView({ block: 'start', behavior: 'instant' });
  window.scrollBy({ top: -90, behavior: 'instant' });
  const p = page.getBoundingClientRect();
  return { page: [p.left, p.top, p.width, p.height],
           rects: ids.map(id => { const r = document.getElementById(id).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }) };
}
"""


def choisir_pages(reperes: dict[str, dict], besoins: dict[str, list[str]]) -> dict[str, str]:
    """Un même montant figure parfois sur plusieurs pages : retient le plus petit nombre de pages qui les couvre tous."""
    restants, choix = dict(besoins), {}
    while restants:
        score: dict[int, int] = {}
        for ids in restants.values():
            for cle in {reperes[i]["page"]["cle"] for i in ids if reperes[i]["trouve"]}:
                score[cle] = score.get(cle, 0) + 1
        if not score:
            break
        meilleure = max(score, key=lambda c: (score[c], -c))
        for nom, ids in list(restants.items()):
            trouve = next((i for i in ids if reperes[i]["trouve"] and reperes[i]["page"]["cle"] == meilleure), None)
            if trouve:
                choix[nom] = trouve
                del restants[nom]
    return choix


def localiser(xhtml: Path, besoins: dict[str, list[str]], dossier: Path, prefixe: str) -> tuple[dict[str, dict], list[dict]]:
    """besoins : nom -> identifiants possibles. Renvoie nom -> position, et la liste des pages photographiées."""
    dossier.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        nav = pw.chromium.launch(channel="chrome")
        # Le document vient de l'extérieur : ni scripts, ni réseau.
        ctx = nav.new_context(viewport={"width": LARGEUR, "height": 1700}, device_scale_factor=1.6, java_script_enabled=False, offline=True)
        ongl = ctx.new_page()
        ongl.goto(xhtml.resolve().as_uri(), wait_until="load", timeout=90_000)
        tous = sorted({i for ids in besoins.values() for i in ids})
        reperes = {r["id"]: r for r in ongl.evaluate(JS_REPERER, tous)}
        choix = choisir_pages(reperes, besoins)
        positions, pages = {}, []
        for cle in sorted({reperes[i]["page"]["cle"] for i in choix.values()}):
            noms = [n for n, i in choix.items() if reperes[i]["page"]["cle"] == cle]
            m = ongl.evaluate(JS_MESURER, {"cle": cle, "ids": [choix[n] for n in noms]})
            info = reperes[choix[noms[0]]]["page"]
            if m["page"][3] + 140 > 1700:
                ongl.set_viewport_size({"width": LARGEUR, "height": int(m["page"][3]) + 200})
                m = ongl.evaluate(JS_MESURER, {"cle": cle, "ids": [choix[n] for n in noms]})
            x, y, l, h = m["page"]
            # Document continu : on garde un peu de contexte (titre, unité) au-dessus et autour du tableau.
            haut, bord = (0, 0) if info["rang"] else (80, 14)
            x0, y0 = max(x - bord, 0), max(y - haut, 0)
            l, h = min(x + l + bord, LARGEUR) - x0, y + h + bord - y0
            brut = ongl.screenshot(clip={"x": x0, "y": y0, "width": l, "height": h})
            pid = f"{prefixe}-{len(pages) + 1}"
            image = Image.open(io.BytesIO(brut)).convert("RGB")
            image.save(dossier / f"{pid}.webp", "WEBP", quality=72, method=6)
            pages.append({"id": pid, "rang": info["rang"], "total": info["total"], "largeur": image.width, "hauteur": image.height})
            for n, (rx, ry, rl, rh) in zip(noms, m["rects"]):
                r = reperes[choix[n]]
                positions[n] = {"fact_id": choix[n], "page": pid, "texte": r["texte"], "libelle": r["libelle"],
                                "rect": [round((rx - x0) / l, 5), round((ry - y0) / h, 5), round(rl / l, 5), round(rh / h, 5)]}
        nav.close()
    return positions, pages
