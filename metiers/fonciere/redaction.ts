import type { Plume, TexteMetier } from '../../src/engine/plume';

/** Foncière : loyers, valeur du patrimoine, dette comparée à cette valeur, couverture des intérêts. */
export default function (h: Plume): TexteMetier {
  const { nom, v, r, connu, phrases, enEvolution, contre, absent, resultat, echeancier, liquidite: disponible, t } = h;
  const patrimoine = connu('ltv')
    ? t(`La dette nette (${r('dette_nette')}) représente ${r('ltv')} de la valeur du patrimoine, estimée à ${r('patrimoine')}.`, `Net debt (${r('dette_nette')}) represents ${r('ltv')} of portfolio value, estimated at ${r('patrimoine')}.`)
    : connu('dette_nette') && t(`La dette nette s'élève à ${r('dette_nette')} ; la valeur du patrimoine manque pour en juger le poids.`, `Net debt amounts to ${r('dette_nette')}; portfolio value is missing to assess its weight.`);
  const synthese = [phrases(
    connu('ca') && t(`${nom} encaisse ${r('ca')} de loyers bruts sur l'exercice ${r('exercice')}${enEvolution('ca')}.`, `${nom} earned gross rents of ${r('ca')} in ${r('exercice')}${enEvolution('ca')}.`),
    connu('occupation') && t(`Le patrimoine est occupé à ${r('occupation')}.`, `The portfolio is ${r('occupation')} occupied.`),
    patrimoine, connu('couv_interets') && t(`L'EBITDA couvre ${r('couv_interets')} les frais financiers.`, `EBITDA covers financial expenses ${r('couv_interets')}.`))];
  const rentabilite = [
    phrases(
      connu('ca') ? t(`Les loyers bruts s'élèvent à ${r('ca')}${enEvolution('ca')}.`, `Gross rents amount to ${r('ca')}${enEvolution('ca')}.`) : absent('ca', t("L'activité ne peut pas être appréciée.", 'Activity cannot be assessed.')),
      connu('loyers_constants') && t(`À périmètre constant, ils évoluent de ${r('loyers_constants')}.`, `On a like-for-like basis, they changed by ${r('loyers_constants')}.`),
      connu('marge_loyers') && t(`Après charges d'immeubles, il en reste ${r('marge_loyers')}.`, `After property expenses, ${r('marge_loyers')} remains.`),
      connu('ebe') && t(`L'EBITDA atteint ${r('ebe')}${enEvolution('ebe')}${connu('ratio_frais') ? `, après des frais de structure de ${r('ratio_frais')} des loyers` : ''}.`, `EBITDA reaches ${r('ebe')}${enEvolution('ebe')}${connu('ratio_frais') ? `, after overheads equal to ${r('ratio_frais')} of rents` : ''}.`),
    ),
    phrases(
      connu('occupation') && t(`Le taux d'occupation s'établit à ${r('occupation')}${contre('occupation')}`, `Occupancy stands at ${r('occupation')}${contre('occupation')}`) + (connu('maturite_baux') ? t(`, et les baux courent en moyenne encore ${r('maturite_baux')}.`, `, and leases run for another ${r('maturite_baux')} on average.`) : '.'),
      connu('res_recurrent') && t(`Une fois les frais financiers payés, il reste ${r('res_recurrent')} avant impôt.`, `Once financial expenses are paid, ${r('res_recurrent')} remains before tax.`),
      connu('juste_valeur') && (v('juste_valeur')! < 0 ? t(`La valeur des immeubles a baissé de façon comptable (${r('juste_valeur')}), sans effet sur la trésorerie.`, `Property values fell in the accounts (${r('juste_valeur')}), with no cash effect.`) : t(`La valeur des immeubles a progressé de ${r('juste_valeur')} : ce gain comptable n'est pas encaissé.`, `Property values rose by ${r('juste_valeur')}: this accounting gain is not received in cash.`)),
      resultat(),
    ),
  ];
  const structure = [
    phrases(
      connu('patrimoine') && t(`Le patrimoine est évalué à ${r('patrimoine')}, hors droits${enEvolution('patrimoine')}.`, `The portfolio is valued at ${r('patrimoine')}, excluding duties${enEvolution('patrimoine')}.`),
      connu('capitaux_propres', 'autonomie') && t(`Les capitaux propres financent ${r('autonomie')} du bilan${contre('autonomie')}.`, `Equity funds ${r('autonomie')} of the balance sheet${contre('autonomie')}.`),
      h.detteBrute(),
    ),
    phrases(
      connu('ltv') ? t(`Rapportée à la valeur du patrimoine, la dette nette donne une LTV de ${r('ltv')}${contre('ltv')}.`, `Relative to portfolio value, net debt gives an LTV of ${r('ltv')}${contre('ltv')}.`) : absent('patrimoine', t('Le ratio de dette sur valeur (LTV) ne peut pas être calculé : une expertise est à demander.', 'The loan-to-value ratio (LTV) cannot be calculated: an appraisal should be requested.')),
      connu('marge_ltv') && t(`Les contrats de crédit plafonnent ce ratio à ${r('cov_ltv_max')} : les valeurs pourraient baisser de ${r('marge_ltv')} avant ce plafond.`, `Credit agreements cap this ratio at ${r('cov_ltv_max')}: values could fall by ${r('marge_ltv')} before reaching it.`),
      connu('levier') && t(`La dette nette représente ${r('levier')} l'EBITDA, un multiple à lire au regard d'actifs de très longue durée.`, `Net debt represents ${r('levier')} EBITDA, a multiple that must be read against long-lived property assets.`),
    ),
    phrases(
      connu('maturite_dette') && t(`La dette a une maturité moyenne de ${r('maturite_dette')}`, `Debt has an average maturity of ${r('maturite_dette')}`) + (connu('cout_moyen_dette') ? t(` et coûte en moyenne ${r('cout_moyen_dette')}.`, ` and costs ${r('cout_moyen_dette')} on average.`) : '.'),
      connu('part_couverte') && t(`Elle est protégée contre une hausse des taux à hauteur de ${r('part_couverte')}.`, `It is ${r('part_couverte')} protected against higher rates.`),
    ),
  ];
  const flux = [phrases(
    connu('couv_interets') ? t(`L'EBITDA couvre ${r('couv_interets')} les frais financiers${contre('couv_interets')}.`, `EBITDA covers financial expenses ${r('couv_interets')}${contre('couv_interets')}.`) : absent('couv_interets', t('La couverture des intérêts ne peut pas être appréciée.', 'Interest cover cannot be assessed.')),
    connu('icr_publie', 'cov_icr_min') && t(`La société publie un ratio de ${r('icr_publie')}, pour un plancher contractuel de ${r('cov_icr_min')}.`, `The company reports a ratio of ${r('icr_publie')}, against a contractual floor of ${r('cov_icr_min')}.`),
  ), phrases(
    connu('flux_exploitation') && t(`L'exploitation dégage ${r('flux_exploitation')} de trésorerie${contre('flux_exploitation')}.`, `Operations generate ${r('flux_exploitation')} of cash${contre('flux_exploitation')}.`),
    connu('capex') && t(`Les investissements s'élèvent à ${r('capex')}${connu('cessions') ? `, financés en partie par ${r('cessions')} de cessions` : ''}.`, `Capital expenditure amounts to ${r('capex')}${connu('cessions') ? `, partly funded by ${r('cessions')} of disposals` : ''}.`),
    connu('flux_libre') && (v('flux_libre')! >= 0 ? t(`Après intérêts et investissements nets, il reste ${r('flux_libre')}.`, `After interest and net investment, ${r('flux_libre')} remains.`) : t(`Après intérêts et investissements nets, le solde est négatif, à ${r('flux_libre')} : il a été financé par la dette ou la trésorerie.`, `After interest and net investment, the balance is negative, at ${r('flux_libre')}: it was funded by debt or cash.`)),
    connu('dividendes') && t(`Les dividendes versés atteignent ${r('dividendes')}.`, `Dividends paid amount to ${r('dividendes')}.`),
  )];
  const liquidite = [disponible() || absent('liquidite_dispo', t('La liquidité ne peut pas être appréciée.', 'Liquidity cannot be assessed.')), echeancier()];
  const mv = v('marge_valeur');
  const sensibilite = [connu('ltv_b', 'couv_b') ? phrases(
    t(`Une baisse de ${r('choc_b')} des valeurs porterait la LTV à ${r('ltv_b')}. La même baisse de l'EBITDA ramènerait la couverture des intérêts à ${r('couv_b')}.`, `A ${r('choc_b')} fall in values would take LTV to ${r('ltv_b')}. The same fall in EBITDA would bring interest cover down to ${r('couv_b')}.`),
    mv !== null && (mv > 0 ? t(`À dette inchangée, les valeurs pourraient baisser de ${r('marge_valeur')} avant le seuil élevé de la grille (${r('seuil_ltv')}).`, `At constant debt, values could fall by ${r('marge_valeur')} before the high threshold of the grid (${r('seuil_ltv')}).`) : t(`La LTV dépasse déjà le seuil élevé de la grille (${r('seuil_ltv')}).`, `LTV already exceeds the high threshold of the grid (${r('seuil_ltv')}).`)),
    connu('cout_hausse_taux') && t(`Une hausse des taux d'un point coûterait ${r('cout_hausse_taux')} par an sur la part de dette non couverte.`, `A one-point rate rise would cost ${r('cout_hausse_taux')} a year on the unhedged share of debt.`),
  ) : connu('couv_b') ? t(`Une baisse de ${r('choc_b')} de l'EBITDA ramènerait la couverture des intérêts à ${r('couv_b')}. La valeur du patrimoine manque pour tester la LTV.`, `A ${r('choc_b')} fall in EBITDA would bring interest cover down to ${r('couv_b')}. Portfolio value is missing to test LTV.`)
    : t('Les données disponibles ne permettent pas de mesurer la sensibilité de la LTV ou de la couverture des intérêts.', 'The available data do not allow LTV or interest cover to be stress-tested.')];
  return { synthese, parties: { rentabilite, structure, flux, liquidite }, sensibilite };
}
