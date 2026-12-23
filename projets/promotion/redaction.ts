import type { Plume, TexteProjet } from '../../src/engine/plume';

/** Programme immobilier : marge, ventes signées face au crédit, fonds propres, puis effet sur le promoteur. */
export default function ({ v, r, connu, phrases, effet, tresorerieApres, t }: Plume): TexteProjet {
  const reste = v('op_reste');
  return {
    synthese: connu('op_montant', 'op_ventes', 'op_signees') && t(`Le projet est un programme de ${r('op_ventes')} de ventes prévues, dont ${r('op_signees')} déjà signées, avec un crédit d'accompagnement de ${r('op_montant')}.`, `The project is a development with expected sales of ${r('op_ventes')}, of which ${r('op_signees')} already signed, with a development loan of ${r('op_montant')}.`),
    corps: [
      connu('op_marge') && t(`Le programme coûte ${r('op_revient')} pour des ventes prévues de ${r('op_ventes')}, soit une marge de ${r('op_marge')} (${r('op_marge_pct')} des ventes).`, `The project costs ${r('op_revient')} for expected sales of ${r('op_ventes')}, a margin of ${r('op_marge')} (${r('op_marge_pct')} of sales).`) + (v('op_marge')! > 0 ? t(` Les prix de vente peuvent baisser de ${r('op_baisse_prix')} avant une perte.`, ` Sale prices can fall by ${r('op_baisse_prix')} before a loss.`) : t(' Le programme est prévu à perte.', ' The project is expected to make a loss.')),
      phrases(connu('op_part_apport') && t(`Le promoteur engage ${r('op_apport')}, soit ${r('op_part_apport')} du prix de revient, et demande ${r('op_montant')} sur ${r('op_duree')}, au taux de ${r('op_taux')}.`, `The developer commits ${r('op_apport')}, or ${r('op_part_apport')} of cost, and requests ${r('op_montant')} over ${r('op_duree')}, at ${r('op_taux')}.`),
        reste !== null && (reste > 0 ? t(`Le solde, ${r('op_reste')}, doit venir des versements des acquéreurs au fil du chantier.`, `The balance, ${r('op_reste')}, must come from buyers' instalments as construction progresses.`) : t("Crédit et fonds propres couvrent tout le coût, sans compter sur les versements des acquéreurs.", "The loan and equity cover the full cost, without relying on buyers' instalments."))),
      connu('op_couv_ventes') && t(`Le crédit se rembourse par les ventes. Celles déjà signées (${r('op_ventes_signees')}) en représentent ${r('op_couv_ventes')} le montant.`, `The loan is repaid from sales. Those already signed (${r('op_ventes_signees')}) represent ${r('op_couv_ventes')} its amount.`) + (v('op_couv_ventes')! < 1 ? t(' De nouvelles ventes sont donc nécessaires pour le rembourser.', ' New sales are therefore needed to repay it.') : ''),
      phrases(effet(), tresorerieApres()),
    ],
  };
}
