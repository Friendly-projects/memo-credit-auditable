import type { Analyse } from './analyse';
import { champ, lire, t } from './langue';
import { metierPourNaf } from './metiers';
import { plume, type Phrase, type Plume, type TexteMetier, type TexteProjet } from './plume';
import { secteurDe } from './secteurs';

/**
 * Rédacteur : gabarits choisis par le code selon les faits, en français et en anglais. Aucun chiffre n'est écrit ici,
 * seulement des références {{ca_2025}} que le code remplace par la valeur validée et son lien. Ce fichier tient le tronc
 * commun ; le texte propre au métier et au projet est dans `metiers/<id>/redaction.ts` et `projets/<id>/redaction.ts`.
 */
export type Partie = string;
export interface Section { id: Partie; numero: number; titre: string; paragraphes: string[] }

const parDossier = <T>(modules: Record<string, T>) => new Map(Object.entries(modules).map(([f, m]) => [f.split('/').at(-2)!, m]));
const METIERS_TEXTE = parDossier(import.meta.glob<(h: Plume) => TexteMetier>('../../metiers/*/redaction.ts', { eager: true, import: 'default' }));
const PROJETS_TEXTE = parDossier(import.meta.glob<(h: Plume) => TexteProjet>('../../projets/*/redaction.ts', { eager: true, import: 'default' }));

/** Plan du mémo : le tronc commun, les parties du métier, et celles du projet quand il y en a un. */
export const partiesDe = (a: Analyse): Partie[] => ['synthese', ...(a.typeProjet ? ['projet'] : []), 'contrepartie', 'secteur', 'ratios', ...a.metier.parties.map(p => p.id), 'sensibilite', 'risques', 'limites', ...(a.typeProjet ? ['avis'] : [])];
export const numeroDe = (a: Analyse, p: Partie) => partiesDe(a).indexOf(p) + 1;
export const titreDe = (a: Analyse, p: Partie): string => {
  const m = a.metier.parties.find(x => x.id === p);
  return m ? champ(m, 'libelle') : ({
    synthese: t('Synthèse', 'Executive summary'), projet: t('Projet à financer', 'Project to be financed'), contrepartie: t('Contrepartie et activité', 'Borrower and business profile'), secteur: t('Secteur et environnement', 'Industry and environment'), ratios: t('Ratios clés', 'Key ratios'),
    sensibilite: t('Sensibilité', 'Sensitivity'), risques: t('Risques, atténuation et suivi', 'Risks, mitigants and monitoring'), limites: t('Sources et limites', 'Sources and limitations'), avis: t("Avis du chargé d'affaires", "Relationship manager's opinion"),
  } as Record<string, string>)[p];
};

export function rediger(a: Analyse): Section[] {
  const h = plume(a), { N, nom, v, r, evol, phrases } = h;
  const S = (id: Partie, ...paragraphes: Phrase[]): Section => ({ id, numero: numeroDe(a, id), titre: titreDe(a, id), paragraphes: paragraphes.filter(Boolean) as string[] });
  const texte = METIERS_TEXTE.get(a.metier.id)!(h), projet = a.typeProjet && PROJETS_TEXTE.get(a.typeProjet.id)?.(h);

  // ---------------------------------------------------------------- synthèse
  const lacunes = a.lacunes(), profil = a.profil();
  const axes = (...n: string[]) => { const l = profil.filter(x => n.includes(x.niveau)).map(x => x.libelle.toLowerCase()); return l.length > 1 ? `${l.slice(0, -1).join(', ')}${t(' et ', ' and ')}${l.at(-1)}` : l[0]; };
  const appuis = axes('solide'), surveiller = axes('vigilance'), fragiles = axes('majeur', 'redhibitoire');
  const plusieurs = (...n: string[]) => profil.filter(x => n.includes(x.niveau)).length > 1;
  // Continuité d'exploitation, procédure collective : ces faits priment sur les ratios.
  const hors = a.alertes().filter(x => x.constat || x.lien).map(x => x.texte), minuscule = (x: string) => x.charAt(0).toLowerCase() + x.slice(1);
  // Les ratios publics sont ceux d'une entreprise : pour une banque ou un assureur, ils ne sont pas demandés à la source.
  const financier = ['banque', 'assurance'].includes(a.metier.id);
  const synthese = S('synthese', projet?.synthese,
    a.dossier.vide && (financier ? t("Les données ouvertes ne donnent pas les comptes d'une banque ou d'un assureur dans un format exploitable ici. La fiche se remplit avec les chiffres que vous saisissez : ratios, signaux et textes suivent.", 'Open data does not provide the accounts of a bank or insurer in a format usable here. The memo fills in with the figures you enter: ratios, signals and text follow.') : t("Aucun compte public n'a été trouvé pour cette société. La fiche se remplit avec les chiffres que vous saisissez : ratios, signaux et textes suivent.", 'No public accounts were found for this company. The memo fills in with the figures you enter: ratios, signals and text follow.')),
    ...texte.synthese,
    phrases(
      hors.length > 0 && t(`Avant toute lecture des ratios : ${minuscule(hors.join(' ; '))}.`, `Before reading any ratio: ${minuscule(hors.join('; '))}.`),
      appuis && t(`Point${plusieurs('solide') ? 's' : ''} d'appui du profil : ${appuis}.`, `Strength${plusieurs('solide') ? 's' : ''} of the profile: ${appuis}.`),
      surveiller && t(`À surveiller : ${surveiller}.`, `To watch: ${surveiller}.`),
      fragiles && plusieurs('majeur', 'redhibitoire') ? t(`Points fragiles : ${fragiles}.`, `Weak points: ${fragiles}.`) : fragiles && t(`Point fragile : ${fragiles}.`, `Weak point: ${fragiles}.`),
      lacunes.length > 0 && t(`Lecture partielle, faute de données : ${lacunes.join(' ; ')}.`, `Partial reading, for lack of data: ${lacunes.join('; ')}.`),
    ),
  );

  // ---------------------------------------------------------------- contrepartie et activité
  const pc = a.dossier.procedures.filter(p => !p.citee), citee = pc.length < a.dossier.procedures.length, ann = a.dossier.annexes, seg = ann?.segments.liste ?? [];
  const tries = seg.map(s => ({ s, part: v(`part_seg_${s.id}`), evol: evol(`seg_${s.id}`) })).filter(x => x.part !== null).sort((x, y) => y.part! - x.part!);
  const mouvants = tries.filter(x => x.evol !== null && x.part! > 0.03).sort((x, y) => y.evol! - x.evol!);
  const haut = mouvants[0], bas = mouvants.at(-1);
  const presentation = S('contrepartie',
    ann && lire(ann.activite),
    tries.length > 1 && phrases(
      t(`Premier secteur : ${lire(tries[0].s)}, avec ${r(`part_seg_${tries[0].s.id}`)} ${lire(a.metier.du_revenu)}, devant ${lire(tries[1].s)} (${r(`part_seg_${tries[1].s.id}`)}).`, `Largest segment: ${lire(tries[0].s)}, with ${r(`part_seg_${tries[0].s.id}`)} ${lire(a.metier.du_revenu)}, ahead of ${lire(tries[1].s)} (${r(`part_seg_${tries[1].s.id}`)}).`),
      haut && bas && haut.evol! - bas.evol! >= 0.001 && t(`Sur un an, le secteur le mieux orienté est ${lire(haut.s)} ({{evol_seg_${haut.s.id}_${N}}}) et le moins bien orienté ${lire(bas.s)} ({{evol_seg_${bas.s.id}_${N}}}).`, `Year on year, the best-performing segment is ${lire(haut.s)} ({{evol_seg_${haut.s.id}_${N}}}) and the weakest ${lire(bas.s)} ({{evol_seg_${bas.s.id}_${N}}}).`),
    ),
    a.dossier.vide ? t("Les montants de cette fiche sont saisis par l'analyste.", 'The amounts in this memo are entered by the analyst.') : a.dossier.direct
      ? t("Les montants de cette fiche viennent des comptes déposés au registre et diffusés en données ouvertes. Aucun document n'est disponible à l'affichage.", 'The amounts in this memo come from accounts filed with the registry and released as open data. No document is available for display.')
      : t(`L'analyse porte sur les comptes consolidés du groupe, établis selon le référentiel IFRS. Si le crédit est porté par ${nom}, société de tête, ou par une filiale, les comptes sociaux de l'emprunteur et les garanties du groupe sont à examiner en complément.`, `The analysis covers the group's consolidated IFRS accounts. Whether the borrower is ${nom}, the parent company, or a subsidiary, its stand-alone accounts and any group guarantees should also be reviewed.`),
    pc.length ? t(`Le BODACC publie ${pc.length > 1 ? 'plusieurs annonces' : 'une annonce'} de procédure collective au nom de cette société, à lire dans la liste ci-dessous. ${pc.length > 1 ? 'Leur' : 'Sa'} portée actuelle est à confirmer.`, `The BODACC (official gazette) carries ${pc.length > 1 ? 'several notices' : 'one notice'} of insolvency proceedings for this company, listed below. ${pc.length > 1 ? 'Their' : 'Its'} current relevance should be confirmed.`)
      : a.dossier.procedures_indisponibles ? t("Le BODACC n'a pas répondu lors de l'analyse : l'existence d'une procédure collective n'a pas pu être vérifiée.", 'The BODACC (official gazette) did not respond during the analysis: insolvency proceedings could not be checked.')
        : t('Aucune annonce de procédure collective au nom de cette société ne figure au BODACC à la date de collecte.', 'No insolvency notice for this company appears in the BODACC (official gazette) at the collection date.'),
    citee && t("Le nom de cette société apparaît dans une annonce qui vise une autre entreprise, par exemple comme créancière. Ce n'est pas un signal sur elle.", 'The name of this company appears in a notice concerning another business, for example as a creditor. It is not a signal about this company.'),
  );

  // ---------------------------------------------------------------- secteur
  const sect = secteurDe(a.dossier), marche = sect?.croissance, an = marche && a.exercices.includes(marche.annee) ? marche.annee : null;
  const relatif = an !== null && v('croissance', an) !== null ? v('croissance', an)! - marche!.valeur : null;
  const environnement = S('secteur', ...(sect ? [
    lire(sect.credit),
    relatif !== null && phrases(
      t(`Le chiffre d'affaires du groupe évolue de ${r('croissance', an!)} sur l'exercice {{exercice_${an}}}, `, `The group's revenue changed by ${r('croissance', an!)} in {{exercice_${an}}}, `)
        + (Math.abs(relatif) < 0.01 ? t('au même rythme que la mesure sectorielle retenue', 'in line with the industry measure used') : relatif > 0 ? t('au-dessus de la mesure sectorielle retenue', 'above the industry measure used') : t('en dessous de la mesure sectorielle retenue', 'below the industry measure used'))
        + t(' : ', ': ') + `${lire(marche!.perimetre)}.`,
      t("La comparaison reste indicative : le périmètre, les devises et les acquisitions du groupe diffèrent de ceux de l'étude.", "The comparison is indicative only: the group's scope, currencies and acquisitions differ from those of the study."),
    ),
  ] : [t("Aucune étude sectorielle n'est rattachée à cette activité. L'environnement de la société reste à documenter par l'analyste.", 'No industry study is attached to this activity. The industry environment remains to be documented by the analyst.')]));

  // --------------------------------------------------------------- risques
  const n = a.alertes().length;
  const points = a.reglesProjet().filter(x => x.niveau !== 'conforme' && x.niveau !== 'non_evalue').map(x => minuscule(champ(x.regle, 'sujet')));
  const risques = S('risques', projet && points.length > 0 && t(`Le projet appelle des justifications sur : ${points.join(' ; ')}. Le détail figure dans la partie « Projet à financer ». Les signaux ci-dessous portent sur la société avant projet.`, `The project requires justification on: ${points.join('; ')}. Details are in the "Project to be financed" section. The signals below concern the company before the project.`), n
    ? t("Les signaux ci-dessous sont déclenchés par des règles explicites, dont les seuils sont affichés. Ils appellent une vérification par l'analyste. Un facteur d'atténuation n'apparaît que s'il est vérifié par les chiffres.", 'The signals below are triggered by explicit rules, whose thresholds are shown. They must be checked by the analyst. A mitigant only appears when the figures confirm it.')
    : t("Aucune règle d'alerte n'est déclenchée sur l'exercice analysé. L'analyse ne dispense pas d'un examen des éléments absents des comptes : gouvernance, concurrence, litiges, perspectives.", 'No alert rule is triggered for the year analysed. This does not replace a review of matters not shown in the accounts: governance, competition, litigation, outlook.'));

  // --------------------------------------------------------------- limites
  const naf = metierPourNaf(a.dossier.identite.naf), grille = a.dossier.metier_choisi && t(`La grille d'analyse « ${champ(a.metier, 'libelle')} » a été choisie par l'analyste. D'après le code d'activité de la société, l'outil aurait retenu « ${champ(naf, 'libelle')} ».`, `The "${champ(a.metier, 'libelle')}" analysis grid was chosen by the analyst. Based on the company's activity code, the tool would have used "${champ(naf, 'libelle')}".`);
  const limites = a.dossier.vide
    ? S('limites', grille, financier ? t("Aucun document n'a été relu pour cette société. Tous les chiffres de cette fiche sont saisis par l'analyste : ils sont à rapprocher de ses comptes publiés et de ses rapports réglementaires.", 'No document was reviewed for this company. All figures in this memo are entered by the analyst: they must be checked against its published accounts and regulatory reports.') : t("Aucun compte public n'est disponible pour cette société. Tous les chiffres de cette fiche sont saisis par l'analyste, sans document relu : ils sont à rapprocher de la liasse fiscale.", 'No public accounts are available for this company. All figures in this memo are entered by the analyst, with no document reviewed: they must be checked against the tax accounts.'),
      t('Les seuils des signaux sont indicatifs et dépendent du métier de la société.', 'Signal thresholds are indicative and depend on the type of company.'))
    : a.dossier.direct
    ? S('limites', grille, t("Cette fiche repose sur les ratios et montants calculés par le jeu de données ouvert INPI-BCE. Les montants détaillés du bilan n'y figurent pas, et aucun document n'a été relu.", 'This memo relies on ratios and amounts computed by the INPI-BCE open dataset. Detailed balance sheet amounts are not included, and no document was reviewed.'),
      a.metier.id === 'fonciere' && t("Les loyers bruts reprennent le chiffre d'affaires déposé, qui peut comprendre d'autres produits que des loyers.", 'Gross rents are taken from filed revenue, which may include income other than rents.'),
      a.dossier.perimetre === 'consolidé' && t("Pour des comptes consolidés, le jeu de données ne fournit pas d'EBE fiable : le champ est écarté et l'endettement n'est pas évalué.", 'For consolidated accounts, the dataset does not provide reliable EBITDA: the field is discarded and indebtedness is not assessed.'),
      t("Les comptes couverts par une déclaration de confidentialité n'apparaissent pas.", 'Accounts covered by a confidentiality declaration do not appear.'))
    : S('limites', t('Les montants des états financiers viennent des balises posées par la société dans son document officiel. Les secteurs, l\'échéancier, les lignes de crédit, les covenants et les faits marquants viennent de passages choisis dans ce même document. Chaque chiffre a été relu dans la page affichée.', 'Financial statement amounts come from the tags placed by the company in its official document. Segments, maturity schedule, credit lines, covenants and key facts come from selected passages of the same document. Every figure was re-read on the page displayed.'),
      t("Les seuils des signaux sont indicatifs. Ils dépendent du métier de la société, pas de son secteur précis. Les ratios approchent les définitions des agences et des contrats de crédit sans les reproduire. Les engagements hors bilan, les litiges, la gouvernance et les prévisions de la direction ne sont pas analysés.", 'Signal thresholds are indicative. They depend on the type of company, not on its precise industry. Ratios approximate, but do not replicate, the definitions used by rating agencies and credit agreements. Off-balance sheet commitments, litigation, governance and management forecasts are not analysed.'));

  return [synthese, ...(projet ? [S('projet', ...projet.corps)] : []), presentation, environnement, ...a.metier.parties.map(p => S(p.id, ...texte.parties[p.id])), S('sensibilite', ...texte.sensibilite), risques, limites];
}
