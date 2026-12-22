import type { Workbook, Worksheet } from 'exceljs';
import postes from '../../config/postes.json';
import { Analyse, AVIS_LIBELLE, GRILLE } from './analyse';
import { dateFr } from './format';

const FORMATS: Record<string, string> = { montant: '#,##0.0', pct: '0.0%', fois: '0.0"x"', annees: '0.0" ans"', jours: '0" j"' };
const GRIS = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFF1F2F4' } };
const MODIFIE = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFFFF3D6' } };

function entete(ws: Worksheet, valeurs: string[], ligne = ws.rowCount + 1) {
  const r = ws.getRow(ligne);
  valeurs.forEach((v, i) => { const c = r.getCell(i + 1); c.value = v; c.font = { bold: true }; c.fill = GRIS; c.alignment = { horizontal: i ? 'right' : 'left' }; });
}

/** Classeur d'une contrepartie. Les ratios sont des formules vers la feuille Données : une valeur changée se propage. */
export function remplirClasseur(wb: Workbook, a: Analyse, adresse: string): void {
  const syn = wb.addWorksheet('Synthèse', { views: [{ state: 'frozen', xSplit: 1, ySplit: 5 }] });
  const don = wb.addWorksheet('Données', { views: [{ state: 'frozen', ySplit: 1 }] });
  const { diviseur, symbole } = a.echelle, d = a.dossier;

  // Données ------------------------------------------------------------------
  entete(don, ['Libellé', 'Exercice', 'Valeur', 'Unité', 'Document source', 'Extrait', 'Lignes du document', 'Code de la donnée', 'Statut', "Valeur d'origine", 'Voir la source'], 1);
  const cellules = new Map<string, string>();
  for (const m of d.montants) {
    const v = a.valeur(m.poste, m.exercice), doc = d.documents.find(x => x.id === m.source.document), n = don.rowCount + 1, r = don.getRow(n);
    const ratio = m.unite !== 'EUR';
    r.getCell(1).value = v.libelle; r.getCell(2).value = m.exercice;
    r.getCell(3).value = v.valeur ?? 'non disponible'; r.getCell(3).numFmt = ratio ? '0.000' : '#,##0'; r.getCell(3).alignment = { horizontal: 'right' };
    r.getCell(4).value = ratio ? 'ratio' : 'EUR'; r.getCell(5).value = doc ? { text: doc.titre, hyperlink: doc.url } : '';
    r.getCell(6).value = [...new Set(m.lignes.map(l => { const p = doc?.pages.find(x => x.id === l.page); return p ? (p.rang ? `page ${p.rang}` : `extrait ${doc!.pages.indexOf(p) + 1}`) : ''; }))].filter(Boolean).join(', ');
    r.getCell(7).value = m.lignes.map(l => (l.signe < 0 ? '− ' : '') + (l.libelle ?? l.concept)).join(' ; ') || m.source.formule_liasse || '';
    r.getCell(8).value = m.lignes.map(l => l.concept).join(' ; ') || m.source.champ || '';
    r.getCell(9).value = v.modifie ? "modifié par l'analyste" : m.statut === 'ok' ? 'ok' : m.statut === 'a_revoir' ? 'à revoir' : `non disponible : ${m.raison ?? ''}`;
    if (v.modifie) { r.getCell(10).value = m.valeur ?? 'non disponible'; r.getCell(10).numFmt = '#,##0'; for (let i = 1; i <= 10; i++) r.getCell(i).fill = MODIFIE; }
    r.getCell(11).value = { text: 'Ouvrir', hyperlink: `${adresse}#/fiche/${d.slug}?source=${m.id}` };
    for (const i of [5, 11]) r.getCell(i).font = { color: { argb: 'FF1F5FBF' }, underline: true };
    if (v.valeur !== null) cellules.set(m.id, `Données!$C$${n}`);
  }
  [44, 10, 18, 8, 58, 14, 60, 60, 26, 18, 14].forEach((w, i) => { don.getColumn(i + 1).width = w; });
  don.autoFilter = { from: 'A1', to: `K${don.rowCount}` };
  const cellule = (ref: string) => cellules.get(ref) ?? null;

  const poser = (ws: Worksheet, id: string, libelle: string, unite: string) => {
    const r = ws.getRow(ws.rowCount + 1);
    r.getCell(1).value = libelle;
    a.exercices.forEach((ex, i) => {
      const f = a.formuleExcel(id, ex, cellule), v = a.valeur(id, ex), c = r.getCell(i + 2);
      const attendu = v.valeur === null ? (v.statut === 'non_significatif' ? 'non significatif' : 'non disponible') : unite === 'montant' ? v.valeur / diviseur : v.valeur;
      const enUnite = f && unite === 'montant' ? `(${f})/${diviseur}` : f;
      c.value = enUnite ? { formula: enUnite, result: attendu } : 'non disponible';
      c.numFmt = FORMATS[unite]; c.alignment = { horizontal: 'right' };
      if (v.modifie) c.fill = MODIFIE;
    });
  };

  // Synthèse -----------------------------------------------------------------
  syn.getCell('A1').value = `${d.nom} · SIREN ${d.siren}`; syn.getCell('A1').font = { bold: true, size: 14 };
  syn.getCell('A2').value = `Proposition d'avis, à valider par l'analyste : ${AVIS_LIBELLE[a.avis()]}`;
  syn.getCell('A3').value = `Comptes ${d.perimetre === 'social' ? 'sociaux' : 'consolidés'}, collectés le ${dateFr(d.collecte)}. Montants en ${symbole}. Cellules jaunes : valeur modifiée par l'analyste ou calculée à partir d'elle.`;
  entete(syn, ['Indicateur', ...d.clotures.map(c => `${c.slice(0, 4)}`)], 5);
  for (const t of GRILLE.themes) {
    const r = syn.getRow(syn.rowCount + 1); r.getCell(1).value = t.libelle; r.getCell(1).font = { bold: true };
    for (const i of GRILLE.indicateurs.filter(x => x.theme === t.id)) poser(syn, i.id, i.libelle, i.unite);
  }
  syn.getColumn(1).width = 50; a.exercices.forEach((_, i) => { syn.getColumn(i + 2).width = 18; });

  // États --------------------------------------------------------------------
  const etats: [string, string[]][] = d.direct ? [['Compte de résultat', ['resultat']]] : [['Bilan', ['bilan']], ['Compte de résultat', ['resultat']], ['Flux', ['flux']]];
  for (const [nom, etat] of etats) {
    const ws = wb.addWorksheet(nom, { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] });
    entete(ws, [`En ${symbole}`, ...a.exercices.map(String)], 1);
    for (const p of postes.postes.filter(x => etat.includes(x.etat))) if (a.exercices.some(ex => a.valeur(p.id, ex).valeur !== null)) poser(ws, p.id, p.libelle, 'montant');
    ws.getColumn(1).width = 50; a.exercices.forEach((_, i) => { ws.getColumn(i + 2).width = 18; });
  }

  const f = wb.addWorksheet('Formules');
  entete(f, ['Indicateur', 'Définition', 'Précision'], 1);
  for (const i of GRILLE.indicateurs) f.addRow([i.libelle, a.valeur(i.id, a.dernier).formule ?? 'Montant repris de la source', i.note ?? '']);
  [46, 80, 100].forEach((w, i) => { f.getColumn(i + 1).width = w; });
}

export function remplirPortefeuille(wb: Workbook, analyses: Analyse[], adresse: string): void {
  const ws = wb.addWorksheet('Portefeuille', { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] });
  entete(ws, ['Raison sociale', 'SIREN', 'Code NAF', 'Clôture', "Chiffre d'affaires (EUR)", 'EBE (EBITDA) (EUR)', 'Levier', "Proposition d'avis", "Nombre d'alertes", 'Fiche'], 1);
  for (const a of analyses) {
    const v = (id: string) => { const x = a.valeur(id, a.dernier); return x.valeur ?? (x.statut === 'non_significatif' ? 'non significatif' : 'non disponible'); };
    const r = ws.addRow([a.dossier.nom, a.dossier.siren, a.dossier.identite.naf ?? '', dateFr(a.dossier.clotures.at(-1)!), v('ca'), v('ebe'), v('levier'), AVIS_LIBELLE[a.avis()], a.alertes().length, { text: 'Ouvrir', hyperlink: `${adresse}#/fiche/${a.dossier.slug}` }]);
    r.getCell(5).numFmt = r.getCell(6).numFmt = '#,##0'; r.getCell(7).numFmt = FORMATS.fois;
  }
  [32, 14, 12, 14, 24, 22, 16, 22, 18, 12].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
}

export async function telecharger(nom: string, remplir: (wb: Workbook) => void) {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  remplir(wb);
  const url = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a'); a.href = url; a.download = nom; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
