import type { Plume, TexteProjet } from '../../src/engine/plume';

/** LBO : prix, financement, puis remboursement par la seule cible, et enfin effet sur le groupe acquéreur. */
export default function ({ v, r, connu, phrases, credit, ecart, effet, effetPatrimoine, tresorerieApres, nom, t }: Plume): TexteProjet {
  const dscr = v('op_dscr');
  return {
    synthese: connu('op_montant', 'op_prix', 'op_dscr') && phrases(
      t(`Le projet consiste à acheter une société par une holding, pour ${r('op_prix')}, avec ${r('op_montant')} de dette bancaire.`, `The project is to buy a company through a holding, for ${r('op_prix')}, with ${r('op_montant')} of bank debt.`),
      t(`La cible dégage ${r('op_dscr')} le service annuel de cette dette`, `The target generates ${r('op_dscr')} the annual service of this debt`) + (connu('levier', 'op_levier') ? t(`, et la dette nette du groupe passerait de ${r('levier')} à ${r('op_levier')} l'EBE.`, `, and group net debt would move from ${r('levier')} to ${r('op_levier')} EBITDA.`) : '.')),
    corps: [
      phrases(
        connu('op_prix') && t(`${nom} achèterait la cible par l'intermédiaire d'une holding, pour un prix de ${r('op_prix')}${connu('op_frais') ? `, auquel s'ajoutent ${r('op_frais')} de frais` : ''}.`, `${nom} would buy the target through a holding company, for a price of ${r('op_prix')}${connu('op_frais') ? `, plus ${r('op_frais')} of costs` : ''}.`),
        connu('op_multiple') && t(`${connu('op_cible_dette') ? `Avec ${r('op_cible_dette')} de dette conservée, la` : 'La'} valeur d'entreprise ressort à ${r('op_ve')}, soit ${r('op_multiple')} l'EBE de la cible (${r('op_cible_ebe')}).`, `${connu('op_cible_dette') ? `With ${r('op_cible_dette')} of debt kept in place, enterprise` : 'Enterprise'} value comes to ${r('op_ve')}, or ${r('op_multiple')} the target's EBITDA (${r('op_cible_ebe')}).`),
        connu('op_poids_ca') && t(`Par son activité, la cible représente ${r('op_poids_ca')} de l'acquéreur.`, `By revenue, the target represents ${r('op_poids_ca')} of the acquirer.`)),
      phrases(credit(), connu('op_part_apport') && t(`Le groupe apporte ${r('op_apport')}, soit ${r('op_part_apport')} des emplois${connu('op_vendeur') ? `, et le cédant laisse ${r('op_vendeur')} de crédit vendeur` : ''}.`, `The group contributes ${r('op_apport')}, or ${r('op_part_apport')} of uses${connu('op_vendeur') ? `, and the seller leaves a vendor loan of ${r('op_vendeur')}` : ''}.`), ecart()),
      dscr !== null ? phrases(
        t(`La dette étant logée dans la holding, elle se rembourse avec les dividendes de la cible. Après impôt et investissements, celle-ci dégage ${r('op_flux_cible')} par an, soit un DSCR de ${r('op_dscr')}.`, `As debt sits in the holding, it is repaid from the target's dividends. After tax and capital expenditure, the target generates ${r('op_flux_cible')} a year, a DSCR of ${r('op_dscr')}.`),
        dscr < 1 ? t("La cible ne peut donc pas rembourser seule : le groupe devrait compléter chaque année, ou la dette être allongée ou réduite.", 'The target therefore cannot repay alone: the group would have to top up every year, or the debt be extended or reduced.')
          : connu('op_marge_dscr') && t(`Son EBE peut baisser de ${r('op_marge_dscr')} avant de ne plus couvrir l'échéance${connu('op_dscr_b') ? ` ; avec une baisse de ${r('choc_b')}, le DSCR tomberait à ${r('op_dscr_b')}` : ''}.`, `Its EBITDA can fall by ${r('op_marge_dscr')} before it no longer covers the instalment${connu('op_dscr_b') ? `; with a ${r('choc_b')} fall, DSCR would drop to ${r('op_dscr_b')}` : ''}.`),
        connu('op_levier_acq') && t(`Toutes dettes comprises, la cible porterait ${r('op_levier_acq')} son EBE.`, `Including all debt, the target would carry ${r('op_levier_acq')} its EBITDA.`))
        : connu('op_flux_cible') && t("Les flux de la cible sont nuls ou négatifs : le remboursement ne peut pas reposer sur elle.", 'The target\'s cash flow is nil or negative: repayment cannot rely on it.'),
      phrases(effet(), effetPatrimoine(), tresorerieApres()),
    ],
  };
}
