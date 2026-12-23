import type { Analyse } from './analyse';
import { afficher } from './format';
import { lire, t } from './langue';

/**
 * Outils de rédaction partagés par le tronc commun, les métiers (`metiers/<id>/redaction.ts`) et les projets
 * (`projets/<id>/redaction.ts`). Un texte ne contient jamais de nombre : seulement des références {{ca_2025}}.
 */
export type Phrase = string | false | null | undefined | '';
export interface TexteMetier { synthese: Phrase[]; parties: Record<string, Phrase[]>; sensibilite: Phrase[] }
export interface TexteProjet { synthese: Phrase; corps: Phrase[] }

export function plume(a: Analyse) {
  const N = a.dernier, P = N - 1;
  const v = (id: string, ex = N) => a.valeur(id, ex).valeur;
  const r = (id: string, ex = N) => `{{${id}_${ex}}}`;
  const connu = (...ids: string[]) => ids.every(id => v(id) !== null);
  const evol = (id: string) => a.variation(id, N).valeur;
  const phrases = (...p: Phrase[]) => p.filter(Boolean).join(' ');
  /** « , en hausse sur un an (+3,2 %) » */
  const enEvolution = (id: string) => {
    const e = evol(id), lien = `({{evol_${id}_${N}}})`;
    if (e === null) return '';
    if (Math.abs(e) <= 0.01) return t(`, sans grand changement sur un an ${lien}`, `, little changed year on year ${lien}`);
    return e > 0 ? t(`, en hausse sur un an ${lien}`, `, up year on year ${lien}`) : t(`, en baisse sur un an ${lien}`, `, down year on year ${lien}`);
  };
  /** « , contre X un an plus tôt » */
  const contre = (id: string) => (v(id, P) !== null ? connu(id) && afficher(a.valeur(id, P), a.echelle) === afficher(a.valeur(id, N), a.echelle) ? t(', comme un an plus tôt', ', as a year earlier') : t(`, contre ${r(id, P)} un an plus tôt`, `, against ${r(id, P)} a year earlier`) : '');
  const absent = (id: string, consequence: string) => `${a.libelle(id)}${t(' : donnée non disponible. ', ': not available. ')}${consequence}`;
  const netTreso = connu('dette_nette') && v('dette_nette')! < 0;
  /** Bénéfice ou perte de l'exercice, et rappel du précédent. */
  const resultat = () => connu('res_net') && (v('res_net')! < 0 ? t(`L'exercice se solde par une perte (${r('res_net')})`, `The year ends with a loss (${r('res_net')})`) : t(`L'exercice est bénéficiaire (${r('res_net')})`, `The year is profitable (${r('res_net')})`)) + (v('res_net', P) !== null ? (v('res_net', P)! < 0 ? t(`, après une perte (${r('res_net', P)}) l'exercice précédent.`, `, after a loss (${r('res_net', P)}) the previous year.`) : t(`, après un bénéfice de ${r('res_net', P)} l'exercice précédent.`, `, after a profit of ${r('res_net', P)} the previous year.`)) : '.');
  /** Dette brute, avec sa part à court terme quand la source la donne. */
  const detteBrute = (fr = '', en = '') => connu('dette_fin') && t(`La dette brute${fr} s'élève à ${r('dette_fin')}`, `Gross debt${en} amounts to ${r('dette_fin')}`) + (connu('dette_ct') ? t(`, dont ${r('dette_ct')} à moins d'un an.`, `, of which ${r('dette_ct')} falls due within one year.`) : '.');
  /** Échéancier publié et lignes de crédit. */
  const echeancier = () => connu('ech_ct', 'part_ech_ct', 'part_ech_mt') && phrases(
    t(`L'échéancier publié place ${r('part_ech_ct')} de la dette à moins d'un an et ${r('part_ech_mt')} entre un et cinq ans.`, `The published schedule shows ${r('part_ech_ct')} of debt due within one year and ${r('part_ech_mt')} in one to five years.`),
    connu('lignes_dispo') && t(`Les lignes de crédit confirmées non tirées s'élèvent à ${r('lignes_dispo')}.`, `Undrawn committed credit lines amount to ${r('lignes_dispo')}.`));
  /** Liquidité disponible face aux dettes à moins d'un an. */
  const liquidite = () => connu('couv_echeances') && phrases(
    v('couv_echeances')! >= 1
      ? t(`La liquidité disponible (${r('liquidite_dispo')}) couvre ${r('couv_echeances')} les dettes financières à moins d'un an (${r('dette_ct')}).`, `Available liquidity (${r('liquidite_dispo')}) covers financial debt due within one year (${r('dette_ct')}) ${r('couv_echeances')}.`)
      : t(`La liquidité disponible (${r('liquidite_dispo')}) ${v('couv_echeances')! > 0.9 ? 'reste légèrement inférieure aux' : 'ne couvre pas les'} dettes financières à moins d'un an (${r('dette_ct')}) : le refinancement à court terme est un point clé.`, `Available liquidity (${r('liquidite_dispo')}) ${v('couv_echeances')! > 0.9 ? 'falls just short of' : 'does not cover'} financial debt due within one year (${r('dette_ct')}): short-term refinancing is a key issue.`),
    connu('lignes_dispo') ? t(`Elle réunit la trésorerie (${r('tresorerie')}) et les lignes confirmées non tirées (${r('lignes_dispo')}).`, `It combines cash (${r('tresorerie')}) and undrawn committed lines (${r('lignes_dispo')}).`) : t("Elle se limite à la trésorerie : aucun montant de ligne confirmée non tirée n'est retenu.", 'It consists of cash only: no amount of undrawn committed lines is included.'));
  const covenant = () => connu('marge_covenant') && (v('marge_covenant')! > 1
    ? t(`Le covenant de levier (plafond de ${r('cov_max')}) est respecté sans tension, le groupe étant en trésorerie nette selon la définition du contrat.`, `The leverage covenant (ceiling of ${r('cov_max')}) is met without strain, as the group is net cash under the contractual definition.`)
    : t(`Le covenant de levier (plafond de ${r('cov_max')}, niveau constaté de ${r('cov_constate')} selon la définition du contrat) laisse une marge de ${r('marge_covenant')} avant dépassement.`, `The leverage covenant (ceiling of ${r('cov_max')}, actual level of ${r('cov_constate')} under the contractual definition) leaves headroom of ${r('marge_covenant')} before a breach.`));
  /** Passage d'une mesure par un seuil de la grille, du fait du projet. */
  const franchit = (regle: string, avant: string, apres: string, fr: string, en: string) => {
    const x = a.niveauDe(regle, v(avant)), y = a.regle(regle) ? a.niveauDe(regle, v(apres)) : null;
    return y && x !== y && y !== 'conforme' && (y === 'vigilance' ? t(`${fr} passerait le seuil de vigilance de la grille.`, `${en} would cross the watch threshold of the grid.`) : t(`${fr} passerait le seuil le plus élevé de la grille.`, `${en} would cross the highest threshold of the grid.`));
  };
  /** Le projet : crédit demandé, durée, taux, charge annuelle. */
  const credit = () => connu('op_montant', 'op_duree', 'op_taux', 'op_service') && t(`Le crédit demandé s'élève à ${r('op_montant')} sur ${r('op_duree')}, au taux de ${r('op_taux')}. Remboursé de façon linéaire, il coûte ${r('op_service')} la première année, capital et intérêts.`, `The loan requested amounts to ${r('op_montant')} over ${r('op_duree')}, at ${r('op_taux')}. With straight-line repayment, it costs ${r('op_service')} in the first year, principal and interest.`);
  const ecart = () => connu('op_defaut') && v('op_defaut')! > 0.01 && t(`Le plan de financement n'est pas équilibré : ${r('op_ressources')} de ressources pour ${r('op_emplois')} d'emplois. Les ratios qui suivent reposent sur les montants saisis.`, `The funding plan does not balance: ${r('op_ressources')} of sources for ${r('op_emplois')} of uses. The ratios below rely on the amounts entered.`);
  /** Effet du projet sur l'emprunteur, puis avec un EBE en baisse. */
  const effet = () => connu('op_levier', 'levier') ? phrases(
    t(`Pour l'ensemble du groupe, la dette nette passerait de ${r('dette_nette')} à ${r('op_dette_nette')} et le ratio dette nette / EBE de ${r('levier')} à ${r('op_levier')}.`, `For the group as a whole, net debt would move from ${r('dette_nette')} to ${r('op_dette_nette')} and net debt / EBITDA from ${r('levier')} to ${r('op_levier')}.`),
    connu('op_couv_interets', 'couv_interets') && t(`L'EBE couvrirait les intérêts ${r('op_couv_interets')}, contre ${r('couv_interets')} aujourd'hui.`, `EBITDA would cover interest ${r('op_couv_interets')}, against ${r('couv_interets')} today.`),
    franchit('levier', 'levier', 'op_levier', "L'endettement", 'Indebtedness'), franchit('couverture', 'couv_interets', 'op_couv_interets', 'La couverture des intérêts', 'Interest cover'),
    connu('op_levier_b', 'choc_b') && !a.metier.sensibilite.points && t(`Si l'EBE baissait en plus de ${r('choc_b')}, le ratio atteindrait ${r('op_levier_b')}.`, `If EBITDA also fell by ${r('choc_b')}, the ratio would reach ${r('op_levier_b')}.`),
  ) : connu('op_ltv', 'ltv') ? '' : connu('op_levier_brut_avant', 'op_levier_brut') ? phrases(
    t(`Faute de trésorerie publiée, l'effet se lit sur la dette brute : elle passerait de ${r('dette_fin')} à ${r('op_dette_brute')}, soit de ${r('op_levier_brut_avant')} à ${r('op_levier_brut')} l'EBE.`, `As cash is not published, the effect is read on gross debt: it would move from ${r('dette_fin')} to ${r('op_dette_brute')}, or from ${r('op_levier_brut_avant')} to ${r('op_levier_brut')} EBITDA.`),
    connu('op_couv_interets', 'couv_interets') && t(`L'EBE couvrirait les intérêts ${r('op_couv_interets')}, contre ${r('couv_interets')} aujourd'hui.`, `EBITDA would cover interest ${r('op_couv_interets')}, against ${r('couv_interets')} today.`),
  ) : t("L'effet sur l'endettement de l'emprunteur ne peut pas être mesuré : sa dette nette ou son EBE manque. Ces montants peuvent être saisis dans la fiche.", "The effect on the borrower's debt cannot be measured: its net debt or EBITDA is missing. These amounts can be entered in the memo.");
  const effetPatrimoine = () => connu('op_ltv', 'ltv') && t(`Rapportée à la valeur du patrimoine, la dette nette passerait de ${r('ltv')} à ${r('op_ltv')}.`, `Relative to portfolio value, net debt would move from ${r('ltv')} to ${r('op_ltv')}.`);
  const tresorerieApres = () => connu('op_apport', 'op_treso_apres') && t(`Une fois l'apport versé, il reste ${r('op_treso_apres')} de liquidité disponible.`, `Once the contribution is paid, ${r('op_treso_apres')} of available liquidity remains.`);
  return { detteBrute, a, N, P, nom: a.dossier.nom, v, r, connu, evol, phrases, enEvolution, contre, absent, netTreso, resultat, echeancier, liquidite, covenant, franchit, credit, ecart, effet, effetPatrimoine, tresorerieApres, t, lire };
}
export type Plume = ReturnType<typeof plume>;
