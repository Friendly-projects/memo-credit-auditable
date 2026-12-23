import type { Workbook, Worksheet } from 'exceljs';
import { axeLibelle, niveauLibelle, seuilTexte, type Analyse, type ResultatRegle } from './analyse';
import { afficher, dateLue, lisible, NON_DISPONIBLE, NON_SIGNIFICATIF, symbole } from './format';
import { champ, langue, lire, t } from './langue';
import { METIERS } from './metiers';
import { EXEMPLES_PROJET } from './projets';
import { rediger, type Section } from './redaction';
import { REPERES } from './reperes';
import { secteurDe, themeLibelle } from './secteurs';
import type { Unite } from './types';
import { decouper } from './verificateur';

const formats = (): Record<Unite, string> => ({ montant: '#,##0.0', pct: '0.0%', fois: '0.0"x"', annees: t('0.0" ans"', '0.0" years"'), jours: t('0" j"', '0" days"'), nombre: '#,##0.##', pb: '0.0000%' });
const uniteLue = (u: Unite) => ({ montant: 'EUR', pct: '%', fois: 'x', annees: t('ans', 'years'), jours: t('jours', 'days'), nombre: '', pb: '%' })[u];
const NUIT = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FF0F2B3C' } };
const CREUX = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFE6EDF1' } };
const MODIFIE = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFFFF3D6' } };

function entete(ws: Worksheet, valeurs: string[], ligne = ws.rowCount + 1) {
  const r = ws.getRow(ligne);
  valeurs.forEach((v, i) => { const c = r.getCell(i + 1); c.value = v; c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = NUIT; c.alignment = { horizontal: i ? 'right' : 'left' }; });
}

/** Texte lisible d'un paragraphe : chaque référence est remplacée par la valeur du moteur. */
export const enClair = (p: string, a: Analyse) => decouper(p).map(m => (m.t === 'texte' ? m.s : m.ref.startsWith('exercice_') ? m.ref.slice(9) : afficher(a.resoudre(m.ref)!, a.echelle, true))).join('');

/** Classeur d'une contrepartie. Les ratios sont des formules vers la feuille Données : une valeur changée se propage. « cle » : fiche ouverte par les liens. */
export function remplirClasseur(wb: Workbook, a: Analyse, adresse: string, sections: Section[] = rediger(a), cle = a.dossier.slug, avis = ''): void {
  const N_DON = t('Données', 'Data'), FORMATS = formats(), monnaie = symbole(a.echelle);
  const syn = wb.addWorksheet(t('Synthèse', 'Summary'), { views: [{ state: 'frozen', xSplit: 1, ySplit: 5 }] });
  const mem = wb.addWorksheet(t('Mémo', 'Memo'));
  const don = wb.addWorksheet(N_DON, { views: [{ state: 'frozen', ySplit: 1 }] });
  const { diviseur } = a.echelle, d = a.dossier;

  // Un projet d'exemple est fictif : le classeur le dit sur chaque feuille où ses montants se lisent.
  const exemple = EXEMPLES_PROJET.find(x => x.projet === a.projet), averti = (ws: Worksheet) => { if (!exemple) return; const c = ws.addRow([lire(exemple.avertissement)]).getCell(1); c.font = { bold: true, color: { argb: 'FF8A5A00' } }; c.alignment = { wrapText: true, vertical: 'top' }; };
  averti(mem);

  // Données ------------------------------------------------------------------
  entete(don, [t('Libellé', 'Item'), t('Exercice', 'Year'), t('Valeur', 'Value'), t('Unité', 'Unit'), t('Document source', 'Source document'), t('Extrait', 'Extract'), t('Lignes du document', 'Lines in the document'), t('Code de la donnée', 'Data tag'), t('Statut', 'Status'), t("Valeur d'origine", 'Original value'), t('Voir la source', 'View source')], 1);
  const cellules = new Map<string, string>();
  for (const m of a.donnees()) {
    const v = a.valeur(m.poste, m.exercice), doc = d.documents.find(x => x.id === m.source.document), n = don.rowCount + 1, r = don.getRow(n);
    const format = v.unite === 'montant' ? '#,##0' : m.unite === 'ratio' ? '0.000' : FORMATS[v.unite];
    r.getCell(1).value = v.libelle; r.getCell(2).value = m.exercice;
    r.getCell(3).value = v.valeur ?? NON_DISPONIBLE(); r.getCell(3).numFmt = format; r.getCell(3).alignment = { horizontal: 'right' };
    r.getCell(4).value = uniteLue(v.unite);
    r.getCell(5).value = doc ? { text: lisible(doc.titre), hyperlink: doc.url } : m.source.type === 'hypothese' ? t('Hypothèse de la grille', 'Grid assumption') : m.source.type === 'saisie' ? t("Saisie de l'analyste", 'Analyst input') : '';
    r.getCell(6).value = [...new Set(m.lignes.map(l => { const p = doc?.pages.find(x => x.id === l.page); return p ? (p.rang ? `page ${p.rang}` : `${t('extrait', 'extract')} ${doc!.pages.indexOf(p) + 1}`) : ''; }))].filter(Boolean).join(', ');
    r.getCell(7).value = m.lignes.map(l => (l.signe < 0 ? '− ' : '') + (l.libelle ?? l.concept)).join(' ; ') || lire(m.source.reconstitue) || m.source.formule_liasse || '';
    r.getCell(8).value = m.lignes.map(l => l.concept).filter(c => c !== 'annexe').join(' ; ') || m.source.champ || '';
    r.getCell(9).value = v.modifie ? t("modifié par l'analyste", 'changed by the analyst') : m.statut === 'ok' ? 'ok' : m.statut === 'a_revoir' ? t('à revoir', 'to review') : `${NON_DISPONIBLE()}${t(' : ', ': ')}${lire(m.raison)}`;
    if (v.modifie) { r.getCell(10).value = m.valeur ?? NON_DISPONIBLE(); r.getCell(10).numFmt = format; for (let i = 1; i <= 10; i++) r.getCell(i).fill = MODIFIE; }
    r.getCell(11).value = { text: t('Ouvrir', 'Open'), hyperlink: `${adresse}#/fiche/${cle}?source=${m.id}` };
    for (const i of doc ? [5, 11] : [11]) r.getCell(i).font = { color: { argb: 'FF1F5FBF' }, underline: true };
    if (v.valeur !== null) cellules.set(m.id, `${N_DON}!$C$${n}`);
  }
  [44, 10, 18, 8, 58, 14, 60, 60, 26, 18, 14].forEach((w, i) => { don.getColumn(i + 1).width = w; });
  don.autoFilter = { from: 'A1', to: `K${don.rowCount}` };
  const cellule = (ref: string) => cellules.get(ref) ?? null;

  const poser = (ws: Worksheet, id: string) => {
    const r = ws.getRow(ws.rowCount + 1), unite = a.valeur(id, a.dernier).unite;
    r.getCell(1).value = a.libelle(id);
    a.exercices.forEach((ex, i) => {
      const f = a.formuleExcel(id, ex, cellule), v = a.valeur(id, ex), c = r.getCell(i + 2);
      const attendu = v.valeur === null ? (v.statut === 'non_significatif' ? NON_SIGNIFICATIF() : NON_DISPONIBLE()) : unite === 'montant' ? v.valeur / diviseur : v.valeur;
      const enUnite = f && unite === 'montant' ? `(${f})/${diviseur}` : f;
      c.value = enUnite ? { formula: enUnite, result: attendu } : NON_DISPONIBLE();
      c.numFmt = FORMATS[unite]; c.alignment = { horizontal: 'right' };
      if (v.modifie) c.fill = MODIFIE;
    });
  };
  const colonnes = (ws: Worksheet) => { ws.getColumn(1).width = 58; a.exercices.forEach((_, i) => { ws.getColumn(i + 2).width = 18; }); };
  const connu = (id: string) => a.exercices.some(ex => a.valeur(id, ex).statut !== 'indisponible');
  const groupe = (ws: Worksheet, titre: string, ids: string[]) => {
    if (!ids.length) return;
    const r = ws.getRow(ws.rowCount + 1); r.getCell(1).value = titre; r.getCell(1).font = { bold: true }; for (let i = 1; i <= a.exercices.length + 1; i++) r.getCell(i).fill = CREUX;
    for (const id of ids) poser(ws, id);
  };

  // Synthèse -----------------------------------------------------------------
  syn.getCell('A1').value = `${d.nom} · SIREN ${d.siren}`; syn.getCell('A1').font = { bold: true, size: 14 };
  syn.getCell('A2').value = `${t('Profil :', 'Profile:')} ${a.profil().map(x => `${x.libelle.toLowerCase()} ${axeLibelle(x.niveau).toLowerCase()}`).join(', ')}`;
  syn.getCell('A3').value = t(`Comptes ${d.perimetre === 'social' ? 'sociaux' : 'consolidés'}, collectés le ${dateLue(d.collecte)}. Montants en ${monnaie}. Cellules jaunes : valeur modifiée par l'analyste ou calculée à partir d'elle.`,
    `${d.perimetre === 'social' ? 'Stand-alone' : 'Consolidated'} accounts, collected on ${dateLue(d.collecte)}. Amounts in ${monnaie}. Yellow cells: value changed by the analyst, or derived from one.`);
  syn.getCell('A4').value = `${t("Grille d'analyse :", 'Analysis grid:')} ${champ(a.metier, 'libelle')}${d.metier_choisi ? t(", choisie par l'analyste", ', chosen by the analyst') : ''}`;
  entete(syn, [t('Indicateur', 'Indicator'), ...d.clotures.map(c => c.slice(0, 4))], 5);
  const grille = a.metier.grille;
  for (const th of grille.themes) groupe(syn, champ(th, 'libelle'), [...new Set([...grille.indicateurs.filter(x => x.theme === th.id).map(x => x.id), ...grille.ratios.filter(id => grille.themes_releves?.[id] === th.id)])]);
  colonnes(syn);

  // Projet -------------------------------------------------------------------
  if (a.typeProjet) projet(wb.addWorksheet(t('Projet', 'Project')), a, poser, avis, averti);

  // Mémo ---------------------------------------------------------------------
  mem.getColumn(1).width = 120;
  for (const s of sections) {
    const r = mem.addRow([`${s.numero}. ${s.titre}`]); r.getCell(1).font = { bold: true };
    for (const p of s.paragraphes) mem.addRow([enClair(p, a)]).getCell(1).alignment = { wrapText: true, vertical: 'top' };
    const sect = s.id === 'secteur' ? secteurDe(d) : null;
    for (const p of sect?.points ?? []) { const es = sect!.etudes.filter(z => p.preuves.some(x => x.etude === z.id)); mem.addRow([`${themeLibelle(p.theme)}${t(' : ', ': ')}${lire(p)} (${es.map(e => `${e.editeur}, ${e.date.slice(0, 4)}, ${e.url}`).join(' ; ')})`]).getCell(1).alignment = { wrapText: true, vertical: 'top' }; }
    mem.addRow([]);
  }

  // États --------------------------------------------------------------------
  const resultat = t('Compte de résultat', 'Income statement');
  const etats: [string, string[]][] = d.direct ? [[resultat, ['resultat']]] : [[t('Bilan', 'Balance sheet'), ['bilan']], [resultat, ['resultat']], [t('Flux', 'Cash flow'), ['flux']]].filter(([, e]) => a.metier.grille && [...a.metier.postes.values()].some(p => e.includes(p.etat))) as [string, string[]][];
  const feuille = (nom: string) => { const ws = wb.addWorksheet(nom, { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] }); entete(ws, [t(`Montants en ${monnaie}`, `Amounts in ${monnaie}`), ...a.exercices.map(String)], 1); colonnes(ws); return ws; };
  for (const [nom, etat] of etats) { const ws = feuille(nom); for (const p of [...a.metier.postes.values()].filter(x => etat.includes(x.etat))) if (a.exercices.some(ex => a.valeur(p.id, ex).valeur !== null)) poser(ws, p.id); }
  if (d.annexes) {
    const ws = feuille(t('Secteurs et dette', 'Segments and debt')), l = d.annexes.segments.liste, ids = (p: string) => l.map(s => p + s.id).filter(connu);
    groupe(ws, lire(d.annexes.segments.axe), [...ids('seg_'), ...ids('segr_'), ...ids('part_seg_'), ...ids('marge_seg_')]);
    groupe(ws, t('Relevé dans les annexes', 'From the notes and reports'), grille.releves.map(x => x.id).filter(id => !/^(op_|choc_|seuil_)/.test(id) && connu(id)));
  }

  // Signaux ------------------------------------------------------------------
  const sig = wb.addWorksheet(t('Signaux', 'Signals'));
  entete(sig, [t('Règle', 'Rule'), t('Valeur', 'Value'), t('Résultat', 'Result'), t('Seuil atteint', 'Threshold hit')], 1);
  for (const r of a.regles()) { const l = sig.addRow([champ(r.regle, 'libelle'), r.valeur.valeur ?? afficher(r.valeur, a.echelle), r.niveau === 'conforme' ? t('conforme', 'pass') : r.niveau === 'non_evalue' ? t('non évalué', 'not assessed') : niveauLibelle(r.niveau), r.seuil ? seuilTexte(r.seuil, r.regle.unite) : '']); l.getCell(2).numFmt = r.regle.unite === 'montant' ? '#,##0' : FORMATS[r.regle.unite]; }
  if (a.metier.bareme) { sig.addRow([]); entete(sig, [t('Barème public S&P, volatilité standard', 'S&P public scale, standard volatility'), t('Valeur', 'Value'), t('Classe', 'Category')]);
  for (const m of REPERES.sp.mesures) { const v = a.valeur(m.id, a.dernier), c = a.classe(m.id); sig.addRow([a.libelle(m.id), v.valeur ?? afficher(v, a.echelle), c === null ? NON_DISPONIBLE() : lire(REPERES.sp.classes[c])]).getCell(2).numFmt = FORMATS[v.unite]; } }
  [58, 20, 24, 24].forEach((w, i) => { sig.getColumn(i + 1).width = w; });

  const f = wb.addWorksheet(t('Formules', 'Formulas'));
  entete(f, [t('Indicateur', 'Indicator'), t('Définition', 'Definition'), t('Précision', 'Note')], 1);
  for (const i of [...grille.indicateurs, ...(a.typeProjet?.indicateurs ?? [])]) f.addRow([champ(i, 'libelle'), a.valeur(i.id, a.dernier).formule ?? t('Montant repris de la source', 'Amount taken from the source'), champ(i, 'note')]);
  [58, 80, 100].forEach((w, i) => { f.getColumn(i + 1).width = w; });
}

/** Feuille du projet : la saisie et les calculs, puis les questions du comité, les points à documenter et les pièces. */
function projet(ws: Worksheet, a: Analyse, poser: (ws: Worksheet, id: string) => void, avis: string, averti: (ws: Worksheet) => void): void {
  const p = a.typeProjet!, titre = (s: string) => { ws.addRow([]); const r = ws.addRow([s]); r.getCell(1).font = { bold: true }; for (let i = 1; i <= 4; i++) r.getCell(i).fill = CREUX; }, repli = { wrapText: true, vertical: 'top' as const };
  ws.getCell('A1').value = `${champ(p, 'libelle')}${a.projet!.objet ? ` · ${a.projet!.objet}` : ''}`; ws.getCell('A1').font = { bold: true, size: 14 };
  entete(ws, [t(`Montants en ${symbole(a.echelle)}`, `Amounts in ${symbole(a.echelle)}`), ...a.exercices.map((ex, i) => (i === a.exercices.length - 1 ? t('Projet', 'Project') : String(ex)))], 2);
  averti(ws);
  const connus = (ids: string[]) => ids.filter(id => a.valeur(id, a.dernier).valeur !== null);
  for (const x of p.tableaux) if (connus(x.ids).length) { titre(champ(x, 'libelle')); for (const id of connus(x.ids)) poser(ws, id); }
  titre(t('Avant et après le projet', 'Before and after the project'));
  for (const [avant, apres, choc] of a.avantApres()) for (const id of connus([avant, apres, choc].filter(Boolean))) poser(ws, id);
  titre(t('Questions du comité', 'Committee questions'));
  const niveau = (r: ResultatRegle) => (r.niveau === 'conforme' ? t('dans les repères', 'within guidelines') : r.niveau === 'non_evalue' ? t('non évalué', 'not assessed') : niveauLibelle(r.niveau));
  for (const r of a.reglesProjet()) { const s = a.preuve(r.regle), l = ws.addRow([champ(r.regle, 'sujet'), niveau(r), s ? enClair(s, a) : NON_DISPONIBLE(), champ(r.regle, 'question')]); l.eachCell(c => { c.alignment = repli; }); }
  titre(t('À documenter, hors des chiffres', 'To be documented, beyond the figures'));
  for (const x of p.documenter) ws.addRow([lire(x), '', '', lire(x.demander)]).eachCell(c => { c.alignment = repli; });
  for (const [nom, liste] of [[t('Pièces à réunir', 'Documents to collect'), p.pieces], [t('Garanties usuelles à discuter', 'Usual security to discuss'), p.garanties], [t('Covenants à discuter', 'Covenants to discuss'), p.covenants]] as const) { titre(nom); for (const x of liste) ws.addRow([lire(x)]).getCell(1).alignment = repli; }
  titre(t("Avis du chargé d'affaires", "Relationship manager's view")); ws.addRow([avis || t('À compléter', 'To be completed')]).getCell(1).alignment = repli;
  [60, 22, 60, 60].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
}

/** Une feuille par métier : les ratios d'une banque et ceux d'une entreprise ne se comparent pas. */
export function remplirPortefeuille(wb: Workbook, analyses: Analyse[], adresse: string): void {
  const F = formats();
  for (const m of METIERS) {
    const siennes = analyses.filter(a => a.metier.id === m.id), premiere = siennes[0];
    if (!premiere) continue;
    const ws = wb.addWorksheet(champ(m, 'libelle'), { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] }), axes = premiere.profil();
    const cols = [...new Set([...m.portefeuille, ...axes.map(x => x.cle.id)])].map(id => [id, premiere.valeur(id, premiere.dernier).unite] as const);
    entete(ws, [t('Raison sociale', 'Company'), 'SIREN', t('Code NAF', 'NAF code'), t('Clôture', 'Year-end'), ...cols.map(([id, u]) => premiere.libelle(id) + (u === 'montant' ? ' (EUR)' : '')), ...axes.map(x => x.libelle), t("Nombre d'alertes", 'Number of alerts'), t('Fiche', 'Memo')], 1);
    for (const a of siennes) {
      const v = (id: string) => { const x = a.valeur(id, a.dernier); return x.valeur ?? (x.statut === 'non_significatif' ? NON_SIGNIFICATIF() : NON_DISPONIBLE()); };
      const r = ws.addRow([a.dossier.nom, a.dossier.siren, a.dossier.identite.naf ?? '', dateLue(a.dossier.clotures.at(-1)!), ...cols.map(([id]) => v(id)), ...a.profil().map(x => axeLibelle(x.niveau)), a.alertes().length, { text: t('Ouvrir', 'Open'), hyperlink: `${adresse}#/fiche/${a.dossier.slug}` }]);
      cols.forEach(([, u], i) => { r.getCell(5 + i).numFmt = u === 'montant' ? '#,##0' : F[u]; });
    }
    [32, 14, 12, 18, ...cols.map(() => 24), ...axes.map(() => 20), 18, 12].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  }
}

export const nomFichier = (base: string) => `${base}${langue() === 'en' ? '-en' : ''}.xlsx`;
export async function telecharger(nom: string, remplir: (wb: Workbook) => void) {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  remplir(wb);
  const url = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a'); a.href = url; a.download = nom; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
