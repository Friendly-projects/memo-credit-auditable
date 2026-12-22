"""Localisateur : retrouve chaque chiffre dans le document affiché, photographie la page et note le rectangle.

Un montant balisé est retrouvé par l'identifiant de sa balise : il n'y a pas d'ambiguïté entre deux montants
identiques. Un passage d'annexe est retrouvé par son texte exact, aux espaces près, assez long pour être sans
équivoque. Dans les deux cas le texte est relu à l'écran et comparé.
"""
from __future__ import annotations

import io
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

LARGEUR = 1100

JS_COMMUN = r"""
  const memo = window.__memo ||= { pages: new Map(), passages: {} };
  const pages = memo.pages;
  const propre = (s) => s.replace(/[\s\u00a0\u202f]+/g, ' ').trim();
  // La page est le plus grand ancêtre ayant la taille d'une page. À défaut (texte courant), le bloc de texte.
  const pageDe = (el, libre) => {
    let choix = null;
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      const r = p.getBoundingClientRect();
      if (r.width >= 350 && r.height >= 250 && r.height <= 2000) choix = p;
    }
    if (!choix && libre) for (let p = el; p && p !== document.body; p = p.parentElement) {
      const r = p.getBoundingClientRect();
      if (r.width >= 300 && r.height >= 8 && r.height < 250) choix = p;
    }
    return choix;
  };
  const infoPage = (page) => {
    if (!pages.has(page)) {
      const q = page.getBoundingClientRect(), forme = q.height / q.width;
      const soeurs = [...page.parentElement.children].filter(e => Math.abs(e.getBoundingClientRect().width - q.width) < 3);
      page.setAttribute('data-page-memo', String(pages.size));
      const paginee = page.tagName !== 'TABLE' && soeurs.length > 20 && forme > 1.2 && forme < 1.6;
      pages.set(page, { cle: pages.size, rang: paginee ? soeurs.indexOf(page) + 1 : null, total: paginee ? soeurs.length : null, libre: q.height < 250 });
    }
    return pages.get(page);
  };
"""

# Pour chaque identifiant : la page, le texte affiché et le libellé de la ligne.
JS_REPERER = "(ids) => {" + JS_COMMUN + r"""
  const sorties = [];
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
    const page = pageDe(el.parentElement, true), r = el.getBoundingClientRect();
    if (!page || r.width < 1) { sorties.push({ id, trouve: false }); continue; }
    sorties.push({ id, trouve: true, page: infoPage(page), texte: propre(el.textContent), libelle: libelle(el, page) });
  }
  return sorties;
}
"""

# Pour chaque passage : toutes ses occurrences visibles, avec le texte relu de chaque zone à surligner.
JS_PASSAGES = "(demandes) => {" + JS_COMMUN + r"""
  const noeuds = [], debuts = [];
  let tout = '', n = 0;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const morceaux = [];
  while (w.nextNode()) {
    if (/^(style|script)$/i.test(w.currentNode.parentElement.tagName)) continue;
    const serre = w.currentNode.data.replace(/\s/g, '');
    if (!serre) continue;
    noeuds.push(w.currentNode); debuts.push(n); morceaux.push(serre); n += serre.length;
  }
  tout = morceaux.join('');
  const situer = (pos) => {
    let a = 0, b = debuts.length - 1;
    while (a < b) { const m = (a + b + 1) >> 1; if (debuts[m] <= pos) a = m; else b = m - 1; }
    let reste = pos - debuts[a], i = 0;
    const s = noeuds[a].data;
    for (; ; i++) if (!/\s/.test(s[i]) && reste-- === 0) return [noeuds[a], i];
  };
  const sorties = [];
  for (const [nom, { texte, zones }] of Object.entries(demandes)) {
    let k = 0;
    for (let p = tout.indexOf(texte); p >= 0 && k < 8; p = tout.indexOf(texte, p + 1), k++) {
      const plages = zones.map(([a, b]) => {
        const z = document.createRange(), d = situer(p + a), f = situer(p + b - 1);
        z.setStart(d[0], d[1]); z.setEnd(f[0], f[1] + 1);
        return z;
      });
      const page = pageDe(plages[0].startContainer.parentElement, true), id = `passage:${nom}:${k}`;
      if (!page || plages.some(z => z.getBoundingClientRect().width < 1)) { sorties.push({ id, nom, trouve: false }); continue; }
      memo.passages[id] = plages;
      sorties.push({ id, nom, trouve: true, page: infoPage(page), textes: plages.map(z => propre(z.toString())) });
    }
  }
  return sorties;
}
"""

JS_MESURER = r"""
({ cle, ids }) => {
  const page = document.querySelector(`[data-page-memo="${cle}"]`);
  document.documentElement.style.scrollBehavior = document.body.style.scrollBehavior = 'auto';
  page.scrollIntoView({ block: 'start', behavior: 'instant' });
  window.scrollBy({ top: page.getBoundingClientRect().height < 250 ? -420 : -90, behavior: 'instant' });
  const p = page.getBoundingClientRect(), boite = (r) => [r.left, r.top, r.width, r.height];
  // Un passage occupe plusieurs lignes : un rectangle par ligne.
  const lignes = (plage) => {
    const res = [];
    const petits = [...plage.getClientRects()].filter(r => r.width > .5 && r.height > 2 && r.height < 60 && (p.height < 250 || (r.top > p.top - 2 && r.bottom < p.bottom + 2)));
    for (const r of petits.sort((a, b) => a.top - b.top || a.left - b.left)) {
      const l = res.find(q => Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > .5 * Math.min(q.bottom - q.top, r.height));
      if (l) { l.left = Math.min(l.left, r.left); l.right = Math.max(l.right, r.right); l.top = Math.min(l.top, r.top); l.bottom = Math.max(l.bottom, r.bottom); }
      else res.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    }
    return res.map(l => [l.left, l.top, l.right - l.left, l.bottom - l.top]);
  };
  return { page: boite(p), rects: ids.map(id => id.startsWith('passage:') ? window.__memo.passages[id].map(lignes) : [[boite(document.getElementById(id).getBoundingClientRect())]]) };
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


def localiser(xhtml: Path, besoins: dict[str, list[str]], dossier: Path, prefixe: str, passages: dict[str, dict] | None = None) -> tuple[dict, dict, list[dict]]:
    """besoins : nom -> identifiants de balises possibles ; passages : nom -> texte exact et zones à surligner.

    Renvoie les positions des montants, celles des passages (une entrée par zone) et les pages photographiées."""
    dossier.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        nav = pw.chromium.launch(channel="chrome")
        # Le document vient de l'extérieur : ni scripts, ni réseau.
        ctx = nav.new_context(viewport={"width": LARGEUR, "height": 1700}, device_scale_factor=1.6, java_script_enabled=False, offline=True)
        ongl = ctx.new_page()
        ongl.goto(xhtml.resolve().as_uri(), wait_until="load", timeout=90_000)
        tous = sorted({i for ids in besoins.values() for i in ids})
        reperes = {r["id"]: r for r in ongl.evaluate(JS_REPERER, tous)}
        demandes = dict(besoins)
        for r in ongl.evaluate(JS_PASSAGES, passages) if passages else []:
            reperes[r["id"]] = r
            demandes.setdefault(f"passage {r['nom']}", []).append(r["id"])
        absents = [n for n in passages or {} if not any(reperes[i]["trouve"] for i in demandes.get(f"passage {n}", []))]
        if absents:
            raise ValueError(f"{prefixe} : passages d'annexe introuvables : {absents}")
        choix = choisir_pages(reperes, demandes)
        positions, extraits, pages = {}, {}, []
        for cle in sorted({reperes[i]["page"]["cle"] for i in choix.values()}):
            noms = [n for n, i in choix.items() if reperes[i]["page"]["cle"] == cle]
            demande = {"cle": cle, "ids": [choix[n] for n in noms]}
            m = ongl.evaluate(JS_MESURER, demande)
            info = reperes[choix[noms[0]]]["page"]
            if m["page"][3] + 140 > 1700:
                ongl.set_viewport_size({"width": LARGEUR, "height": int(m["page"][3]) + 200})
                m = ongl.evaluate(JS_MESURER, demande)
            x, y, l, h = m["page"]
            # Document continu : on garde un peu de contexte (titre, unité) autour du tableau, davantage autour d'un paragraphe seul.
            haut, bas, bord = (380, 380, 60) if info["libre"] else (0, 0, 0) if info["rang"] else (80, 14, 14)
            x0, y0 = max(x - bord, 0), max(y - haut, 0)
            l, h = min(x + l + bord, LARGEUR) - x0, y + h + bas - y0
            brut = ongl.screenshot(clip={"x": x0, "y": y0, "width": l, "height": h})
            pid = f"{prefixe}-{len(pages) + 1}"
            image = Image.open(io.BytesIO(brut)).convert("RGB")
            image.save(dossier / f"{pid}.webp", "WEBP", quality=72, method=6)
            pages.append({"id": pid, "rang": info["rang"], "total": info["total"], "largeur": image.width, "hauteur": image.height})
            relatif = lambda r: [round((r[0] - x0) / l, 5), round((r[1] - y0) / h, 5), round(r[2] / l, 5), round(r[3] / h, 5)]
            for n, zones in zip(noms, m["rects"]):
                r = reperes[choix[n]]
                if n.startswith("passage "):
                    if not all(zones):
                        raise ValueError(f"{prefixe} : passage coupé par un saut de page : {n}")
                    extraits[n[8:]] = [{"page": pid, "texte": t, "rects": [relatif(q) for q in z]} for t, z in zip(r["textes"], zones)]
                else:
                    positions[n] = {"fact_id": choix[n], "page": pid, "texte": r["texte"], "libelle": r["libelle"], "rect": relatif(zones[0][0])}
        nav.close()
    return positions, extraits, pages
