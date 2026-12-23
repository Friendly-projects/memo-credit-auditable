import type { Plume, TexteMetier } from '../../src/engine/plume';

/** Banque : résultats, fonds propres, qualité des prêts, liquidité. Ni EBE ni levier d'entreprise. */
export default function (h: Plume): TexteMetier {
  const { P, nom, v, r, connu, phrases, enEvolution, contre, absent, resultat, t } = h;
  const synthese = [
    phrases(
      connu('ca') && t(`${nom} réalise un produit net bancaire de ${r('ca')} sur l'exercice ${r('exercice')}${enEvolution('ca')}.`, `${nom} generated net banking income of ${r('ca')} in ${r('exercice')}${enEvolution('ca')}.`),
      connu('coef_exploitation') && t(`Les frais de gestion en absorbent ${r('coef_exploitation')}.`, `Operating expenses absorb ${r('coef_exploitation')} of it.`),
      connu('res_net', 'roe') && t(`Le résultat net atteint ${r('res_net')}, soit ${r('roe')} des capitaux propres.`, `Net profit reaches ${r('res_net')}, or ${r('roe')} of equity.`),
      connu('cout_risque_rel') && t(`Le coût du risque représente ${r('cout_risque_rel')} des prêts à la clientèle.`, `The cost of risk represents ${r('cout_risque_rel')} of customer loans.`),
    ),
    phrases(
      connu('cet') && t(`Le ratio CET1 s'établit à ${r('cet')}`, `The CET1 ratio stands at ${r('cet')}`) + (connu('cet_exigence') ? t(`, pour une exigence de ${r('cet_exigence')}.`, `, against a requirement of ${r('cet_exigence')}.`) : '.'),
      connu('lcr') && t(`Le ratio de liquidité à court terme atteint ${r('lcr')}.`, `The liquidity coverage ratio reaches ${r('lcr')}.`),
    ),
  ];

  const c0 = v('coef_exploitation', P), c1 = v('coef_exploitation');
  const rentabilite = [
    phrases(
      connu('ca') ? t(`Le produit net bancaire s'élève à ${r('ca')}${enEvolution('ca')}.`, `Net banking income amounts to ${r('ca')}${enEvolution('ca')}.`) : absent('ca', t("L'activité ne peut pas être appréciée.", 'Activity cannot be assessed.')),
      connu('part_interets', 'part_commissions') && t(`La marge d'intérêts en apporte ${r('part_interets')} et les commissions ${r('part_commissions')} ; le reste vient surtout des activités de marché et d'assurance.`, `Net interest income contributes ${r('part_interets')} and fees ${r('part_commissions')}; the rest comes mainly from market and insurance activities.`),
      connu('frais') && t(`Les frais de gestion atteignent ${r('frais')}${enEvolution('frais')}.`, `Operating expenses reach ${r('frais')}${enEvolution('frais')}.`),
      c0 !== null && c1 !== null && (Math.abs(c1 - c0) < 0.002 ? t(`Le coefficient d'exploitation reste à ${r('coef_exploitation')}.`, `The cost / income ratio holds at ${r('coef_exploitation')}.`)
        : c1 < c0 ? t(`Le coefficient d'exploitation s'améliore, à ${r('coef_exploitation')}${contre('coef_exploitation')}.`, `The cost / income ratio improves to ${r('coef_exploitation')}${contre('coef_exploitation')}.`)
          : t(`Le coefficient d'exploitation se dégrade, à ${r('coef_exploitation')}${contre('coef_exploitation')}.`, `The cost / income ratio deteriorates to ${r('coef_exploitation')}${contre('coef_exploitation')}.`)),
    ),
    phrases(
      connu('rbe', 'cout_risque') && t(`Le résultat brut d'exploitation (${r('rbe')}) absorbe un coût du risque de ${r('cout_risque')}.`, `Gross operating income (${r('rbe')}) absorbs a cost of risk of ${r('cout_risque')}.`),
      resultat(),
      connu('roe') && t(`La rentabilité des capitaux propres comptables ressort à ${r('roe')}${contre('roe')}.`, `Return on book equity stands at ${r('roe')}${contre('roe')}.`),
    ),
  ];

  const solvabilite = [
    phrases(
      connu('capitaux_propres') && t(`Les capitaux propres s'établissent à ${r('capitaux_propres')}`, `Equity stands at ${r('capitaux_propres')}`) + (connu('levier_comptable') ? t(` et représentent ${r('levier_comptable')} du total du bilan.`, ` and represents ${r('levier_comptable')} of total assets.`) : '.'),
      connu('cp_tangibles') && t(`Hors écarts d'acquisition, il reste ${r('cp_tangibles')}.`, `Excluding goodwill, ${r('cp_tangibles')} remains.`),
    ),
    connu('cet') ? phrases(
      t(`Le ratio CET1, rapport entre les fonds propres de meilleure qualité et les actifs pondérés par les risques, atteint ${r('cet')}${contre('cet')}.`, `The CET1 ratio, the highest-quality capital divided by risk-weighted assets, reaches ${r('cet')}${contre('cet')}.`),
      connu('marge_cet') && t(`Au-dessus de l'exigence du superviseur, la marge représente ${r('marge_cet')} des actifs pondérés`, `The margin above the supervisory requirement is ${r('marge_cet')} of risk-weighted assets`) + (connu('coussin_cet') ? t(`, soit ${r('coussin_cet')} de fonds propres.`, `, or ${r('coussin_cet')} of capital.`) : '.'),
      connu('ratio_levier') && t(`Le ratio de levier réglementaire, sans pondération, s'établit à ${r('ratio_levier')}.`, `The regulatory leverage ratio, without risk weighting, stands at ${r('ratio_levier')}.`),
      v('cet', P) !== null && t("Les règles de calcul ont changé avec la réforme de Bâle : l'écart entre les deux exercices mêle l'activité et la réforme.", 'Calculation rules changed under the Basel reform: the gap between the two years mixes business and reform effects.'),
    ) : absent('cet', t('La solvabilité réglementaire figure dans le rapport sur les risques, à demander.', 'Regulatory solvency is in the risk report, to be requested.')),
  ];

  const actifs = [phrases(
    connu('prets_clients') && t(`Les prêts à la clientèle s'élèvent à ${r('prets_clients')}${enEvolution('prets_clients')}.`, `Customer loans amount to ${r('prets_clients')}${enEvolution('prets_clients')}.`),
    connu('cout_risque', 'cout_risque_rel') && t(`Le coût du risque atteint ${r('cout_risque')}, soit ${r('cout_risque_rel')} de ces prêts${contre('cout_risque_rel')}.`, `The cost of risk reaches ${r('cout_risque')}, or ${r('cout_risque_rel')} of these loans${contre('cout_risque_rel')}.`),
    connu('part_cout_risque') && t(`Il consomme ${r('part_cout_risque')} du résultat brut d'exploitation.`, `It consumes ${r('part_cout_risque')} of gross operating income.`),
  ), connu('taux_douteux') ? phrases(
    t(`Les encours douteux représentent ${r('taux_douteux')} du total${contre('taux_douteux')}.`, `Non-performing loans represent ${r('taux_douteux')} of the total${contre('taux_douteux')}.`),
    connu('taux_couverture') && t(`Ils sont couverts à hauteur de ${r('taux_couverture')} selon la définition de la banque.`, `They are covered at ${r('taux_couverture')} under the bank's own definition.`),
  ) : absent('taux_douteux', t('La qualité du portefeuille ne se lit ici que par le coût du risque.', 'Portfolio quality is only read here through the cost of risk.'))];

  const liquidite = [phrases(
    connu('depots_clients') && t(`Les dépôts de la clientèle atteignent ${r('depots_clients')}${enEvolution('depots_clients')}.`, `Customer deposits reach ${r('depots_clients')}${enEvolution('depots_clients')}.`),
    connu('credits_depots') && (v('credits_depots')! <= 1
      ? t(`Ils dépassent les prêts accordés : le ratio prêts / dépôts s'établit à ${r('credits_depots')}.`, `They exceed loans granted: the loan / deposit ratio stands at ${r('credits_depots')}.`)
      : t(`Les prêts les dépassent (ratio de ${r('credits_depots')}) : la différence est empruntée sur les marchés.`, `Loans exceed them (ratio of ${r('credits_depots')}): the difference is borrowed on the markets.`)),
  ), connu('lcr') ? phrases(
    t(`La banque détient assez d'actifs liquides pour couvrir ${r('lcr')} des sorties d'un mois de crise simulée${contre('lcr')}.`, `The bank holds enough liquid assets to cover ${r('lcr')} of outflows in a simulated month of stress${contre('lcr')}.`),
    connu('nsfr') && t(`Le ratio de financement stable à un an atteint ${r('nsfr')}.`, `The one-year stable funding ratio reaches ${r('nsfr')}.`),
    connu('liquidite_reserve') && t(`La réserve de liquidité immédiatement mobilisable s'élève à ${r('liquidite_reserve')}.`, `The immediately available liquidity reserve amounts to ${r('liquidite_reserve')}.`),
  ) : absent('lcr', t('Les ratios de liquidité figurent dans le rapport sur les risques, à demander.', 'Liquidity ratios are in the risk report, to be requested.'))];

  const sensibilite = [connu('rai_b', 'absorption') ? phrases(
    t(`Si le coût du risque augmentait de ${r('choc_b')}, le résultat avant impôt passerait de ${r('res_avant_impot')} à ${r('rai_b')}.`, `If the cost of risk rose by ${r('choc_b')}, pre-tax income would move from ${r('res_avant_impot')} to ${r('rai_b')}.`),
    t(`Les résultats de l'exercice peuvent absorber ${r('absorption')} le coût du risque constaté avant une perte.`, `This year's earnings can absorb ${r('absorption')} the actual cost of risk before a loss.`),
    connu('coussin_annees') && t(`Au-delà, les fonds propres CET supérieurs à l'exigence représentent ${r('coussin_annees')} de coût du risque.`, `Beyond that, CET capital above the requirement represents ${r('coussin_annees')} of cost of risk.`),
  ) : t('Les données disponibles ne permettent pas de mesurer la sensibilité au coût du risque.', 'The available data do not allow sensitivity to the cost of risk to be measured.')];
  return { synthese, parties: { rentabilite, solvabilite, actifs, liquidite }, sensibilite };
}
