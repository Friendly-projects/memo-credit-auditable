import type { Plume, TexteProjet } from '../../src/engine/plume';

/** Acquisition portée par le groupe : prix, financement, puis capacité de remboursement de l'ensemble. */
export default function ({ r, connu, phrases, credit, ecart, effet, effetPatrimoine, tresorerieApres, nom, t }: Plume): TexteProjet {
  return {
    synthese: connu('op_montant', 'op_prix') && t(`Le projet consiste à acheter une société pour ${r('op_prix')}, avec un crédit de ${r('op_montant')} porté par le groupe${connu('levier', 'op_levier') ? `. La dette nette passerait de ${r('levier')} à ${r('op_levier')} l'EBE` : ''}.`, `The project is to buy a company for ${r('op_prix')}, with a loan of ${r('op_montant')} borne by the group${connu('levier', 'op_levier') ? `. Net debt would move from ${r('levier')} to ${r('op_levier')} EBITDA` : ''}.`),
    corps: [
      phrases(
        connu('op_prix') && t(`${nom} achèterait la cible pour ${r('op_prix')}${connu('op_frais') ? `, auxquels s'ajoutent ${r('op_frais')} de frais` : ''}.`, `${nom} would buy the target for ${r('op_prix')}${connu('op_frais') ? `, plus ${r('op_frais')} of costs` : ''}.`),
        connu('op_multiple') && t(`La valeur d'entreprise ressort à ${r('op_ve')}, soit ${r('op_multiple')} l'EBE de la cible (${r('op_cible_ebe')}).`, `Enterprise value comes to ${r('op_ve')}, or ${r('op_multiple')} the target's EBITDA (${r('op_cible_ebe')}).`),
        connu('op_retour') && t(`Au rythme de ses flux actuels, le coût de l'acquisition représente ${r('op_retour')}.`, `At its current cash flow, the acquisition cost represents ${r('op_retour')}.`)),
      phrases(credit(), connu('op_part_apport') && t(`Le groupe autofinance ${r('op_part_apport')} du coût, soit ${r('op_apport')}.`, `The group self-funds ${r('op_part_apport')} of the cost, or ${r('op_apport')}.`), ecart()),
      phrases(effet(), effetPatrimoine(), connu('op_couv_service') && t(`Après impôts, l'EBE réuni couvrirait ${r('op_couv_service')} les échéances de l'année, anciennes et nouvelles.`, `After tax, combined EBITDA would cover the year's maturities, old and new, ${r('op_couv_service')}.`), tresorerieApres()),
    ],
  };
}
