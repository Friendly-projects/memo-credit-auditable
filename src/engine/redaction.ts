import { REPERES, type Analyse } from './analyse';
import { lire, t } from './langue';
import { secteurDe } from './secteurs';

/**
 * Rédacteur : gabarits choisis par le code selon les faits, en français et en anglais. Aucun chiffre n'est écrit ici,
 * seulement des références {{ca_2025}} que le code remplace par la valeur validée et son lien. Un rédacteur par modèle
 * de langage pourra le remplacer sans rien changer d'autre : le vérificateur s'applique au texte, quel qu'en soit l'auteur.
 */
export type Partie = 'synthese' | 'contrepartie' | 'secteur' | 'ratios' | 'rentabilite' | 'structure' | 'flux' | 'liquidite' | 'sensibilite' | 'risques' | 'limites';
export interface Section { id: Partie; numero: number; titre: string; paragraphes: string[] }

/** Ordre du mémo. Le numéro d'une partie est son rang ; les textes modifiés sont rangés par identifiant. */
export const PARTIES: Partie[] = ['synthese', 'contrepartie', 'secteur', 'ratios', 'rentabilite', 'structure', 'flux', 'liquidite', 'sensibilite', 'risques', 'limites'];
export const numeroDe = (p: Partie) => PARTIES.indexOf(p) + 1;
export const titres = (): Record<Partie, string> => ({
  synthese: t('Synthèse', 'Executive summary'), contrepartie: t('Contrepartie et activité', 'Borrower and business profile'), secteur: t('Secteur et environnement', 'Industry and environment'), ratios: t('Ratios clés', 'Key ratios'),
  rentabilite: t('Activité et rentabilité', 'Performance and profitability'), structure: t('Structure financière et endettement', 'Capital structure and debt'),
  flux: t('Flux et capacité de remboursement', 'Cash flow and debt service capacity'), liquidite: t("Liquidité et cycle d'exploitation", 'Liquidity and working capital'),
  sensibilite: t("Sensibilité et effet d'une opération", 'Sensitivity and effect of a transaction'), risques: t('Risques, atténuation et suivi', 'Risks, mitigants and monitoring'), limites: t('Sources et limites', 'Sources and limitations'),
});

type Phrase = string | false | null | undefined | '';

export function rediger(a: Analyse): Section[] {
  const N = a.dernier, P = N - 1, nom = a.dossier.nom, T = titres();
  const v = (id: string, ex = N) => a.valeur(id, ex).valeur;
  const r = (id: string, ex = N) => `{{${id}_${ex}}}`;
  const connu = (...ids: string[]) => ids.every(id => v(id) !== null);
  const evol = (id: string) => a.variation(id, N).valeur;
  const enEvolution = (id: string) => {
    const e = evol(id), lien = `({{evol_${id}_${N}}})`;
    if (e === null) return '';
    if (Math.abs(e) <= 0.01) return t(`, stable sur un an ${lien}`, `, stable year on year ${lien}`);
    return e > 0 ? t(`, en hausse sur un an ${lien}`, `, up year on year ${lien}`) : t(`, en baisse sur un an ${lien}`, `, down year on year ${lien}`);
  };
  const absent = (id: string, consequence: string) => `${a.libelle(id)}${t(' : donnée non disponible. ', ': not available. ')}${consequence}`;
  const phrases = (...p: Phrase[]) => p.filter(Boolean).join(' ');
  const S = (id: Partie, ...paragraphes: Phrase[]): Section => ({ id, numero: numeroDe(id), titre: T[id], paragraphes: paragraphes.filter(Boolean) as string[] });
  const netTreso = connu('dette_nette') && v('dette_nette')! < 0;
  const detteCaf = () => (v('dette_caf')! < 0.1
    ? t(`La dette financière est négligeable au regard de la CAF (${r('dette_caf')}).`, `Debt is negligible relative to cash flow (${r('dette_caf')}).`)
    : t(`Au rythme de la CAF de l'exercice, la dette brute représente ${r('dette_caf')} de remboursement.`, `At this year's cash flow, gross debt represents ${r('dette_caf')} of repayment.`));

  // 1 ---------------------------------------------------------------- synthèse
  const lacunes = a.lacunes(), op = a.operation, profil = a.profil();
  const axes = (...n: string[]) => { const l = profil.filter(x => n.includes(x.niveau)).map(x => x.libelle.toLowerCase()); return l.length > 1 ? `${l.slice(0, -1).join(', ')}${t(' et ', ' and ')}${l.at(-1)}` : l[0]; };
  const appuis = axes('solide'), surveiller = axes('vigilance'), fragiles = axes('majeur', 'redhibitoire');
  const plusieurs = (...n: string[]) => profil.filter(x => n.includes(x.niveau)).length > 1;
  // Continuité d'exploitation, procédure collective : ces faits priment sur les ratios.
  const hors = a.alertes().filter(x => x.constat || x.lien).map(x => x.texte), minuscule = (x: string) => x.charAt(0).toLowerCase() + x.slice(1);
  const synthese = S('synthese',
    phrases(
      connu('ca') && t(`${nom} réalise un chiffre d'affaires de ${r('ca')} sur l'exercice ${r('exercice')}${enEvolution('ca')}.`, `${nom} generated revenue of ${r('ca')} in ${r('exercice')}${enEvolution('ca')}.`),
      connu('ebe', 'marge_ebe') && t(`L'EBE s'établit à ${r('ebe')}, soit ${r('marge_ebe')} du chiffre d'affaires.`, `EBITDA stands at ${r('ebe')}, or ${r('marge_ebe')} of revenue.`),
      netTreso ? t(`La trésorerie dépasse la dette financière : la dette nette ressort à ${r('dette_nette')}.`, `Cash exceeds financial debt: net debt stands at ${r('dette_nette')}.`)
        : connu('levier') ? t(`La dette nette, locations comprises, atteint ${r('dette_nette')}, soit ${r('levier')} l'EBE.`, `Net debt, leases included, amounts to ${r('dette_nette')}, or ${r('levier')} EBITDA.`)
          : connu('dette_caf') && detteCaf(),
      connu('flux_apres_loyers') && (v('flux_apres_loyers')! > 0
        ? t(`L'exploitation dégage, après investissements, intérêts et loyers, un flux libre de ${r('flux_apres_loyers')}.`, `After capital expenditure, interest and leases, operations generate free cash flow of ${r('flux_apres_loyers')}.`)
        : t(`Après investissements, intérêts et loyers, le flux libre est négatif, à ${r('flux_apres_loyers')}.`, `After capital expenditure, interest and leases, free cash flow is negative, at ${r('flux_apres_loyers')}.`)),
    ),
    connu('levier_evt') && t(`La dette de clôture ne suffit pas à juger l'endettement actuel : les acquisitions payées ou à payer depuis la clôture (${r('evenements')}) porteraient le levier à ${r('levier_evt')}, sans compter l'EBE acquis.`, `Year-end debt is not enough to assess current indebtedness: acquisitions paid or payable since year-end (${r('evenements')}) would bring leverage to ${r('levier_evt')}, before any acquired EBITDA.`),
    phrases(
      hors.length > 0 && t(`Avant toute lecture des ratios : ${minuscule(hors.join(' ; '))}.`, `Before reading any ratio: ${minuscule(hors.join('; '))}.`),
      appuis && t(`Point${plusieurs('solide') ? 's' : ''} d'appui du profil : ${appuis}.`, `Strength${plusieurs('solide') ? 's' : ''} of the profile: ${appuis}.`),
      surveiller && t(`À surveiller : ${surveiller}.`, `To watch: ${surveiller}.`),
      fragiles && plusieurs('majeur', 'redhibitoire') ? t(`Points fragiles : ${fragiles}.`, `Weak points: ${fragiles}.`) : fragiles && t(`Point fragile : ${fragiles}.`, `Weak point: ${fragiles}.`),
      lacunes.length > 0 && t(`Lecture partielle, faute de données : ${lacunes.join(' ; ')}.`, `Partial reading, for lack of data: ${lacunes.join('; ')}.`),
    ),
    op && connu('op_levier') && t(`L'opération envisagée (${r('op_montant')} sur ${r('op_duree')}) porterait le levier de ${r('levier')} à ${r('op_levier')}.`, `The proposed transaction (${r('op_montant')} over ${r('op_duree')}) would move leverage from ${r('levier')} to ${r('op_levier')}.`),
  );

  // 2 ---------------------------------------------------------------- contrepartie et activité
  const pc = a.dossier.procedures, ann = a.dossier.annexes, seg = ann?.segments.liste ?? [];
  const tries = seg.map(s => ({ s, part: v(`part_seg_${s.id}`), evol: evol(`seg_${s.id}`) })).filter(x => x.part !== null).sort((x, y) => y.part! - x.part!);
  const mouvants = tries.filter(x => x.evol !== null && x.part! > 0.03).sort((x, y) => y.evol! - x.evol!);
  const haut = mouvants[0], bas = mouvants.at(-1);
  const presentation = S('contrepartie',
    ann && lire(ann.activite),
    tries.length > 1 && phrases(
      t(`Premier secteur : ${lire(tries[0].s)}, avec ${r(`part_seg_${tries[0].s.id}`)} du chiffre d'affaires, devant ${lire(tries[1].s)} (${r(`part_seg_${tries[1].s.id}`)}).`, `Largest segment: ${lire(tries[0].s)}, with ${r(`part_seg_${tries[0].s.id}`)} of revenue, ahead of ${lire(tries[1].s)} (${r(`part_seg_${tries[1].s.id}`)}).`),
      haut && bas && haut !== bas && t(`Sur un an, le secteur le mieux orienté est ${lire(haut.s)} ({{evol_seg_${haut.s.id}_${N}}}) et le moins bien orienté ${lire(bas.s)} ({{evol_seg_${bas.s.id}_${N}}}).`, `Year on year, the best-performing segment is ${lire(haut.s)} ({{evol_seg_${haut.s.id}_${N}}}) and the weakest ${lire(bas.s)} ({{evol_seg_${bas.s.id}_${N}}}).`),
    ),
    a.dossier.direct
      ? t("Les montants de cette fiche viennent des comptes déposés au registre et diffusés en données ouvertes. Aucun document n'est disponible à l'affichage.", 'The amounts in this memo come from accounts filed with the registry and released as open data. No document is available for display.')
      : t(`L'analyse porte sur les comptes consolidés du groupe, établis selon le référentiel IFRS. Si le crédit est porté par ${nom}, société de tête, ou par une filiale, les comptes sociaux de l'emprunteur et les garanties du groupe sont à examiner en complément.`, `The analysis covers the group's consolidated IFRS accounts. Whether the borrower is ${nom}, the parent company, or a subsidiary, its stand-alone accounts and any group guarantees should also be reviewed.`),
    pc.length ? t(`Le BODACC publie ${pc.length > 1 ? 'plusieurs annonces' : 'une annonce'} de procédure collective au nom de cette société, à lire dans la liste ci-dessous. Leur portée actuelle est à confirmer.`, `The BODACC (official gazette) carries ${pc.length > 1 ? 'several notices' : 'one notice'} of insolvency proceedings for this company, listed below. Their current relevance should be confirmed.`)
      : a.dossier.procedures_indisponibles ? t("Le BODACC n'a pas répondu lors de l'analyse : l'existence d'une procédure collective n'a pas pu être vérifiée.", 'The BODACC (official gazette) did not respond during the analysis: insolvency proceedings could not be checked.')
        : t('Aucune annonce de procédure collective au nom de cette société ne figure au BODACC à la date de collecte.', 'No insolvency notice for this company appears in the BODACC (official gazette) at the collection date.'),
  );

  // 3 ---------------------------------------------------------------- secteur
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

  // 5 ---------------------------------------------------------------- rentabilité
  const m0 = v('marge_ebe', P), m1 = v('marge_ebe'), ec = evol('ca'), ee = evol('ebe');
  const ecartOp = connu('res_op', 'rop_courant') ? v('res_op')! - v('rop_courant')! : 0;
  const rentabilite = S('rentabilite',
    phrases(
      connu('ca') && t(`Le chiffre d'affaires s'élève à ${r('ca')}${enEvolution('ca')}.`, `Revenue amounts to ${r('ca')}${enEvolution('ca')}.`),
      connu('ca') && v('croissance', P) !== null && t(`L'évolution de l'exercice précédent était de ${r('croissance', P)}.`, `The previous year's change was ${r('croissance', P)}.`),
      !connu('ebe') && absent('ebe', t("La rentabilité d'exploitation ne peut pas être appréciée.", 'Operating profitability cannot be assessed.')),
      connu('ebe') && t(`L'EBE atteint ${r('ebe')}${enEvolution('ebe')}.`, `EBITDA reaches ${r('ebe')}${enEvolution('ebe')}.`),
      m0 !== null && m1 !== null && (Math.abs(m1 - m0) < 0.002
        ? t(`La marge d'EBE se maintient à ${r('marge_ebe')}, contre ${r('marge_ebe', P)} un an plus tôt.`, `The EBITDA margin holds at ${r('marge_ebe')}, against ${r('marge_ebe', P)} a year earlier.`)
        : m1 > m0 ? t(`La marge d'EBE s'améliore, à ${r('marge_ebe')}, contre ${r('marge_ebe', P)} un an plus tôt.`, `The EBITDA margin improves to ${r('marge_ebe')}, from ${r('marge_ebe', P)} a year earlier.`)
          : t(`La marge d'EBE se contracte, à ${r('marge_ebe')}, contre ${r('marge_ebe', P)} un an plus tôt.`, `The EBITDA margin narrows to ${r('marge_ebe')}, from ${r('marge_ebe', P)} a year earlier.`)),
      ec !== null && ee !== null && Math.abs(ee - ec) > 0.03 && (ee > ec
        ? t("L'EBE évolue plus favorablement que l'activité : les charges d'exploitation ont été contenues en proportion des ventes.", 'EBITDA is outperforming revenue: operating costs were contained relative to sales.')
        : t("L'EBE évolue moins favorablement que l'activité : les charges d'exploitation ont pesé davantage en proportion des ventes.", 'EBITDA is underperforming revenue: operating costs weighed more heavily relative to sales.')),
    ),
    phrases(
      Math.abs(ecartOp) > 0.1 * Math.abs(v('rop_courant') ?? 0) && (ecartOp < 0
        ? t(`Le résultat opérationnel (${r('res_op')}) reste inférieur au résultat opérationnel courant (${r('rop_courant')}) : des éléments non courants ont pesé sur l'exercice et doivent être expliqués.`, `Operating profit (${r('res_op')}) falls short of recurring operating profit (${r('rop_courant')}): non-recurring items weighed on the year and need to be explained.`)
        : t(`Le résultat opérationnel (${r('res_op')}) dépasse le résultat opérationnel courant (${r('rop_courant')}) : des éléments non courants ont soutenu l'exercice et doivent être expliqués.`, `Operating profit (${r('res_op')}) exceeds recurring operating profit (${r('rop_courant')}): non-recurring items supported the year and need to be explained.`)),
      connu('res_net') && (v('res_net')! < 0 ? t(`L'exercice se solde par une perte (${r('res_net')})`, `The year ends with a loss (${r('res_net')})`) : t(`L'exercice est bénéficiaire (${r('res_net')})`, `The year is profitable (${r('res_net')})`)) + (v('res_net', P) !== null ? t(`, après un résultat net de ${r('res_net', P)} l'exercice précédent.`, `, after net profit of ${r('res_net', P)} the previous year.`) : '.'),
      connu('roce') && (v('capitaux_propres') ?? 0) > 0 && t(`La rentabilité des capitaux employés, avant impôt, ressort à ${r('roce')}.`, `Pre-tax return on capital employed stands at ${r('roce')}.`),
    ),
  );

  // 6 ---------------------------------------------------------------- structure
  const lev = a.valeur('levier', N), l0 = v('levier', P), cSp = a.classe('levier'), cFfo = a.classe('ffo_dette'), brut = v('levier_brut'), bce = REPERES.bce;
  const nomClasse = (i: number) => lire(REPERES.sp.classes[i]).toLowerCase();
  const structure = S('structure',
    phrases(
      connu('capitaux_propres') ? (v('capitaux_propres')! < 0
        ? t(`Les capitaux propres sont négatifs, à ${r('capitaux_propres')} : le total des dettes dépasse celui des actifs.`, `Equity is negative, at ${r('capitaux_propres')}: total liabilities exceed total assets.`)
        : t(`Les capitaux propres s'établissent à ${r('capitaux_propres')} et financent ${r('autonomie')} du bilan`, `Equity stands at ${r('capitaux_propres')} and funds ${r('autonomie')} of the balance sheet`) + (v('autonomie', P) !== null ? t(`, contre ${r('autonomie', P)} un an plus tôt.`, `, against ${r('autonomie', P)} a year earlier.`) : '.'))
        : connu('autonomie') ? t(`Les capitaux propres financent ${r('autonomie')} du bilan.`, `Equity funds ${r('autonomie')} of the balance sheet.`) : absent('autonomie', t('Le poids des capitaux propres ne peut pas être apprécié.', 'The weight of equity cannot be assessed.')),
      connu('cp_tangibles') && v('capitaux_propres')! > 0 && v('cp_tangibles')! < 0 && t(`Hors écarts d'acquisition, ils seraient négatifs (${r('cp_tangibles')}) : la solidité du bilan dépend de la valeur des activités acquises.`, `Excluding goodwill it would be negative (${r('cp_tangibles')}): balance sheet strength relies on the value of acquired businesses.`),
    ),
    connu('dette_fin') ? phrases(
      t(`La dette brute, dettes de location comprises, s'élève à ${r('dette_fin')}, dont ${r('dette_ct')} à moins d'un an. Après déduction de la trésorerie (${r('tresorerie')}), la dette nette ressort à ${r('dette_nette')}`, `Gross debt, lease liabilities included, amounts to ${r('dette_fin')}, of which ${r('dette_ct')} falls due within one year. After deducting cash (${r('tresorerie')}), net debt stands at ${r('dette_nette')}`) + (v('dette_nette')! > 0 && (v('dette_nette', P) ?? 0) > 0 ? enEvolution('dette_nette') : '') + '.',
      lev.valeur === null ? t("Le levier n'est pas significatif, l'EBE étant négatif ou nul.", 'Leverage is not meaningful, as EBITDA is negative or nil.')
        : netTreso ? t(`Le groupe est en trésorerie nette.`, 'The group holds net cash.')
          : t(`Le levier s'établit à ${r('levier')}`, `Leverage stands at ${r('levier')}`) + (l0 === null ? '.' : t(`, contre ${r('levier', P)} un an plus tôt : l'endettement `, `, against ${r('levier', P)} a year earlier: indebtedness `) + (Math.abs(lev.valeur - l0) < 0.1 ? t("reste stable au regard de l'EBE.", 'is stable relative to EBITDA.') : lev.valeur > l0 ? t("s'alourdit au regard de l'EBE.", 'is increasing relative to EBITDA.') : t("s'allège au regard de l'EBE.", 'is easing relative to EBITDA.'))),
      connu('levier_ajuste') && t(`En réintégrant les créances cédées et sorties du bilan (${r('deconsolide')}), il atteint ${r('levier_ajuste')}.`, `Adding back receivables sold and derecognised (${r('deconsolide')}), it reaches ${r('levier_ajuste')}.`),
    ) : phrases(
      connu('gearing') && t(`Les dettes représentent ${r('gearing')} les capitaux propres.`, `Debt represents ${r('gearing')} equity.`),
      absent('dette_nette', t('Le levier (dette nette / EBE) ne peut pas être calculé.', 'Leverage (net debt / EBITDA) cannot be calculated.')),
    ),
    connu('ech_ct', 'ech_mt', 'part_ech_ct') ? phrases(
      t(`L'échéancier publié place ${r('part_ech_ct')} de la dette à moins d'un an et ${r('part_ech_mt')} entre un et cinq ans.`, `The published schedule shows ${r('part_ech_ct')} of debt due within one year and ${r('part_ech_mt')} in one to five years.`),
      connu('lignes_dispo') && t(`Les lignes de crédit confirmées non tirées s'élèvent à ${r('lignes_dispo')}.`, `Undrawn committed credit lines amount to ${r('lignes_dispo')}.`),
      connu('marge_covenant') && (v('marge_covenant')! > 1
        ? t(`Le covenant de levier (plafond de ${r('cov_max')}) est respecté sans tension, le groupe étant en trésorerie nette selon la définition du contrat.`, `The leverage covenant (ceiling of ${r('cov_max')}) is met without strain, as the group is net cash under the contractual definition.`)
        : t(`Le covenant de levier (plafond de ${r('cov_max')}, niveau constaté de ${r('cov_constate')} selon la définition du contrat) laisse une marge de ${r('marge_covenant')} avant dépassement.`, `The leverage covenant (ceiling of ${r('cov_max')}, actual level of ${r('cov_constate')} under the contractual definition) leaves headroom of ${r('marge_covenant')} before a breach.`)),
    ) : !a.dossier.direct && a.valeur('ech_ct', N).raison,
    cSp !== null && cFfo !== null && phrases(
      cSp === cFfo ? t(`Rapporté au barème public de S&P (volatilité standard), le profil financier se lit comme « ${nomClasse(cSp)} » sur les deux ratios principaux.`, `Against S&P's public scale (standard volatility), the financial risk profile reads as "${nomClasse(cSp)}" on both core ratios.`)
        : t(`Rapporté au barème public de S&P (volatilité standard), le profil financier se lit comme « ${nomClasse(cSp)} » sur le levier et « ${nomClasse(cFfo)} » sur le ratio FFO / dette.`, `Against S&P's public scale (standard volatility), the financial risk profile reads as "${nomClasse(cSp)}" on leverage and "${nomClasse(cFfo)}" on FFO / debt.`),
      brut !== null && brut > bce.levier && (brut > bce.exceptionnel
        ? t(`La dette brute (${r('levier_brut')} l'EBE) dépasse le repère au-delà duquel la BCE juge le levier exceptionnel.`, `Gross debt (${r('levier_brut')} EBITDA) exceeds the level the ECB regards as exceptionally high leverage.`)
        : t(`La dette brute (${r('levier_brut')} l'EBE) dépasse le repère retenu par la BCE pour les opérations à effet de levier.`, `Gross debt (${r('levier_brut')} EBITDA) exceeds the ECB's reference level for leveraged transactions.`)),
    ),
  );

  // 7 ---------------------------------------------------------------- flux
  const flux = S('flux',
    phrases(
      connu('caf') ? (v('caf')! < 0 ? t(`La capacité d'autofinancement est négative, à ${r('caf')}.`, `Cash flow before working capital is negative, at ${r('caf')}.`) : t(`La capacité d'autofinancement s'élève à ${r('caf')}${(v('caf', P) ?? 0) > 0 ? enEvolution('caf') : ''}.`, `Cash flow before working capital amounts to ${r('caf')}${(v('caf', P) ?? 0) > 0 ? enEvolution('caf') : ''}.`))
        : absent('caf', t("Le montant n'est pas repris, seuls les ratios fournis par la source sont affichés.", 'The amount is not provided; only the ratios supplied by the source are shown.')),
      connu('var_bfr', 'flux_exploitation') && (v('var_bfr')! > 0
        ? t(`Le besoin en fonds de roulement a consommé de la trésorerie (${r('var_bfr')}), et le flux d'exploitation ressort à ${r('flux_exploitation')}.`, `Working capital absorbed cash (${r('var_bfr')}), and operating cash flow comes to ${r('flux_exploitation')}.`)
        : t(`Le besoin en fonds de roulement a libéré de la trésorerie (variation de ${r('var_bfr')}), et le flux d'exploitation ressort à ${r('flux_exploitation')}.`, `Working capital released cash (change of ${r('var_bfr')}), and operating cash flow comes to ${r('flux_exploitation')}.`)),
      connu('var_bfr', 'flux_exploitation') && v('var_bfr')! < 0 && v('flux_exploitation')! > 0 && -v('var_bfr')! > 0.25 * v('flux_exploitation')! && t('Une part importante de ce flux vient donc du BFR et pourrait ne pas se reproduire.', 'A significant share of this cash flow therefore comes from working capital and may not recur.'),
    ),
    phrases(
      connu('flux_libre') && (Math.abs(v('flux_libre')!) < 0.001 * (v('ca') ?? 0)
        ? t(`Le flux d'exploitation couvre tout juste les investissements (${r('capex')}) et les intérêts : le flux libre est à l'équilibre (${r('flux_libre')}).`, `Operating cash flow just covers capital expenditure (${r('capex')}) and interest: free cash flow breaks even (${r('flux_libre')}).`)
        : v('flux_libre')! > 0
        ? t(`Après investissements (${r('capex')}), le flux libre est positif, à ${r('flux_libre')}.`, `After capital expenditure (${r('capex')}), free cash flow is positive, at ${r('flux_libre')}.`)
        : t(`Après investissements (${r('capex')}), le flux libre est négatif, à ${r('flux_libre')} : la différence a été financée par la trésorerie, la dette ou des cessions.`, `After capital expenditure (${r('capex')}), free cash flow is negative, at ${r('flux_libre')}: the gap was funded from cash, debt or disposals.`)),
      connu('flux_final', 'flux_libre') && (v('flux_final')! >= 0
        ? t(`Il couvre les loyers, les acquisitions et les dividendes de l'exercice, avec un solde de ${r('flux_final')}.`, `It covers the year's leases, acquisitions and dividends, leaving ${r('flux_final')}.`)
        : t(`Loyers, acquisitions et dividendes compris, le solde ressort à ${r('flux_final')}, financé hors exploitation.`, `Including leases, acquisitions and dividends, the balance is ${r('flux_final')}, funded from outside operations.`)),
    ),
    phrases(
      connu('couv_interets') && t(`L'EBE couvre ${r('couv_interets')} les charges d'intérêts.`, `EBITDA covers interest expense ${r('couv_interets')}.`),
      connu('couv_service') && (v('couv_service')! >= 1
        ? t(`Après impôts, il couvre ${r('couv_service')} les dettes à moins d'un an et les intérêts.`, `After tax, it covers debt due within one year plus interest ${r('couv_service')}.`)
        : t(`Après impôts, il ne couvre que ${r('couv_service')} les dettes à moins d'un an et les intérêts : une partie des échéances suppose un refinancement ou l'usage de la trésorerie.`, `After tax, it covers only ${r('couv_service')} of debt due within one year plus interest: part of the maturities relies on refinancing or cash on hand.`)),
      connu('dette_caf') ? detteCaf() : a.valeur('dette_caf', N).statut === 'non_significatif' && t("Le ratio dette / CAF n'est pas significatif, la CAF étant négative ou nulle.", 'The debt / cash flow ratio is not meaningful, as cash flow is negative or nil.'),
    ),
  );

  // 8 ---------------------------------------------------------------- liquidité
  const liquidite = S('liquidite',
    phrases(
      connu('couv_echeances') && (v('couv_echeances')! >= 1
        ? t(`La liquidité disponible (${r('liquidite_dispo')}) couvre ${r('couv_echeances')} les dettes financières à moins d'un an (${r('dette_ct')}).`, `Available liquidity (${r('liquidite_dispo')}) covers financial debt due within one year (${r('dette_ct')}) ${r('couv_echeances')}.`)
        : t(`La liquidité disponible (${r('liquidite_dispo')}) ${v('couv_echeances')! > 0.9 ? 'reste légèrement inférieure aux' : 'ne couvre pas les'} dettes financières à moins d'un an (${r('dette_ct')}) : le refinancement à court terme est un point clé.`, `Available liquidity (${r('liquidite_dispo')}) ${v('couv_echeances')! > 0.9 ? 'falls just short of' : 'does not cover'} financial debt due within one year (${r('dette_ct')}): short-term refinancing is a key issue.`)),
      connu('couv_echeances') && (connu('lignes_dispo') ? t(`Elle réunit la trésorerie (${r('tresorerie')}) et les lignes confirmées non tirées (${r('lignes_dispo')}).`, `It combines cash (${r('tresorerie')}) and undrawn committed lines (${r('lignes_dispo')}).`) : t("Elle se limite à la trésorerie : aucun montant de ligne confirmée non tirée n'est retenu.", 'It consists of cash only: no amount of undrawn committed lines is included.')),
    ),
    phrases(
      connu('bfr') ? (v('bfr')! < 0
        ? t(`Le cycle d'exploitation est une ressource (${r('bfr')}, soit ${r('bfr_jours')} de chiffre d'affaires) : les fournisseurs financent plus que les stocks et les créances clients. Un raccourcissement de leurs délais pèserait directement sur la trésorerie.`, `The operating cycle is a source of funds (${r('bfr')}, or ${r('bfr_jours')} of revenue): suppliers fund more than inventories and receivables. Shorter supplier terms would directly reduce cash.`)
        : t(`Le cycle d'exploitation représente un besoin de ${r('bfr')}, soit ${r('bfr_jours')} de chiffre d'affaires.`, `The operating cycle requires ${r('bfr')}, or ${r('bfr_jours')} of revenue.`))
        : connu('bfr_jours') && t(`Le BFR d'exploitation représente ${r('bfr_jours')} de chiffre d'affaires.`, `Trade working capital represents ${r('bfr_jours')} of revenue.`),
      a.valeur('stocks', N).statut === 'indisponible' && !a.dossier.direct && t("Aucun stock n'est présenté séparément au bilan : le BFR est calculé sur les créances clients et les dettes fournisseurs.", 'No inventories are shown separately on the balance sheet: working capital is based on trade receivables and payables.'),
      connu('fdr') && (v('fdr')! < 0 ? t(`Le fonds de roulement est négatif (${r('fdr')}) : une partie des actifs non courants est financée à court terme.`, `Net working capital is negative (${r('fdr')}): part of non-current assets is funded short term.`) : t(`Le fonds de roulement est positif (${r('fdr')}) : les ressources stables couvrent les actifs non courants.`, `Net working capital is positive (${r('fdr')}): long-term funds cover non-current assets.`)),
      connu('liquidite') && t(`L'actif courant représente ${r('liquidite')} le passif courant.`, `Current assets represent ${r('liquidite')} current liabilities.`),
    ) || absent('liquidite', t('La liquidité ne peut pas être appréciée à partir des données ouvertes.', 'Liquidity cannot be assessed from open data.')),
  );

  // 9 ---------------------------------------------------------------- sensibilité
  const ml = v('marge_levier');
  const sensibilite = S('sensibilite',
    connu('levier_b', 'couv_b') ? phrases(
      netTreso ? t("Le groupe étant en trésorerie nette, une baisse de l'EBE ne crée pas de tension sur l'endettement.", 'As the group holds net cash, a fall in EBITDA does not strain its debt profile.')
        : t(`Une baisse de l'EBE de ${r('choc_b')} porterait le levier à ${r('levier_b')} et ramènerait la couverture des intérêts à ${r('couv_b')}.`, `A ${r('choc_b')} fall in EBITDA would take leverage to ${r('levier_b')} and interest cover down to ${r('couv_b')}.`),
      !netTreso && ml !== null && (ml > 0 ? t(`À dette inchangée, l'EBE pourrait baisser de ${r('marge_levier')} avant que le levier n'atteigne le seuil élevé de la grille (${r('seuil_levier')}).`, `At constant debt, EBITDA could fall by ${r('marge_levier')} before leverage reaches the high threshold of the grid (${r('seuil_levier')}).`)
        : t(`Le levier dépasse déjà le seuil élevé de la grille (${r('seuil_levier')}) : le dossier n'a pas de marge avant toute dégradation.`, `Leverage already exceeds the high threshold of the grid (${r('seuil_levier')}): there is no headroom before any deterioration.`)),
      connu('couv_combine') && t(`Une hausse des taux d'un point coûterait ${r('cout_hausse_taux')} par an sur la dette à taux variable.`, `A one-point rate increase would cost ${r('cout_hausse_taux')} a year on floating-rate debt.`),
    ) : v('ebe') !== null && v('ebe')! <= 0 ? t("L'EBE étant négatif, les scénarios de baisse n'ont pas de sens : la question est celle du retour à l'équilibre et de son financement.", 'With negative EBITDA, downside scenarios are not meaningful: the question is how and when the company returns to break-even, and how this is funded.')
      : t('Les données disponibles ne permettent pas de mesurer la sensibilité du levier ou de la couverture des intérêts.', 'The available data do not allow leverage or interest cover to be stress-tested.'),
    op && connu('op_levier', 'op_couv_interets') ? phrases(
      t(`L'opération envisagée porte sur ${r('op_montant')}, remboursables sur ${r('op_duree')} au taux de ${r('op_taux')}, soit un service annuel de ${r('op_service')}.`, `The proposed transaction amounts to ${r('op_montant')}, repayable over ${r('op_duree')} at ${r('op_taux')}, i.e. annual debt service of ${r('op_service')}.`),
      t(`Le levier passerait de ${r('levier')} à ${r('op_levier')}, et la couverture des intérêts de ${r('couv_interets')} à ${r('op_couv_interets')}.`, `Leverage would move from ${r('levier')} to ${r('op_levier')}, and interest cover from ${r('couv_interets')} to ${r('op_couv_interets')}.`),
      ...(['levier', 'couverture'] as const).map(id => {
        const mesure = id === 'levier' ? 'levier' : 'couv_interets', avant = a.niveauDe(id, v(mesure)), apres = a.niveauDe(id, v(`op_${mesure}`)), nomme = id === 'levier' ? t('Le levier', 'Leverage') : t('La couverture des intérêts', 'Interest cover');
        return apres && avant !== apres && apres !== 'conforme' && (apres === 'vigilance' ? t(`${nomme} passerait le seuil de vigilance de la grille.`, `${nomme} would cross the watch threshold of the grid.`) : t(`${nomme} passerait le seuil le plus élevé de la grille.`, `${nomme} would cross the highest threshold of the grid.`));
      }),
      connu('op_levier_b') && t(`Si l'EBE baissait en plus de ${r('choc_b')}, le levier atteindrait ${r('op_levier_b')}.`, `If EBITDA also fell by ${r('choc_b')}, leverage would reach ${r('op_levier_b')}.`),
    ) : t("Ce mémo décrit le risque de la société, il ne propose pas de décision : celle-ci dépend d'une opération, de son objet et de ses garanties. Un montant, une durée et un taux saisis ci-dessous suffisent pour mesurer l'effet d'un projet sur les ratios.", "This memo describes the company's risk and does not propose a decision: that depends on a transaction, its purpose and its collateral. Entering an amount, a term and a rate below is enough to measure the effect of a project on the ratios."),
  );

  // 10 --------------------------------------------------------------- risques
  const n = a.alertes().length;
  const risques = S('risques', n
    ? t("Les signaux ci-dessous sont déclenchés par des règles explicites, dont les seuils sont affichés. Ils appellent une vérification par l'analyste. Un facteur d'atténuation n'apparaît que s'il est vérifié par les chiffres.", 'The signals below are triggered by explicit rules, whose thresholds are shown. They must be checked by the analyst. A mitigant only appears when the figures confirm it.')
    : t("Aucune règle d'alerte n'est déclenchée sur l'exercice analysé. L'analyse ne dispense pas d'un examen des éléments absents des comptes : gouvernance, concurrence, litiges, perspectives.", 'No alert rule is triggered for the year analysed. This does not replace a review of matters not shown in the accounts: governance, competition, litigation, outlook.'));

  // 11 --------------------------------------------------------------- limites
  const limites = a.dossier.direct
    ? S('limites', t("Cette fiche repose sur les ratios et montants calculés par le jeu de données ouvert INPI-BCE. Les montants détaillés du bilan n'y figurent pas, et aucun document n'a été relu.", 'This memo relies on ratios and amounts computed by the INPI-BCE open dataset. Detailed balance sheet amounts are not included, and no document was reviewed.'),
      a.dossier.perimetre === 'consolidé' && t("Pour des comptes consolidés, le jeu de données ne fournit pas d'EBE fiable : le champ est écarté et l'endettement n'est pas évalué.", 'For consolidated accounts, the dataset does not provide reliable EBITDA: the field is discarded and indebtedness is not assessed.'),
      t("Les comptes couverts par une déclaration de confidentialité n'apparaissent pas.", 'Accounts covered by a confidentiality declaration do not appear.'))
    : S('limites', t('Les montants des états financiers viennent des balises posées par la société dans son document officiel. Les secteurs, l\'échéancier, les lignes de crédit, les covenants et les faits marquants viennent de passages choisis dans ce même document. Chaque chiffre a été relu dans la page affichée.', 'Financial statement amounts come from the tags placed by the company in its official document. Segments, maturity schedule, credit lines, covenants and key facts come from selected passages of the same document. Every figure was re-read on the page displayed.'),
      t("Les seuils des signaux sont indicatifs et identiques pour tous les secteurs. Les ratios approchent les définitions des agences et des contrats de crédit sans les reproduire. Les engagements hors bilan, les litiges, la gouvernance et les prévisions de la direction ne sont pas analysés.", 'Signal thresholds are indicative and identical across industries. Ratios approximate, but do not replicate, the definitions used by rating agencies and credit agreements. Off-balance sheet commitments, litigation, governance and management forecasts are not analysed.'));

  return [synthese, presentation, environnement, rentabilite, structure, flux, liquidite, sensibilite, risques, limites];
}
