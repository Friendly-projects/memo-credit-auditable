import type { Plume, TexteMetier } from '../../src/engine/plume';

/** Promotion : visibilité donnée par le carnet, marge des programmes, stocks à financer, dette courte. */
export default function (h: Plume): TexteMetier {
  const { nom, v, r, connu, phrases, enEvolution, contre, absent, netTreso, resultat, echeancier, covenant, liquidite, t } = h;
  const synthese = [phrases(
    connu('ca') && t(`${nom} réalise un chiffre d'affaires de ${r('ca')} sur l'exercice ${r('exercice')}${enEvolution('ca')}.`, `${nom} generated revenue of ${r('ca')} in ${r('exercice')}${enEvolution('ca')}.`),
    connu('backlog_an') && t(`Son carnet de commandes (${r('backlog')}) représente ${r('backlog_an')} d'activité.`, `Its order backlog (${r('backlog')}) represents ${r('backlog_an')} of activity.`),
    connu('marge_op') && t(`La marge opérationnelle courante s'établit à ${r('marge_op')}.`, `The recurring operating margin stands at ${r('marge_op')}.`),
    netTreso ? t(`La trésorerie dépasse la dette : la dette nette ressort à ${r('dette_nette')}.`, `Cash exceeds debt: net debt stands at ${r('dette_nette')}.`)
      : connu('levier') && t(`La dette nette, locations comprises, atteint ${r('dette_nette')}, soit ${r('levier')} l'EBE.`, `Net debt, leases included, amounts to ${r('dette_nette')}, or ${r('levier')} EBITDA.`))];
  const rentabilite = [
    phrases(
      connu('ca') ? t(`Le chiffre d'affaires, constaté à l'avancement des chantiers, s'élève à ${r('ca')}${enEvolution('ca')}.`, `Revenue, recognised as construction progresses, amounts to ${r('ca')}${enEvolution('ca')}.`) : absent('ca', t("L'activité ne peut pas être appréciée.", 'Activity cannot be assessed.')),
      connu('reservations') && t(`Les réservations de logements atteignent ${r('reservations')}${enEvolution('reservations')}.`, `Residential orders reach ${r('reservations')}${enEvolution('reservations')}.`),
      connu('backlog') ? t(`Le carnet de commandes s'établit à ${r('backlog')}${connu('backlog_an') ? `, soit ${r('backlog_an')} d'activité au rythme actuel` : ''}.`, `The order backlog stands at ${r('backlog')}${connu('backlog_an') ? `, or ${r('backlog_an')} of activity at the current pace` : ''}.`) : absent('backlog', t("La visibilité sur l'activité à venir est à demander.", 'Visibility on future activity should be requested.')),
    ),
    phrases(
      connu('ebe') && t(`L'EBE atteint ${r('ebe')}`, `EBITDA reaches ${r('ebe')}`) + (connu('marge_ebe') ? t(`, soit ${r('marge_ebe')} du chiffre d'affaires${contre('marge_ebe')}.`, `, or ${r('marge_ebe')} of revenue${contre('marge_ebe')}.`) : '.'),
      connu('marge_op') && t(`La marge opérationnelle courante passe à ${r('marge_op')}${contre('marge_op')}.`, `The recurring operating margin moves to ${r('marge_op')}${contre('marge_op')}.`),
      connu('res_op', 'rop_courant') && v('res_op')! < v('rop_courant')! - 0.2 * Math.abs(v('rop_courant')!) && t(`Des charges non courantes creusent l'écart avec le résultat opérationnel (${r('res_op')}) et doivent être expliquées.`, `Non-recurring charges widen the gap with operating profit (${r('res_op')}) and need to be explained.`),
      resultat(),
    ),
  ];
  const structure = [
    phrases(
      connu('capitaux_propres', 'autonomie') && t(`Les capitaux propres s'établissent à ${r('capitaux_propres')} et financent ${r('autonomie')} du bilan${contre('autonomie')}.`, `Equity stands at ${r('capitaux_propres')} and funds ${r('autonomie')} of the balance sheet${contre('autonomie')}.`),
      connu('dette_fin') ? h.detteBrute(', locations comprises,', ', leases included,') + (connu('dette_nette') ? t(` Après trésorerie, la dette nette ressort à ${r('dette_nette')}${contre('dette_nette')}.`, ` After cash, net debt stands at ${r('dette_nette')}${contre('dette_nette')}.`) : '') : absent('dette_nette', t("L'endettement ne peut pas être apprécié.", 'Indebtedness cannot be assessed.')),
      connu('dette_hors_loyers') && t(`Hors dettes de location, elle est de ${r('dette_hors_loyers')}.`, `Excluding lease liabilities, it is ${r('dette_hors_loyers')}.`),
      connu('levier') && t(`Le ratio dette nette / EBE atteint ${r('levier')}${contre('levier')}.`, `Net debt / EBITDA reaches ${r('levier')}${contre('levier')}.`),
    ),
    phrases(echeancier(), covenant()),
  ];
  const cycle = [phrases(
    connu('stocks') && t(`Les stocks de terrains et de programmes s'élèvent à ${r('stocks')}${enEvolution('stocks')}`, `Land and project inventories amount to ${r('stocks')}${enEvolution('stocks')}`) + (connu('stocks_jours') ? t(`, soit ${r('stocks_jours')} de chiffre d'affaires.`, `, or ${r('stocks_jours')} of revenue.`) : '.'),
    connu('bfr') && t(`Après créances et dettes fournisseurs, le besoin d'exploitation atteint ${r('bfr')}`, `After receivables and payables, working capital needs reach ${r('bfr')}`) + (connu('bfr_ca') ? t(`, soit ${r('bfr_ca')} de l'activité${contre('bfr_ca')}.`, `, or ${r('bfr_ca')} of activity${contre('bfr_ca')}.`) : '.'),
    connu('dette_stocks') && v('dette_stocks')! > 0 && t(`La dette nette hors locations finance ${r('dette_stocks')} des stocks ; le reste vient des acquéreurs, des fournisseurs et des capitaux propres.`, `Net debt excluding leases funds ${r('dette_stocks')} of inventories; the rest comes from buyers, suppliers and equity.`),
    connu('bfr_publie') && t(`Le groupe publie un BFR de ${r('bfr_publie')}, qui tient compte d'autres postes comme les avances des acquéreurs.`, `The group reports working capital of ${r('bfr_publie')}, which includes other items such as buyer advances.`),
  ) || absent('bfr', t('Le cycle des programmes ne peut pas être apprécié.', 'The project cycle cannot be assessed.'))];
  const flux = [phrases(
    connu('var_bfr', 'flux_exploitation') && (v('var_bfr')! > 0
      ? t(`Les programmes ont consommé de la trésorerie (${r('var_bfr')}), et le flux d'exploitation ressort à ${r('flux_exploitation')}.`, `Projects absorbed cash (${r('var_bfr')}), and operating cash flow comes to ${r('flux_exploitation')}.`)
      : t(`La réduction du besoin d'exploitation a libéré de la trésorerie (variation de ${r('var_bfr')}), et le flux d'exploitation ressort à ${r('flux_exploitation')}. Cet apport vient du déstockage et cessera avec lui.`, `Lower working capital released cash (change of ${r('var_bfr')}), and operating cash flow comes to ${r('flux_exploitation')}. This comes from running down inventories and will end with it.`)),
    connu('flux_libre') && t(`Après investissements et loyers, il reste ${r('flux_libre')}.`, `After capital expenditure and leases, ${r('flux_libre')} remains.`),
    connu('couv_interets') && t(`L'EBE couvre ${r('couv_interets')} les charges financières.`, `EBITDA covers finance costs ${r('couv_interets')}.`),
  ), liquidite() || absent('liquidite_dispo', t('La liquidité ne peut pas être appréciée.', 'Liquidity cannot be assessed.'))];
  const ml = v('marge_levier'), positif = (v('ebe_b') ?? 0) > 0;
  const sensibilite = [connu('ebe_b') ? phrases(
    t(`Une marge plus faible de ${r('choc_b')} du chiffre d'affaires ramènerait l'EBE de ${r('ebe')} à ${r('ebe_b')}.`, `A margin lower by ${r('choc_b')} of revenue would bring EBITDA from ${r('ebe')} to ${r('ebe_b')}.`),
    positif && connu('levier_b') ? t(`Le ratio dette nette / EBE passerait alors à ${r('levier_b')}${connu('couv_b') ? ` et la couverture des intérêts à ${r('couv_b')}` : ''}.`, `Net debt / EBITDA would then move to ${r('levier_b')}${connu('couv_b') ? ` and interest cover to ${r('couv_b')}` : ''}.`)
      : !positif && t("L'EBE deviendrait négatif : la dette ne pourrait plus être remboursée que par la vente des stocks.", 'EBITDA would turn negative: debt could then only be repaid by selling inventories.'),
    ml !== null && ml > 0 && t(`À dette inchangée, l'EBE pourrait baisser de ${r('marge_levier')} avant le seuil élevé de la grille (${r('seuil_levier')}).`, `At constant debt, EBITDA could fall by ${r('marge_levier')} before the high threshold of the grid (${r('seuil_levier')}).`),
    ml !== null && ml <= 0 && t(`Le levier dépasse déjà le seuil élevé de la grille (${r('seuil_levier')}).`, `Leverage already exceeds the high threshold of the grid (${r('seuil_levier')}).`),
  ) : t("Les données disponibles ne permettent pas de mesurer l'effet d'une baisse de marge.", 'The available data do not allow the effect of a lower margin to be measured.')];
  return { synthese, parties: { rentabilite, structure, cycle, flux }, sensibilite };
}
