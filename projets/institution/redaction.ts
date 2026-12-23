import type { Plume, TexteProjet } from '../../src/engine/plume';

/** Exposition sur une institution financière : taille, durée, rang. L'emprunteur ne se juge pas sur un DSCR. */
export default function ({ a, r, connu, phrases, t }: Plume): TexteProjet {
  return {
    synthese: connu('op_montant', 'op_poids_cp') && t(`Le projet est une exposition de ${r('op_montant')} sur ${r('op_duree')}, soit ${r('op_poids_cp')} des capitaux propres de l'institution.`, `The project is an exposure of ${r('op_montant')} over ${r('op_duree')}, or ${r('op_poids_cp')} of the institution's equity.`),
    corps: [
      phrases(connu('op_montant', 'op_interets') && t(`L'exposition s'élève à ${r('op_montant')} sur ${r('op_duree')}, au taux de ${r('op_taux')}, soit ${r('op_interets')} d'intérêts par an.`, `The exposure amounts to ${r('op_montant')} over ${r('op_duree')}, at ${r('op_taux')}, or ${r('op_interets')} of interest a year.`),
        connu('op_poids_cp') && t(`Elle représente ${r('op_poids_cp')} des capitaux propres de l'institution.`, `It represents ${r('op_poids_cp')} of the institution's equity.`)),
      a.metier.id === 'banque'
        ? t("Pour une banque, le remboursement ne se lit pas dans un flux annuel. Il dépend de sa solvabilité, de son accès à la liquidité et du rang de la créance si le superviseur intervenait.", 'For a bank, repayment is not read from annual cash flow. It depends on solvency, access to liquidity and the ranking of the claim should the supervisor step in.')
        : t("Pour un assureur, les assurés sont remboursés en premier. Un prêteur dépend des dividendes que les filiales réglementées peuvent verser à la société emprunteuse.", 'For an insurer, policyholders are repaid first. A lender depends on the dividends that regulated subsidiaries can pay to the borrowing company.'),
      connu('dette_cp', 'op_dette_cp') && t(`La dette passerait de ${r('dette_cp')} à ${r('op_dette_cp')} des ressources durables${connu('couv_dette', 'op_couv_dette') ? `, et la couverture de sa charge de ${r('couv_dette')} à ${r('op_couv_dette')}` : ''}.`, `Debt would move from ${r('dette_cp')} to ${r('op_dette_cp')} of long-term capital${connu('couv_dette', 'op_couv_dette') ? `, and interest cover from ${r('couv_dette')} to ${r('op_couv_dette')}` : ''}.`),
    ],
  };
}
