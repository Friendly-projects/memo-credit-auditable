import type { Plume, TexteProjet } from '../../src/engine/plume';

/** Immeuble : valeur du bien face au crédit, loyer face à l'échéance, puis effet sur l'emprunteur. */
export default function ({ v, r, connu, phrases, credit, ecart, effet, effetPatrimoine, tresorerieApres, t }: Plume): TexteProjet {
  return {
    synthese: connu('op_montant', 'op_prix', 'op_quotite') && t(`Le projet consiste à acheter un immeuble pour ${r('op_prix')}, avec un crédit de ${r('op_montant')}, soit ${r('op_quotite')} de la valeur du bien.`, `The project is to buy a building for ${r('op_prix')}, with a loan of ${r('op_montant')}, or ${r('op_quotite')} of its value.`),
    corps: [
      phrases(connu('op_emplois') && t(`L'achat coûte ${r('op_emplois')}, frais et travaux compris.`, `The purchase costs ${r('op_emplois')}, including duties and works.`), credit(), connu('op_part_apport') && t(`L'apport atteint ${r('op_part_apport')} du total.`, `The contribution is ${r('op_part_apport')} of the total.`), ecart()),
      phrases(connu('op_quotite') && t(`Le crédit représente ${r('op_quotite')} de la valeur du bien.`, `The loan represents ${r('op_quotite')} of building value.`) + (v('op_baisse_valeur')! > 0 ? t(` Celle-ci pourrait baisser de ${r('op_baisse_valeur')} avant de ne plus couvrir la dette.`, ` That value could fall by ${r('op_baisse_valeur')} before it no longer covers the debt.`) : ''),
        connu('op_loyer', 'op_dscr') ? t(`Le loyer net (${r('op_loyer')}) donne un rendement de ${r('op_rendement')} et couvre ${r('op_dscr')} l'échéance annuelle.`, `Net rent (${r('op_loyer')}) yields ${r('op_rendement')} and covers the annual instalment ${r('op_dscr')}.`) + ((v('op_dscr') ?? 1) < 1 ? t(" L'emprunteur doit compléter chaque année avec ses autres revenus.", ' The borrower must top up every year from its other income.') : '')
          : t("Aucun loyer n'est saisi : l'échéance repose sur l'activité de l'emprunteur.", 'No rent is entered: the instalment relies on the borrower\'s own business.')),
      phrases(effetPatrimoine(), effet(), tresorerieApres()),
    ],
  };
}
