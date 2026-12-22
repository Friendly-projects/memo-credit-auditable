import { existsSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, test } from 'vitest';
import { Analyse, GRILLE, REGLES } from '../src/engine/analyse';
import { analyser, ecrire, evaluer, NonSignificatif } from '../src/engine/formule';
import { formater, lisible, nombre } from '../src/engine/format';
import { fixerLangue } from '../src/engine/langue';
import { PARTIES, rediger } from '../src/engine/redaction';
import { SECTEURS, secteurDe } from '../src/engine/secteurs';
import type { Dossier } from '../src/engine/types';
import { verifier } from '../src/engine/verificateur';

afterEach(() => fixerLangue('fr'));
const lire = (slug: string): Dossier => JSON.parse(readFileSync(`public/data/${slug}.json`, 'utf8'));
const SLUGS: string[] = JSON.parse(readFileSync('public/data/index.json', 'utf8'));

describe('formules', () => {
  const val: Record<string, number> = { a: 10, b: 4, c: -2 };
  const calc = (f: string) => evaluer(analyser(f), n => val[n.id]);
  test('priorités et parenthèses', () => {
    expect(calc('a - b - 1')).toBe(5);
    expect(calc('a - (b - 1)')).toBe(7);
    expect(calc('a / b * 2')).toBe(5);
    expect(calc('-c + a * b')).toBe(42);
    expect(calc('max(c, b)')).toBe(4);
  });
  test('la réécriture conserve le sens', () => {
    for (const f of ['a - (b - c)', 'a / (b * c)', '(a + b) / c', 'a - b + c']) expect(ecrire(analyser(f), n => n.id, 'excel')).toBe(f.replace(/ /g, ''));
  });
  test('dénominateur nul ou négatif : non significatif', () => {
    expect(() => calc('a / c')).toThrow(NonSignificatif);
    expect(() => calc('a / (b - 4)')).toThrow(NonSignificatif);
  });
  test('formule mal écrite refusée', () => { for (const f of ['a +', '(a', 'a b', 'a $ b']) expect(() => analyser(f)).toThrow(); });
  test('toutes les formules de configuration se lisent', () => {
    for (const i of GRILLE.indicateurs) if (i.formule) analyser(i.formule);
    for (const r of REGLES) analyser(r.mesure);
  });
  test('affichage français', () => { expect(nombre(-1234567.89, 1)).toBe('−1\u00a0234\u00a0567,9'); expect(nombre(-0.04, 1)).toBe('0,0'); });
  test('affichage anglais', () => {
    fixerLangue('en'); const M = { diviseur: 1e6, prefixe: 'M' as const, decimales: 1 };
    expect(nombre(-1234567.89, 1)).toBe('−1,234,567.9'); expect(formater(6134e6, 'montant', M, true)).toBe('€6,134.0m'); expect(formater(0.053, 'pct', M, true)).toBe('5.3%');
  });
});

// Calculs posés à la main à partir des montants lus sur les pages officielles (en millions d'euros).
describe('ratios de référence', () => {
  const cas: [string, string, number][] = [
    ['loreal', 'ebe_2025', (8891.9 + 1817.4) * 1e6],
    ['loreal', 'dette_nette_2025', (8069.7 + 1362.9 + 2048.9 + 434.5 - 9865.0) * 1e6],
    ['loreal', 'levier_2025', 2051.0 / 10709.3],
    ['loreal', 'autonomie_2025', 35003.8 / 61821.2],
    ['loreal', 'croissance_2025', 44052.0 / 43486.8 - 1],
    ['loreal', 'couv_interets_2025', 10709.3 / 365.8],
    ['thermador', 'ebe_2025', (59.445 + 8.634 + 3.145) * 1e6],
    ['thermador', 'bfr_2025', (175.814 + 83.717 - 59.889) * 1e6],
    ['thermador', 'bfr_jours_2025', (199.642 / 501.744) * 365],
    ['thermador', 'liquidite_2025', 367.592 / 110.331],
    ['thermador', 'fdr_2025', (406.5 + 51.174 - 200.414) * 1e6],
    ['atos', 'ebe_2025', (351 + 251 + 193) * 1e6],
    ['atos', 'levier_2025', (2263 + 315 + 22 + 162 - 1245) / 795],
    ['atos', 'dette_caf_2025', 2762 / 148],
    ['atos', 'marge_nette_2025', -1404 / 8001],
  ];
  test.each(cas)('%s %s', (slug, ref, attendu) => { expect(new Analyse(lire(slug)).resoudre(ref)!.valeur! / attendu).toBeCloseTo(1, 6); });
  test('Atos : rentabilité des capitaux propres négatifs non significative', () => {
    const v = new Analyse(lire('atos')).valeur('roe', 2025);
    expect(v.statut).toBe('non_significatif'); expect(v.raison).toContain('négatif');
  });
});

describe.each(SLUGS)('dossier %s', slug => {
  const d = lire(slug), a = new Analyse(d);
  test('trois exercices, total actif = total passif', () => {
    expect(a.exercices).toHaveLength(3);
    for (const ex of a.exercices) expect(a.valeur('total_actif', ex).valeur).toBe(a.valeur('total_passif', ex).valeur);
  });
  test('chaque montant mène à une page existante et à un rectangle dans la page, ou dit pourquoi il manque', () => {
    for (const m of d.montants) {
      if (m.valeur === null) { expect(m.raison).toBeTruthy(); continue; }
      const doc = d.documents.find(x => x.id === m.source.document)!;
      expect(m.lignes.reduce((s, l) => s + l.signe * l.valeur, 0)).toBeCloseTo(m.valeur, 0);
      for (const l of m.lignes) {
        expect(doc.pages.some(p => p.id === l.page)).toBe(true);
        expect(existsSync(`public/data/${slug}/${l.page}.webp`)).toBe(true);
        const [x, y, w, h] = l.rect!;
        expect(Math.min(x, y)).toBeGreaterThanOrEqual(0); expect(Math.max(x + w, y + h)).toBeLessThanOrEqual(1); expect(w * h).toBeGreaterThan(0);
      }
    }
  });
  test('chaque fait relevé mène à un extrait surligné', () => {
    expect(d.annexes!.constats.length).toBeGreaterThanOrEqual(3);
    for (const c of d.annexes!.constats) for (const e of c.extraits) {
      expect(existsSync(`public/data/${slug}/${e.page}.webp`)).toBe(true); expect(d.documents.some(x => x.pages.some(p => p.id === e.page))).toBe(true);
    }
  });
  test("le passage de l'EBE au flux libre tombe juste", () => {
    for (const ex of a.exercices) {
      const v = (id: string) => a.valeur(id, ex).valeur ?? 0; if (a.valeur('autres_flux', ex).valeur === null) continue;
      expect(v('ebe') - v('var_bfr') - v('impots_payes') - v('autres_flux') - v('capex') - v('interets_fin')).toBeCloseTo(v('flux_libre'), 0);
    }
  });
  test.each(['fr', 'en'] as const)('mémo complet en %s, aucun nombre sans provenance', l => {
    fixerLangue(l); const a = new Analyse(d);
    const sections = rediger(a);
    // Les ratios et leurs commentaires sont un tableau : la partie n'a pas de texte.
    expect(sections.map(s => s.id)).toEqual(PARTIES.filter(x => x !== 'ratios'));
    // Aucun reste de français dans le mémo anglais (les noms propres des secteurs sont traduits en configuration).
    if (l === 'en') expect(sections.map(s => s.titre + s.paragraphes.join(' ')).join(' ').replaceAll(d.nom, '')).not.toMatch(/ (le|les|du|est|avec|une?|sur) /);
    expect(sections.flatMap(s => verifier(s.paragraphes, a))).toEqual([]);
    for (const s of sections.filter(x => ['rentabilite', 'structure', 'flux', 'liquidite'].includes(x.id))) {
      const phrases = s.paragraphes.join(' ').split(/\.(?=\s|$)/).filter(x => x.trim()).length;
      expect(phrases).toBeGreaterThanOrEqual(3); expect(phrases).toBeLessThanOrEqual(14);
    }
  });
});

describe('vérificateur', () => {
  const a = new Analyse(lire('loreal'));
  test('refuse un nombre écrit en clair', () => expect(verifier(["Le CA atteint 44 052 M€."], a)).toHaveLength(1));
  test('refuse une référence inconnue ou sans valeur', () => { expect(verifier(['{{inconnu_2025}}'], a)).toHaveLength(1); expect(verifier(['{{croissance_2023}}'], a)).toHaveLength(1); });
  test('admet le nom de norme IFRS 16', () => expect(verifier(['Selon IFRS 16, {{ca_2025}}.'], a)).toEqual([]));
  test('un poste et une évolution ne se confondent jamais', () => {
    expect(a.resoudre('var_bfr_2025')!.unite).toBe('montant'); expect(a.resoudre('evol_ca_2025')!.unite).toBe('pct');
  });
});

describe('profil et corrections', () => {
  const profil = (s: string) => Object.fromEntries(new Analyse(lire(s)).profil().map(x => [x.id, x.niveau]));
  test('des situations contrastées donnent des profils contrastés', () => {
    expect(new Set(Object.values(profil('loreal')))).toEqual(new Set(['solide']));
    expect(profil('clariane')).toMatchObject({ rentabilite: 'solide', endettement: 'majeur' });
    expect(profil('elior')).toMatchObject({ endettement: 'vigilance', couverture: 'vigilance' });
    expect(profil('atos')).toMatchObject({ bilan: 'redhibitoire', liquidite: 'solide' });
  });
  test('le profil ne dépend pas de la langue', () => {
    for (const s of SLUGS) { const fr = profil(s); fixerLangue('en'); expect(profil(s)).toEqual(fr); fixerLangue('fr'); }
  });
  test('aucun avis favorable ou défavorable dans le mémo', () => {
    for (const l of ['fr', 'en'] as const) { fixerLangue(l); for (const s of SLUGS) expect(rediger(new Analyse(lire(s))).flatMap(x => x.paragraphes).join(' ')).not.toMatch(/avis (favorable|défavorable|réservé)|proposition d'avis|proposed opinion/i); }
  });
  test("l'incertitude sur la continuité d'exploitation figure dès la synthèse", () => {
    expect(rediger(new Analyse(lire('maisons-du-monde')))[0].paragraphes.join(' ')).toContain("continuité d'exploitation");
  });
  test("une incertitude de continuité d'exploitation est rédhibitoire", () => expect(new Analyse(lire('maisons-du-monde')).alertes()[0].niveau).toBe('redhibitoire'));
  test('opération envisagée : le levier après opération suit la saisie', () => {
    const a = new Analyse(lire('legrand'), {}, { objet: 'test synthétique', montant: 1e9, duree: 5, taux: 0.04, refinance: 4e8 }), v = (id: string) => a.valeur(id, a.dernier).valeur!;
    const ids = GRILLE.indicateurs.filter(i => i.theme === 'operation').map(i => i.id);
    expect(ids.map(i => a.valeur(i, a.dernier).valeur)).toContain((v('dette_nette') + 6e8) / v('ebe'));
    expect(rediger(a).flatMap(s => verifier(s.paragraphes, a))).toEqual([]);
  });
  test("une correction se propage aux ratios et garde la valeur d'origine", () => {
    const d = lire('loreal'), avant = new Analyse(d), apres = new Analyse(d, { tresorerie_2025: 0 });
    const t = apres.valeur('tresorerie', 2025);
    expect(t.modifie).toBe(true); expect(t.origine).toBe(9865e6);
    expect(apres.valeur('levier', 2025).valeur!).toBeGreaterThan(avant.valeur('levier', 2025).valeur!);
    expect(apres.valeur('levier', 2025).modifie).toBe(true); expect(apres.valeur('autonomie', 2025).modifie).toBe(false);
  });
  test("le registre signale l'écart de périmètre du chiffre d'affaires de Maisons du Monde", () => {
    expect(new Analyse(lire('maisons-du-monde')).controles().some(c => c.statut === 'ecart' && c.libelle.includes('registre'))).toBe(true);
  });
});

test('le titre des documents suit la langue', () => {
  const s = "Document d'enregistrement universel, exercice clos le 2025-12-31";
  expect(lisible(s)).toContain('31/12/2025'); fixerLangue('en'); expect(lisible(s)).toBe('Universal registration document, year ended 31 December 2025');
});

describe('études sectorielles', () => {
  test("chaque société d'exemple a son secteur, avec les cinq thèmes", () => {
    for (const s of SLUGS) expect(secteurDe(lire(s))!.points.map(p => p.theme)).toEqual(['marche', 'concurrence', 'couts', 'risque', 'perspectives']);
  });
  test('un dossier en direct trouve son secteur par le code NAF, ou aucun', () => {
    const d = lire('vicat'), avec = (naf: string) => secteurDe({ ...d, slug: 'x', direct: true, identite: { ...d.identite, naf } })?.id;
    expect(avec('23.51Z')).toBe('ciment'); expect(avec('62.02A')).toBe('services_informatiques'); expect(avec('01.11Z')).toBeUndefined();
  });
  test.each(SECTEURS.map(s => [s.id, s] as const))('%s : textes dans les deux langues, preuves reliées à une étude datée', (_, s) => {
    const preuves = [...s.points.flatMap(p => p.preuves), ...(s.croissance ? [s.croissance] : [])];
    for (const p of preuves) { expect(s.etudes.some(e => e.id === p.etude)).toBe(true); expect(p.extrait.split(/\s+/).length).toBeLessThanOrEqual(14); }
    for (const e of s.etudes) { expect(e.date).toMatch(/^20\d\d-\d\d$/); expect(e.url).toMatch(/^https:/); expect(preuves.some(p => p.etude === e.id)).toBe(true); }
    for (const p of [...s.points, s.credit]) { expect(p.fr.length).toBeGreaterThan(80); expect(p.en).not.toMatch(/ (le|les|du|est|avec|une?|sur) /); }
    expect(s.credit.fr + s.credit.en).not.toMatch(/\d/);
  });
});
