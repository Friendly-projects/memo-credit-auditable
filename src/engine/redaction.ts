import type { Analyse, Avis } from './analyse';

/**
 * Rédacteur de la v1 : gabarits choisis par le code selon les faits. Le contrat est celui du plan :
 * aucun chiffre n'est écrit ici, seulement des références {{ca_2025}} que le code remplace par la valeur
 * validée et son lien. Un rédacteur par modèle de langage pourra le remplacer sans rien changer d'autre.
 */
export interface Section { numero: string; titre: string; paragraphes: string[] }

export const TITRES: Record<string, string> = {
  '1': "Synthèse et proposition d'avis", '2': 'Présentation de la contrepartie', '3': 'Tableau récapitulatif', '4': 'Activité et rentabilité',
  '5': 'Structure financière et endettement', '6': 'Flux et capacité de remboursement', '7': "Liquidité et cycle d'exploitation",
  '8': 'Points de vigilance et questions à poser', '9': 'Sources et limites',
};

const PHRASE_AVIS: Record<Avis, string> = {
  favorable: "Les règles appliquées conduisent à une proposition d'avis favorable, à valider par l'analyste.",
  reserve: "Les règles appliquées conduisent à une proposition d'avis réservé : le dossier demande des compléments avant décision.",
  defavorable: "Les règles appliquées conduisent à une proposition d'avis défavorable en l'état du dossier.",
  non_propose: 'Les données disponibles ne suffisent pas pour proposer un avis.',
};

export function rediger(a: Analyse): Section[] {
  const N = a.dernier, P = N - 1, nom = a.dossier.nom;
  const v = (id: string, ex = N) => a.valeur(id, ex).valeur;
  const r = (id: string, ex = N) => `{{${id}_${ex}}}`;
  const connu = (...ids: string[]) => ids.every(id => v(id) !== null);
  const evol = (id: string) => a.variation(id, N).valeur;
  const sens = (x: number, seuil = 0.01) => (x > seuil ? 'hausse' : x < -seuil ? 'baisse' : 'stable');
  const enEvolution = (id: string) => {
    const e = evol(id);
    if (e === null) return '';
    const s = sens(e);
    return s === 'stable' ? `, stable sur un an ({{evol_${id}_${N}}})` : `, en ${s} sur un an ({{evol_${id}_${N}}})`;
  };
  const detteCaf = () => (v('dette_caf')! < 0.1 ? `La dette financière est négligeable au regard de la CAF (${r('dette_caf')}).` : `La dette financière représente ${r('dette_caf')} de CAF.`);
  const absent = (id: string, consequence: string) => `${a.libelle(id)} : donnée non disponible. ${consequence}`;
  const S = (numero: string, ...paragraphes: (string | false | null | undefined | '')[]): Section => ({ numero, titre: TITRES[numero], paragraphes: paragraphes.filter(Boolean) as string[] });

  // 1 ---------------------------------------------------------------- synthèse
  const motifs = a.motifsSansAvis();
  const synthese = [PHRASE_AVIS[a.avis()] + (motifs.length ? ` ${motifs.join('. ')}.` : '')];
  const phrases: string[] = [];
  if (connu('ca')) phrases.push(`${nom} réalise un chiffre d'affaires de ${r('ca')} sur l'exercice ${r('exercice')}${enEvolution('ca')}.`);
  if (connu('ebe', 'marge_ebe')) phrases.push(`L'EBE s'établit à ${r('ebe')}, soit ${r('marge_ebe')} du chiffre d'affaires.`);
  if (connu('levier')) phrases.push(v('dette_nette')! < 0 ? `La trésorerie dépasse la dette financière : la dette nette ressort à ${r('dette_nette')}.` : `La dette financière nette, locations comprises, atteint ${r('dette_nette')}, soit ${r('levier')} l'EBE.`);
  else if (connu('dette_caf')) phrases.push(detteCaf());
  if (phrases.length) synthese.push(phrases.join(' '));

  // 2 ---------------------------------------------------------------- présentation
  const pc = a.dossier.procedures;
  const presentation = [
    a.dossier.direct
      ? `Les montants de cette fiche viennent des comptes déposés au registre et diffusés en données ouvertes. Aucun document n'est disponible à l'affichage.`
      : `${nom} est la société de tête d'un groupe coté. L'analyse porte sur les comptes consolidés du groupe, établis selon le référentiel IFRS, et non sur les comptes sociaux de l'entité qui porterait le crédit.`,
    pc.length ? `Le BODACC publie ${pc.length > 1 ? 'plusieurs annonces' : 'une annonce'} de procédure collective au nom de cette société, listée${pc.length > 1 ? 's' : ''} ci-dessous. Leur portée actuelle est à confirmer.` : a.dossier.procedures_indisponibles ? "Le BODACC n'a pas répondu lors de l'analyse : l'existence d'une procédure collective n'a pas pu être vérifiée." : 'Aucune annonce de procédure collective au nom de cette société ne figure au BODACC à la date de collecte.',
  ];

  // 4 ---------------------------------------------------------------- rentabilité
  const act: string[] = [];
  if (connu('ca')) act.push(`Le chiffre d'affaires s'élève à ${r('ca')}${enEvolution('ca')}.` + (a.exercices.includes(P) && a.valeur('croissance', P).valeur !== null ? ` L'évolution de l'exercice précédent était de ${r('croissance', P)}.` : ''));
  if (connu('ebe')) {
    let t = `L'EBE atteint ${r('ebe')}${enEvolution('ebe')}`;
    const m0 = v('marge_ebe', P), m1 = v('marge_ebe');
    if (m0 !== null && m1 !== null) t += `. La marge d'EBE ${Math.abs(m1 - m0) < 0.002 ? 'se maintient à' : m1 > m0 ? 's\'améliore, à' : 'se contracte, à'} ${r('marge_ebe')}, contre ${r('marge_ebe', P)} un an plus tôt`;
    act.push(t + '.');
    const ec = evol('ca'), ee = evol('ebe');
    if (ec !== null && ee !== null && Math.abs(ee - ec) > 0.03) act.push(ee > ec ? "L'EBE évolue plus favorablement que l'activité, signe que les charges d'exploitation ont été contenues en proportion des ventes." : "L'EBE évolue moins favorablement que l'activité, signe que les charges d'exploitation ont pesé davantage en proportion des ventes.");
  } else act.push(absent('ebe', "La rentabilité d'exploitation ne peut pas être appréciée."));
  if (connu('res_op', 'rop_courant')) {
    const ecart = v('res_op')! - v('rop_courant')!;
    if (Math.abs(ecart) > 0.1 * Math.abs(v('rop_courant')!)) act.push(`Le résultat opérationnel (${r('res_op')}) ${ecart < 0 ? 'reste inférieur' : 'est supérieur'} au résultat opérationnel courant (${r('rop_courant')}) : des éléments non courants ${ecart < 0 ? "ont pesé sur l'exercice" : "ont soutenu l'exercice"} et doivent être expliqués.`);
  }
  if (connu('res_net')) act.push(`L'exercice se solde par ${v('res_net')! < 0 ? 'une perte' : 'un bénéfice'} (résultat net de ${r('res_net')}` + (v('res_net', P) !== null ? `, après ${r('res_net', P)} l'exercice précédent).` : ').'));

  // 5 ---------------------------------------------------------------- structure
  const st: string[] = [];
  if (connu('capitaux_propres')) st.push(v('capitaux_propres')! < 0 ? `Les capitaux propres sont négatifs, à ${r('capitaux_propres')} : le total des dettes dépasse celui des actifs.` : `Les capitaux propres s'établissent à ${r('capitaux_propres')} et financent ${r('autonomie')} du bilan` + (v('autonomie', P) !== null ? `, contre ${r('autonomie', P)} un an plus tôt.` : '.'));
  else if (connu('autonomie')) st.push(`Les capitaux propres financent ${r('autonomie')} du bilan.`);
  else st.push(absent('autonomie', "Le poids des capitaux propres ne peut pas être apprécié."));
  if (connu('dette_fin')) {
    st.push(`La dette financière brute, dettes de location comprises, s'élève à ${r('dette_fin')}, dont ${r('dette_ct')} à moins d'un an. Après déduction de la trésorerie (${r('tresorerie')}), la dette nette ressort à ${r('dette_nette')}${v('dette_nette')! > 0 && (v('dette_nette', P) ?? 0) > 0 ? enEvolution('dette_nette') : ''}.`);
    const lev = a.valeur('levier', N), l0 = v('levier', P);
    st.push(lev.valeur !== null ? `Le levier s'établit à ${r('levier')}` + (l0 !== null ? `, contre ${r('levier', P)} un an plus tôt : l'endettement ${Math.abs(lev.valeur - l0) < 0.1 ? "reste stable au regard de l'EBE" : lev.valeur > l0 ? "s'alourdit au regard de l'EBE" : "s'allège au regard de l'EBE"}.` : '.') : "Le levier n'est pas significatif, l'EBE étant négatif ou nul.");
  } else {
    if (connu('gearing')) st.push(`Les dettes représentent ${r('gearing')} les capitaux propres.`);
    st.push(absent('dette_nette', 'Le levier (dette nette / EBE) ne peut pas être calculé.'));
  }
  st.push("L'échéancier détaillé de la dette n'est pas repris dans cette version : la couverture du service de la dette reste à établir à partir des annexes.");

  // 6 ---------------------------------------------------------------- flux
  const fl: string[] = [];
  if (connu('caf')) fl.push(`La capacité d'autofinancement ${v('caf')! < 0 ? 'est négative, à' : "s'élève à"} ${r('caf')}${v('caf')! > 0 && (v('caf', P) ?? 0) > 0 ? enEvolution('caf') : ''}.`);
  else fl.push(absent('caf', "Le montant n'est pas repris, seuls les ratios fournis par la source sont affichés."));
  if (connu('var_bfr', 'flux_exploitation')) fl.push(`Le besoin en fonds de roulement ${v('var_bfr')! > 0 ? 'a consommé de la trésorerie' : 'a libéré de la trésorerie'} (variation de ${r('var_bfr')}), et le flux net d'exploitation ressort à ${r('flux_exploitation')}.`);
  if (connu('capex', 'flux_exploitation')) fl.push(v('flux_exploitation')! >= v('capex')! ? `Ce flux couvre les investissements corporels et incorporels de l'exercice (${r('capex')}).` : `Ce flux ne couvre pas les investissements corporels et incorporels de l'exercice (${r('capex')}) : la différence a été financée par la trésorerie, la dette ou des cessions.`);
  if (connu('couv_interets')) fl.push(`L'EBE couvre ${r('couv_interets')} les charges d'intérêts.`);
  if (connu('dette_caf')) fl.push(detteCaf());
  else if (a.valeur('dette_caf', N).statut === 'non_significatif') fl.push("Le ratio dette / CAF n'est pas significatif, la CAF étant négative ou nulle.");

  // 7 ---------------------------------------------------------------- liquidité
  const li: string[] = [];
  if (connu('fdr')) li.push(`Le fonds de roulement est ${v('fdr')! < 0 ? 'négatif' : 'positif'}, à ${r('fdr')} : les ressources stables ${v('fdr')! < 0 ? 'ne couvrent pas la totalité' : 'couvrent la totalité'} des actifs non courants.`);
  if (connu('bfr')) li.push(`Le BFR d'exploitation simplifié ${v('bfr')! < 0 ? "est une ressource : les fournisseurs financent plus que les stocks et les créances clients" : 'représente un besoin'} (${r('bfr')}, soit ${r('bfr_jours')} de chiffre d'affaires).`);
  else if (connu('bfr_jours')) li.push(`Le BFR d'exploitation représente ${r('bfr_jours')} de chiffre d'affaires.`);
  if (a.valeur('stocks', N).statut === 'indisponible' && !a.dossier.direct) li.push("Aucun stock n'est présenté séparément au bilan : le BFR est calculé sur les créances clients et les dettes fournisseurs.");
  if (connu('treso_nette')) li.push(v('treso_nette')! < 0 ? `La trésorerie (${r('tresorerie')}) ne couvre pas les dettes financières à moins d'un an (${r('dette_ct')}) : le refinancement à court terme est un point clé.` : `La trésorerie (${r('tresorerie')}) couvre les dettes financières à moins d'un an (${r('dette_ct')}).`);
  if (connu('liquidite')) li.push(`L'actif courant représente ${r('liquidite')} le passif courant.`);
  if (!li.length) li.push(absent('liquidite', "La liquidité ne peut pas être appréciée à partir des données ouvertes."));

  // 8 ---------------------------------------------------------------- vigilance
  const n = a.alertes().length;
  const vig = [n ? "Les signaux ci-dessous sont déclenchés par des règles explicites, dont les seuils sont affichés. Ils fondent la proposition d'avis et appellent une vérification par l'analyste." : "Aucune règle d'alerte n'est déclenchée sur l'exercice analysé. L'analyse ne dispense pas d'un examen des éléments absents des comptes."];

  // 9 ---------------------------------------------------------------- limites
  const lim = a.dossier.direct
    ? ["Cette fiche repose sur les ratios et montants calculés par le jeu de données ouvert INPI-BCE. Les montants détaillés du bilan n'y figurent pas, et aucun document n'a été relu.", a.dossier.perimetre === 'consolidé' && "Pour des comptes consolidés, le jeu de données ne fournit pas d'EBE fiable : le champ est écarté et aucun avis n'est proposé.", "Les comptes couverts par une déclaration de confidentialité n'apparaissent pas."]
    : ["Les montants viennent des états financiers balisés par la société dans son document officiel. Chaque chiffre a été relu dans la page affichée.", "Les annexes, le rapport de gestion, les engagements hors bilan et l'échéancier de la dette ne sont pas analysés dans cette version. Les seuils d'avis sont indicatifs et ne tiennent pas compte du secteur."];

  return [S('1', ...synthese), S('2', ...presentation), S('4', act.join(' ')), S('5', st.join(' ')), S('6', fl.join(' ')), S('7', li.join(' ')), S('8', ...vig), S('9', ...lim)];
}
