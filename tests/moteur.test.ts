import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, test } from 'vitest';
import { Analyse } from '../src/engine/analyse';
import { analyser, ecrire, evaluer, NonSignificatif } from '../src/engine/formule';
import { formater, lisible, nombre } from '../src/engine/format';
import { fixerLangue } from '../src/engine/langue';
import { metier, METIERS, metierPourNaf } from '../src/engine/metiers';
import { EXEMPLES_PROJET, PROJETS } from '../src/engine/projets';
import { partiesDe, rediger } from '../src/engine/redaction';
import { SECTEURS, secteurDe } from '../src/engine/secteurs';
import type { Dossier, Projet } from '../src/engine/types';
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
    for (const m of METIERS) { for (const i of m.grille.indicateurs) if (i.formule) analyser(i.formule); for (const r of m.signaux.regles) analyser(r.mesure); }
    for (const p of PROJETS) { for (const i of p.indicateurs) analyser(i.formule!); for (const r of p.regles) analyser(r.mesure); }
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
    ['bnp-paribas', 'rbe_2025', 19849e6],
    ['bnp-paribas', 'coef_exploitation_2025', (51223 - 19849) / 51223],
    ['bnp-paribas', 'roe_2025', 12858 / 132173],
    ['bnp-paribas', 'cout_risque_rel_2025', 3350 / 897358],
    ['bnp-paribas', 'credits_depots_2025', 897358 / 1075564],
    ['axa', 'dette_cp_2025', 15789 / (15789 + new Analyse(lire('axa')).valeur('capitaux_propres', 2025).valeur! / 1e6)],
    ['gecina', 'marge_ebe_2025', 587588 / 712614],
    ['nexity', 'marge_op_2025', 15038 / 2821010],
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
  test.runIf(a.metier.id === 'entreprise')("le passage de l'EBE au flux libre tombe juste", () => {
    for (const ex of a.exercices) {
      const v = (id: string) => a.valeur(id, ex).valeur ?? 0; if (a.valeur('autres_flux', ex).valeur === null) continue;
      expect(v('ebe') - v('var_bfr') - v('impots_payes') - v('autres_flux') - v('capex') - v('interets_fin')).toBeCloseTo(v('flux_libre'), 0);
    }
  });
  test.each(['fr', 'en'] as const)('mémo complet en %s, aucun nombre sans provenance', l => {
    fixerLangue(l); const a = new Analyse(d);
    const sections = rediger(a);
    // Les ratios et leurs commentaires sont un tableau : la partie n'a pas de texte.
    expect(sections.map(s => s.id)).toEqual(partiesDe(a).filter(x => x !== 'ratios'));
    // Aucun reste de français dans le mémo anglais (les noms propres des secteurs sont traduits en configuration).
    if (l === 'en') expect(sections.map(s => s.titre + s.paragraphes.join(' ')).join(' ').replaceAll(d.nom, '')).not.toMatch(/ (le|les|du|est|avec|une?|sur) /);
    expect(sections.flatMap(s => verifier(s.paragraphes, a))).toEqual([]);
    for (const s of sections.filter(x => a.metier.parties.some(p => p.id === x.id))) {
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

describe('métiers', () => {
  test('le code NAF choisit la grille', () => {
    for (const [naf, id] of [['64.19Z', 'banque'], ['65.12Z', 'assurance'], ['68.20B', 'fonciere'], ['41.10A', 'promotion'], ['70.10Z', 'entreprise'], ['64.20Z', 'entreprise'], [null, 'entreprise']] as const) expect(metierPourNaf(naf).id).toBe(id);
  });
  test('un métier connu ailleurs que dans son dossier est refusé', () => expect(() => metier('inconnu')).toThrow());
  test.each(METIERS.map(m => [m.id, m] as const))('%s : chaque identifiant cité par la configuration existe', (_, m) => {
    const existe = (id: string) => m.indicateurs.has(id) || m.postes.has(id), nu = (id: string) => id.replace(/^-/, '');
    const cites = [...m.grille.trajectoire, ...m.grille.ratios, ...m.portefeuille, ...m.saisie, ...m.signaux.indispensables, ...m.signaux.axes.map(x => x.cle), ...m.parties.flatMap(p => [...(p.traces ?? []), ...(p.cascade ?? []), ...(p.faits?.ids ?? []), ...p.tableaux.flatMap(x => x.ids ?? [])]), ...m.sensibilite.faits.ids, ...m.sensibilite.lignes.flatMap(([a, b]) => [a, ...['a', 'b', 'c'].map(c => `${b}_${c}`)])].map(nu);
    expect(cites.filter(id => !existe(id))).toEqual([]);
    const regles = m.signaux.regles.map(r => r.id); expect([...m.signaux.suivi, ...m.signaux.axes.flatMap(x => [...x.regles, x.force])].filter(r => !regles.includes(r))).toEqual([]);
    for (const i of m.grille.indicateurs) if (i.formule) for (const n of i.formule.match(/[a-z_]{2,}/g)!) if (!['max', 'min'].includes(n)) expect([i.id, n, existe(n)]).toEqual([i.id, n, true]);
  });
  test('une société sans compte public reçoit une fiche à compléter, dans chaque métier', () => {
    const d = lire('vicat');
    for (const m of METIERS) for (const l of ['fr', 'en'] as const) {
      fixerLangue(l);
      const vide: Dossier = { ...d, slug: 'x', metier: m.id, direct: true, vide: true, clotures: ['2024-12-31', '2025-12-31'], montants: [], documents: [], annexes: undefined, procedures: [] };
      const a = new Analyse(vide); expect(rediger(a).flatMap(s => verifier(s.paragraphes, a))).toEqual([]);
      const b = new Analyse(vide, Object.fromEntries(m.saisie.map(id => [`${id}_2025`, ['pct', 'fois'].includes(m.indicateurs.get(id)?.unite ?? '') ? 0.5 : 1e6]))); expect(rediger(b).flatMap(s => verifier(s.paragraphes, b))).toEqual([]);
    }
  });
});

// Montants synthétiques : ils ne décrivent aucun projet réel.
describe('projets', () => {
  const valeurs = (p: (typeof PROJETS)[number], echelle = 1e7) => Object.fromEntries(p.champs.map(c => [c.id, c.unite === 'montant' ? echelle : c.unite === 'annees' ? 7 : c.unite === 'pct' ? (c.id.includes('taux') ? 0.05 : 0.4) : 1]));
  const societe: Record<string, string> = { entreprise: 'thermador', banque: 'bnp-paribas', assurance: 'axa', fonciere: 'gecina', promotion: 'nexity' };
  test.each(PROJETS.map(p => [p.id, p] as const))('%s : identifiants connus, textes dans les deux langues, aucun nombre sans provenance', (_, p) => {
    const ids = new Set([...p.champs, ...p.indicateurs].map(x => x.id));
    for (const x of [...p.tableaux.flatMap(t => t.ids), ...p.avant_apres.flatMap(l => [l[1], l[2]]), ...p.covenants.map(c => c.ref ?? '')]) if (x.startsWith('op_')) expect([x, ids.has(x)]).toEqual([x, true]);
    for (const m of p.metiers) for (const l of ['fr', 'en'] as const) for (const requis of [true, false]) {
      fixerLangue(l);
      const v = valeurs(p), projet: Projet = { type: p.id, objet: '', valeurs: requis ? Object.fromEntries(Object.entries(v).filter(([k]) => p.champs.find(c => c.id === k)!.requis)) : v }, a = new Analyse(lire(societe[m]), {}, projet), s = rediger(a);
      expect(s[1].id).toBe('projet'); expect(s.flatMap(x => verifier(x.paragraphes, a))).toEqual([]);
      const textes = [s[1].paragraphes.join(' '), ...a.reglesProjet().map(r => a.preuve(r.regle)).filter(x => x !== null) as string[]];
      expect(textes.slice(1).flatMap(x => verifier([x], a))).toEqual([]);
      if (l === 'en') expect(textes.join(' ')).not.toMatch(/ (le|les|du|est|avec|une?|sur) /);
      for (const i of p.indicateurs) { const x = a.valeur(i.id, a.dernier); if (x.valeur !== null) expect([i.id, x.formule]).not.toEqual([i.id, expect.stringMatching(/[a-z]_[a-z]/)]); }
      expect(textes.join(' ')).not.toMatch(/avis (favorable|défavorable)|nous recommandons|we recommend/i);
    }
  });
  test("un type de projet qui ne convient pas au métier n'est pas calculé", () => {
    const a = new Analyse(lire('bnp-paribas'), {}, { type: 'lbo', objet: '', valeurs: {} }); expect(a.typeProjet).toBeUndefined(); expect(rediger(a).some(s => s.id === 'projet')).toBe(false);
  });
  test("exemple de LBO : montants recalculés à la main, présenté comme fictif", () => {
    const x = EXEMPLES_PROJET.find(e => e.cle === 'thermador~lbo')!, p = x.projet.valeurs, a = new Analyse(lire('thermador'), {}, x.projet), v = (id: string) => a.valeur(id, 2025).valeur!;
    expect(x.avertissement).toMatchObject({ fr: expect.stringContaining('fictif'), en: expect.stringContaining('Fictitious') });
    expect(v('op_emplois')).toBe(134e6); expect(v('op_ressources')).toBe(134e6);
    expect(v('op_service')).toBeCloseTo(70e6 / 7 + 70e6 * 0.05, 2);
    expect(v('op_dscr')).toBeCloseTo((20 - 3.5 - 2) / 13.5, 6);
    expect(v('op_dscr_b')).toBeCloseTo((16 - 5.5) / 13.5, 6);
    expect(v('op_dette_nette')).toBeCloseTo((40.182 + 11.477 - 96.963) * 1e6 + 70e6 + 10e6 + 54e6 + 10e6, 0);
    expect(v('op_levier')).toBeCloseTo((v('dette_nette') + 144e6) / (71.224e6 + 20e6), 6);
    expect(p.op_apport).toBeLessThan(v('tresorerie'));
  });
});

// Une source incomplète est le cas courant : le mémo doit se lire quel que soit ce qui manque.
describe('données incomplètes', () => {
  /** Suite pseudo-aléatoire fixe : les mêmes postes manquent à chaque passage. */
  const suite = (graine: number) => () => ((graine = (graine * 16807) % 2147483647) - 1) / 2147483646;
  const slugs = readdirSync('societes');
  test.each(slugs)('%s : aucune référence sans valeur, avec et sans projet', slug => {
    const d = lire(slug), m = d.metier ?? 'entreprise', manques = new Set<string>(), types = PROJETS.filter(p => p.metiers.includes(m));
    for (let i = 0; i < 24; i++) {
      const alea = suite(i * 7919 + 13), garde = 0.2 + 0.6 * alea(), choisis = new Set([...new Set(d.montants.map(x => x.poste))].filter(() => alea() < garde)), p = i % 3 && types.length ? types[i % types.length] : null;
      const troue: Dossier = { ...d, direct: i % 2 === 0, annexes: i % 4 === 0 ? undefined : d.annexes, montants: d.montants.filter(x => choisis.has(x.poste) && (alea() < 0.85 || x.exercice === 2025)) };
      fixerLangue(i % 5 ? 'fr' : 'en');
      const a = new Analyse(troue, {}, p && { type: p.id, objet: '', valeurs: Object.fromEntries(p.champs.filter(c => c.requis || alea() < 0.5).map(c => [c.id, c.unite === 'montant' ? 1e6 : c.unite === 'annees' ? 5 : 0.05])) });
      for (const s of rediger(a)) for (const e of verifier(s.paragraphes, a)) manques.add(`${s.id}, essai ${i} : ${e}`);
      for (const r of a.reglesProjet()) { const s = a.preuve(r.regle); if (s) for (const e of verifier([s], a)) manques.add(`${r.regle.id}, essai ${i} : ${e}`); }
    }
    expect([...manques]).toEqual([]);
  });
});
