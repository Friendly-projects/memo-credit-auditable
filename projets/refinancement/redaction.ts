import type { Plume, TexteProjet } from '../../src/engine/plume';

/** Refinancement : ce que l'emprunteur gagne en échéances et en coût, et ce qu'il demande en plus. */
export default function ({ v, r, connu, phrases, credit, effet, effetPatrimoine, t }: Plume): TexteProjet {
  const nouveau = v('op_nouveau'), eco = v('op_economie');
  return {
    synthese: connu('op_montant', 'op_refinance') && t(`Le projet consiste à refinancer ${r('op_refinance')} de dette par un crédit de ${r('op_montant')} sur ${r('op_duree')}.`, `The project is to refinance ${r('op_refinance')} of debt with a loan of ${r('op_montant')} over ${r('op_duree')}.`),
    corps: [
      phrases(credit(), nouveau !== null && (nouveau > 0 ? t(`Il rembourse ${r('op_refinance')} de dette existante et apporte ${r('op_nouveau')} d'argent nouveau.`, `It repays ${r('op_refinance')} of existing debt and brings ${r('op_nouveau')} of new money.`) : t(`Il rembourse ${r('op_refinance')} de dette existante, sans argent nouveau.`, `It repays ${r('op_refinance')} of existing debt, with no new money.`))),
      phrases(connu('dette_ct', 'op_dette_ct') && t(`Les échéances à moins d'un an passeraient de ${r('dette_ct')} à ${r('op_dette_ct')}.`, `Debt due within one year would move from ${r('dette_ct')} to ${r('op_dette_ct')}.`),
        connu('op_couv_echeances') && t(`La liquidité disponible les couvrirait ${r('op_couv_echeances')}${connu('couv_echeances') ? `, contre ${r('couv_echeances')} avant` : ''}.`, `Available liquidity would cover them ${r('op_couv_echeances')}${connu('couv_echeances') ? `, against ${r('couv_echeances')} before` : ''}.`),
        eco !== null && (eco >= 0 ? t(`La première année, les intérêts baissent de ${r('op_economie')}.`, `In the first year, interest falls by ${r('op_economie')}.`) : t(`La première année, les intérêts augmentent : l'économie ressort à ${r('op_economie')}.`, `In the first year, interest rises: the saving comes to ${r('op_economie')}.`))),
      phrases(effet(), effetPatrimoine()),
    ],
  };
}
