import type { Plume, TexteProjet } from '../../src/engine/plume';

/** Investissement : ce qu'il coûte chaque année, ce qu'il rapporte, ce qui reste si l'EBE attendu ne vient pas. */
export default function ({ v, r, connu, phrases, credit, ecart, effet, effetPatrimoine, tresorerieApres, t }: Plume): TexteProjet {
  return {
    synthese: connu('op_montant', 'op_cout') && t(`Le projet porte sur un investissement de ${r('op_cout')}, financé par un crédit de ${r('op_montant')}${connu('levier', 'op_levier') ? `. La dette nette passerait de ${r('levier')} à ${r('op_levier')} l'EBE` : ''}.`, `The project is an investment of ${r('op_cout')}, funded by a loan of ${r('op_montant')}${connu('levier', 'op_levier') ? `. Net debt would move from ${r('levier')} to ${r('op_levier')} EBITDA` : ''}.`),
    corps: [
      phrases(connu('op_cout') && t(`L'investissement s'élève à ${r('op_cout')}, dont ${r('op_part_dette')} à crédit.`, `The investment amounts to ${r('op_cout')}, of which ${r('op_part_dette')} is debt-funded.`),
        connu('op_taille') && t(`Il représente ${r('op_taille')} les investissements de l'exercice (${r('capex')}).`, `It represents ${r('op_taille')} the year's capital expenditure (${r('capex')}).`), credit(), ecart()),
      connu('op_ebe_plus') ? phrases(
        t(`L'EBE supplémentaire attendu (${r('op_ebe_plus')} par an) rembourse le coût en ${r('op_retour')} et couvre ${r('op_dscr')} le service du crédit.`, `Expected additional EBITDA (${r('op_ebe_plus')} a year) pays back the cost in ${r('op_retour')} and covers debt service ${r('op_dscr')}.`),
        (v('op_dscr') ?? 1) < 1 && t("Le projet ne rembourse pas son crédit seul : le reste de l'activité doit y contribuer.", 'The project does not repay its loan alone: the rest of the business must contribute.'),
        connu('op_levier_sans') && t(`Si cet EBE ne venait pas, le ratio dette nette / EBE atteindrait ${r('op_levier_sans')}.`, `If this EBITDA did not materialise, net debt / EBITDA would reach ${r('op_levier_sans')}.`))
        : t("Aucun EBE supplémentaire n'est saisi : le crédit doit être remboursé par l'activité existante.", 'No additional EBITDA is entered: the loan must be repaid by existing operations.'),
      phrases(effet(), effetPatrimoine(), tresorerieApres()),
    ],
  };
}
