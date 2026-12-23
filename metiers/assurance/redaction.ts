import type { Plume, TexteMetier } from '../../src/engine/plume';

/** Assurance : marge sur les contrats, solvabilité réglementaire, dette de tête, placements. */
export default function (h: Plume): TexteMetier {
  const { nom, v, r, connu, phrases, enEvolution, contre, absent, resultat, echeancier, t } = h;
  const synthese = [
    phrases(
      connu('ca') && t(`${nom} réalise ${r('ca')} de revenus sur l'exercice ${r('exercice')}${enEvolution('ca')}.`, `${nom} generated revenues of ${r('ca')} in ${r('exercice')}${enEvolution('ca')}.`),
      connu('res_net', 'roe') && t(`Le résultat net atteint ${r('res_net')}, soit ${r('roe')} des capitaux propres.`, `Net profit reaches ${r('res_net')}, or ${r('roe')} of equity.`),
      connu('ratio_combine') && t(`En assurance dommages, sinistres et frais absorbent ${r('ratio_combine')} des primes.`, `In non-life insurance, claims and expenses absorb ${r('ratio_combine')} of premiums.`),
    ),
    phrases(
      connu('solvabilite') && t(`Le ratio Solvabilité II, qui compare les fonds propres au capital exigé, s'établit à ${r('solvabilite')}.`, `The Solvency II ratio, which compares own funds with required capital, stands at ${r('solvabilite')}.`),
      connu('dette_fin', 'dette_cp') && t(`La dette de financement (${r('dette_fin')}) représente ${r('dette_cp')} des ressources durables.`, `Financing debt (${r('dette_fin')}) represents ${r('dette_cp')} of long-term capital.`),
    ),
  ];
  const rentabilite = [
    phrases(
      connu('ca') ? t(`Les revenus s'élèvent à ${r('ca')}${enEvolution('ca')}.`, `Revenues amount to ${r('ca')}${enEvolution('ca')}.`) : absent('ca', t("L'activité ne peut pas être appréciée.", 'Activity cannot be assessed.')),
      connu('res_assurance') && t(`Les contrats d'assurance dégagent un résultat de ${r('res_assurance')}, réassurance comprise${contre('res_assurance')}.`, `Insurance contracts yield a result of ${r('res_assurance')}, reinsurance included${contre('res_assurance')}.`),
      connu('poids_charges') && t(`Les charges nettes de réassurance représentent ${r('poids_charges')} des revenus d'assurance, toutes branches confondues.`, `Expenses net of reinsurance represent ${r('poids_charges')} of insurance revenue, all lines combined.`),
    ),
    phrases(
      connu('ratio_combine') && t(`Le ratio combiné publié en dommages atteint ${r('ratio_combine')}${contre('ratio_combine')}.`, `The reported non-life combined ratio is ${r('ratio_combine')}${contre('ratio_combine')}.`) + ' ' + (v('ratio_combine')! < 1 ? t('Sous cent pour cent, la branche gagne sur ses contrats avant même les produits financiers.', 'Below one hundred per cent, the business earns an underwriting profit before any investment income.') : t('Au-dessus de cent pour cent, la branche perd sur ses contrats et dépend de ses produits financiers.', 'Above one hundred per cent, the business loses on its contracts and relies on investment income.')),
      connu('res_financier') && t(`Le résultat financier s'établit à ${r('res_financier')}.`, `The financial result stands at ${r('res_financier')}.`),
    ),
    phrases(
      resultat(),
      connu('res_cede') && v('res_cede')! > 0.1 * Math.abs(v('res_net') ?? 0) && t(`Il comprend ${r('res_cede')} d'activités cédées, qui ne se reproduiront pas.`, `It includes ${r('res_cede')} from discontinued operations, which will not recur.`),
      connu('roe') && t(`La rentabilité des capitaux propres comptables ressort à ${r('roe')}${contre('roe')}.`, `Return on book equity stands at ${r('roe')}${contre('roe')}.`),
    ),
  ];
  const solvabilite = [
    connu('solvabilite') ? phrases(
      t(`Le ratio Solvabilité II atteint ${r('solvabilite')}${contre('solvabilite')}.`, `The Solvency II ratio reaches ${r('solvabilite')}${contre('solvabilite')}.`),
      connu('marge_solva') && (v('marge_solva')! > 0 ? t(`Les fonds propres dépassent donc le capital exigé de ${r('marge_solva')}.`, `Own funds therefore exceed required capital by ${r('marge_solva')}.`) : t(`Les fonds propres ne couvrent pas le capital exigé (écart de ${r('marge_solva')}).`, `Own funds do not cover required capital (gap of ${r('marge_solva')}).`)),
    ) : absent('solvabilite', t('Ce ratio figure dans le rapport sur la solvabilité, à demander.', 'This ratio is in the solvency report, to be requested.')),
    phrases(
      connu('capitaux_propres') && t(`Les capitaux propres s'établissent à ${r('capitaux_propres')}${enEvolution('capitaux_propres')}.`, `Equity stands at ${r('capitaux_propres')}${enEvolution('capitaux_propres')}.`),
      connu('dette_fin') && t(`La dette de financement s'élève à ${r('dette_fin')}`, `Financing debt amounts to ${r('dette_fin')}`) + (connu('dettes_subordonnees') ? t(`, dont ${r('dettes_subordonnees')} de dette subordonnée, remboursée après les assurés et les autres créanciers.`, `, of which ${r('dettes_subordonnees')} is subordinated debt, repaid after policyholders and other creditors.`) : '.'),
      connu('dette_cp') && t(`Elle représente ${r('dette_cp')} de la somme dette et capitaux propres${contre('dette_cp')}.`, `It represents ${r('dette_cp')} of debt plus equity${contre('dette_cp')}.`),
      connu('couv_dette') && t(`Le résultat opérationnel couvre sa charge ${r('couv_dette')}.`, `Operating income covers its interest cost ${r('couv_dette')}.`),
    ),
    echeancier(),
  ];
  const engagements = [phrases(
    connu('placements') && t(`Les placements s'élèvent à ${r('placements')}`, `Investments amount to ${r('placements')}`) + (connu('passifs_assurance') ? t(`, face à des passifs d'assurance de ${r('passifs_assurance')}.`, `, against insurance liabilities of ${r('passifs_assurance')}.`) : '.'),
    connu('levier_placements') && t(`Ils représentent ${r('levier_placements')} les capitaux propres : une baisse de valeur pèserait sur ceux-ci, après la part supportée par les assurés.`, `They represent ${r('levier_placements')} equity: a fall in value would weigh on equity, after the share borne by policyholders.`),
    connu('csm') && t(`Les contrats en cours portent ${r('csm')} de profits futurs attendus (la CSM)${enEvolution('csm')}.`, `Contracts in force carry ${r('csm')} of expected future profit (the CSM)${enEvolution('csm')}.`),
    connu('tresorerie') && t(`La trésorerie atteint ${r('tresorerie')}.`, `Cash stands at ${r('tresorerie')}.`),
  ) || absent('placements', t('Les engagements ne peuvent pas être appréciés.', 'Commitments cannot be assessed.'))];
  const sensibilite = [connu('couv_b', 'roe_b') ? phrases(
    t(`Si le résultat opérationnel baissait de ${r('choc_b')}, il couvrirait encore ${r('couv_b')} la charge de la dette, et la rentabilité des capitaux propres passerait de ${r('roe')} à ${r('roe_b')}.`, `If operating income fell by ${r('choc_b')}, it would still cover debt interest ${r('couv_b')}, and return on equity would move from ${r('roe')} to ${r('roe_b')}.`),
    connu('marge_charges') && t(`Les charges d'assurance pourraient augmenter de ${r('marge_charges')} avant d'annuler le résultat opérationnel.`, `Insurance expenses could rise by ${r('marge_charges')} before operating income falls to zero.`),
    t('Les sensibilités du ratio Solvabilité II aux taux, aux actions et aux catastrophes sont publiées par la société et complètent ce calcul.', 'The sensitivities of the Solvency II ratio to rates, equities and catastrophes are reported by the company and complement this calculation.'),
  ) : t('Les données disponibles ne permettent pas de mesurer la sensibilité du résultat.', 'The available data do not allow earnings sensitivity to be measured.')];
  return { synthese, parties: { rentabilite, solvabilite, engagements }, sensibilite };
}
