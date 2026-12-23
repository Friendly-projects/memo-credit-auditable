import { readFileSync } from 'node:fs';
import ExcelJS from 'exceljs';
import { HyperFormula } from 'hyperformula';
import { expect, test } from 'vitest';
import { Analyse } from '../src/engine/analyse';
import { remplirClasseur } from '../src/engine/excel';
import { EXEMPLES_PROJET } from '../src/engine/projets';
import { fixerLangue } from '../src/engine/langue';
import type { Projet } from '../src/engine/types';

/** Rejoue le classeur dans un moteur de tableur indépendant : les résultats en cache d'ExcelJS ne sont pas utilisés. */
async function recalculer(slug: string, corrections = {}, projet: Projet | null = null) {
  const a = new Analyse(JSON.parse(readFileSync(`public/data/${slug}.json`, 'utf8')), corrections, projet);
  const ecrit = new ExcelJS.Workbook(); remplirClasseur(ecrit, a, 'https://exemple.test/');
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await ecrit.xlsx.writeBuffer());
  const feuilles: Record<string, any[][]> = {};
  wb.eachSheet(ws => {
    const lignes: any[][] = [];
    for (let r = 1; r <= ws.rowCount; r++) { const l: any[] = []; for (let c = 1; c <= 4; c++) { const v = ws.getRow(r).getCell(c).value as any; l.push(v?.formula ? '=' + v.formula : v?.text ?? v ?? null); } lignes.push(l); }
    feuilles[ws.name] = lignes;
  });
  const hf = HyperFormula.buildFromSheets(feuilles, { licenseKey: 'gpl-v3' });
  const lireLigne = (libelle: string) => { const r = feuilles['Synthèse'].findIndex(l => l[0] === libelle); return hf.getCellValue({ sheet: hf.getSheetId('Synthèse')!, row: r, col: 3 }); };
  return { a, hf, feuilles, lireLigne };
}

test.each(['loreal', 'thermador', 'atos'])('%s : Excel recalcule les mêmes ratios que le moteur', async slug => {
  const { a, lireLigne } = await recalculer(slug);
  for (const [libelle, id] of [['Dette nette / EBE (levier)', 'levier'], ['EBE / charges d\'intérêts', 'couv_interets'], ["BFR d'exploitation en jours de CA", 'bfr_jours'], ["Rentabilité des capitaux propres", 'roe']]) {
    const v = a.valeur(id, a.dernier);
    if (v.valeur === null) expect(lireLigne(libelle)).toBe('non significatif'); else expect(lireLigne(libelle)).toBeCloseTo(v.valeur, 8);
  }
});

test('changer une valeur dans Données met à jour la Synthèse', async () => {
  const { hf, feuilles, lireLigne } = await recalculer('loreal');
  const avant = lireLigne('Dette nette / EBE (levier)') as number;
  const row = feuilles['Données'].findIndex(l => l[0] === 'Trésorerie et équivalents' && l[1] === 2025);
  hf.setCellContents({ sheet: hf.getSheetId('Données')!, row, col: 2 }, 0);
  const apres = lireLigne('Dette nette / EBE (levier)') as number;
  expect(avant).toBeCloseTo(2051.0 / 10709.3, 6); expect(apres).toBeCloseTo(11916.0 / 10709.3, 6);
});

test("une correction de l'analyste passe dans Excel, avec la valeur d'origine", async () => {
  const { a, feuilles, lireLigne } = await recalculer('loreal', { tresorerie_2025: 0 });
  expect(lireLigne('Dette nette / EBE (levier)')).toBeCloseTo(a.valeur('levier', 2025).valeur!, 8);
  expect(feuilles['Données'].find(l => l[0] === 'Trésorerie et équivalents' && l[1] === 2025)![2]).toBe(0);
});

test('le classeur anglais est entièrement en anglais', () => {
  fixerLangue('en');
  const wb = new ExcelJS.Workbook(); remplirClasseur(wb, new Analyse(JSON.parse(readFileSync('public/data/elior.json', 'utf8'))), 'https://exemple.test/');
  fixerLangue('fr');
  expect(wb.worksheets.map(w => w.name)).toEqual(['Summary', 'Memo', 'Data', 'Balance sheet', 'Income statement', 'Cash flow', 'Segments and debt', 'Signals', 'Formulas']);
  expect(wb.getWorksheet('Summary')!.getColumn(1).values).toContain('Net debt / EBITDA (leverage)');
});

test.each([['bnp-paribas', null], ['axa', null], ['gecina', null], ['nexity', null], ['thermador', EXEMPLES_PROJET[0].projet]] as [string, Projet | null][])('%s : chaque formule du classeur redonne la valeur du moteur', async (slug, projet) => {
  const { a, hf, feuilles } = await recalculer(slug, {}, projet), parLibelle = new Map([...a.metier.grille.indicateurs, ...(a.typeProjet?.indicateurs ?? [])].map(i => [a.libelle(i.id), i.id]));
  let vues = 0;
  for (const nom of ['Synthèse', ...(projet ? ['Projet'] : [])]) for (const [r, l] of feuilles[nom].entries()) {
    if (typeof l[3] !== 'string' || !l[3].startsWith('=')) continue;
    const id = parLibelle.get(l[0]), lu = hf.getCellValue({ sheet: hf.getSheetId(nom)!, row: r, col: 3 });
    expect([l[0], typeof lu]).not.toEqual([l[0], 'object']);
    if (!id) continue;
    const x = a.valeur(id, a.dernier), v = x.valeur === null ? null : x.valeur / (x.unite === 'montant' ? a.echelle.diviseur : 1); vues++;
    if (v !== null) expect([l[0], lu]).toEqual([l[0], expect.closeTo(v, 4)]);
  }
  expect(vues).toBeGreaterThan(10);
});

test("un projet d'exemple est dit fictif dans le mémo et la feuille du projet, un projet saisi ne l'est pas", async () => {
  const x = EXEMPLES_PROJET[0], dit = (f: Record<string, any[][]>, n: string) => f[n].some(l => String(l[0]).includes('fictif, inventé'));
  const { feuilles } = await recalculer(x.societe, {}, x.projet); expect([dit(feuilles, 'Mémo'), dit(feuilles, 'Projet')]).toEqual([true, true]);
  const saisi = await recalculer(x.societe, {}, { ...x.projet, objet: 'Test' }); expect(dit(saisi.feuilles, 'Projet')).toBe(false);
});
