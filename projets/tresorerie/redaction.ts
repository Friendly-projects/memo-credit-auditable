import type { Plume, TexteProjet } from '../../src/engine/plume';

/** Ligne court terme : taille face à l'activité, lien avec le cycle d'exploitation, effet d'un tirage complet. */
export default function ({ v, r, connu, phrases, effet, t }: Plume): TexteProjet {
  const f = v('flux_exploitation');
  return {
    synthese: connu('op_montant') && t(`Le projet est une ligne de trésorerie de ${r('op_montant')}${connu('op_jours') ? `, soit ${r('op_jours')} de chiffre d'affaires` : ''}.`, `The project is a working capital line of ${r('op_montant')}${connu('op_jours') ? `, or ${r('op_jours')} of revenue` : ''}.`),
    corps: [
      phrases(connu('op_montant', 'op_taux') && t(`La ligne demandée a un plafond de ${r('op_montant')}, au taux de ${r('op_taux')}. Entièrement utilisée, elle coûterait ${r('op_interets')} par an.`, `The line requested has a limit of ${r('op_montant')}, at ${r('op_taux')}. Fully drawn, it would cost ${r('op_interets')} a year.`),
        connu('op_tirage') && t(`L'encours moyen prévu est de ${r('op_tirage')}.`, `The expected average drawing is ${r('op_tirage')}.`)),
      phrases(connu('op_part_bfr') ? t(`Elle représente ${r('op_part_bfr')} du BFR d'exploitation (${r('bfr')}).`, `It represents ${r('op_part_bfr')} of trade working capital (${r('bfr')}).`) : v('bfr') !== null && v('bfr')! <= 0 ? t(`Le cycle d'exploitation est déjà une ressource (${r('bfr')}) : le besoin que couvre la ligne est à expliquer.`, `The operating cycle is already a source of funds (${r('bfr')}): the need the line covers must be explained.`) : t("Le BFR n'est pas connu : le besoin que couvre la ligne est à documenter.", 'Working capital is not known: the need the line covers must be documented.'),
        f !== null && (f > 0 ? t(`L'activité a dégagé ${r('flux_exploitation')} de trésorerie sur l'exercice.`, `Operations generated ${r('flux_exploitation')} of cash during the year.`) : t(`L'activité a consommé de la trésorerie sur l'exercice (${r('flux_exploitation')}) : la ligne risque de financer une perte plutôt qu'un décalage.`, `Operations consumed cash during the year (${r('flux_exploitation')}): the line may fund losses rather than a timing gap.`))),
      phrases(t('Les ratios qui suivent supposent la ligne entièrement tirée et dépensée, soit le cas le plus prudent.', 'The ratios below assume the line is fully drawn and spent, the most conservative case.'), effet()),
    ],
  };
}
