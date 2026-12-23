import { REPERES } from '../../src/engine/reperes';
import type { Plume, TexteMetier } from '../../src/engine/plume';

/** Entreprise : la lecture part de l'EBE, de ce qu'il finance et de la dette qu'il rembourse. */
export default function (h: Plume): TexteMetier {
  const { a, N, P, nom, v, r, connu, evol, phrases, enEvolution, absent, netTreso, resultat, echeancier, covenant, t, lire } = h;
  const detteCaf = () => (v('dette_caf')! < 0.1
    ? t(`La dette financière est négligeable au regard de la CAF (${r('dette_caf')}).`, `Debt is negligible relative to cash flow (${r('dette_caf')}).`)
    : t(`Au rythme de la CAF de l'exercice, la dette brute représente ${r('dette_caf')} de remboursement.`, `At this year's cash flow, gross debt represents ${r('dette_caf')} of repayment.`));

  const synthese = [
    phrases(
      connu('ca') && t(`${nom} réalise un chiffre d'affaires de ${r('ca')} sur l'exercice ${r('exercice')}${enEvolution('ca')}.`, `${nom} generated revenue of ${r('ca')} in ${r('exercice')}${enEvolution('ca')}.`),
      connu('ebe', 'marge_ebe') && t(`L'EBE s'établit à ${r('ebe')}, soit ${r('marge_ebe')} du chiffre d'affaires.`, `EBITDA stands at ${r('ebe')}, or ${r('marge_ebe')} of revenue.`),
      netTreso ? t(`La trésorerie dépasse la dette financière : la dette nette ressort à ${r('dette_nette')}.`, `Cash exceeds financial debt: net debt stands at ${r('dette_nette')}.`)
        : connu('levier') ? t(`La dette nette, locations comprises, atteint ${r('dette_nette')}, soit ${r('levier')} l'EBE.`, `Net debt, leases included, amounts to ${r('dette_nette')}, or ${r('levier')} EBITDA.`)
          : connu('dette_caf') && detteCaf(),
      connu('flux_apres_loyers') && (v('flux_apres_loyers')! > 0
        ? t(`L'exploitation dégage, après investissements, intérêts et loyers, un flux libre de ${r('flux_apres_loyers')}.`, `After capital expenditure, interest and leases, operations generate free cash flow of ${r('flux_apres_loyers')}.`)
        : t(`Après investissements, intérêts et loyers, le flux libre est négatif, à ${r('flux_apres_loyers')}.`, `After capital expenditure, interest and leases, free cash flow is negative, at ${r('flux_apres_loyers')}.`)),
    ),
    connu('levier_evt') && t(`La dette de clôture ne suffit pas à juger l'endettement actuel : les acquisitions payées ou à payer depuis la clôture (${r('evenements')}) porteraient le levier à ${r('levier_evt')}, sans compter l'EBE acquis.`, `Year-end debt is not enough to assess current indebtedness: acquisitions paid or payable since year-end (${r('evenements')}) would bring leverage to ${r('levier_evt')}, before any acquired EBITDA.`),
  ];

  const m0 = v('marge_ebe', P), m1 = v('marge_ebe'), ec = evol('ca'), ee = evol('ebe');
  const ecartOp = connu('res_op', 'rop_courant') ? v('res_op')! - v('rop_courant')! : 0;
  const rentabilite = [
    phrases(
      connu('ca') && t(`Le chiffre d'affaires s'élève à ${r('ca')}${enEvolution('ca')}.`, `Revenue amounts to ${r('ca')}${enEvolution('ca')}.`),
      connu('ca') && v('croissance', P) !== null && t(`L'évolution de l'exercice précédent était de ${r('croissance', P)}.`, `The previous year's change was ${r('croissance', P)}.`),
      !connu('ebe') && absent('ebe', t("La rentabilité d'exploitation ne peut pas être appréciée.", 'Operating profitability cannot be assessed.')),
      connu('ebe') && t(`L'EBE atteint ${r('ebe')}${enEvolution('ebe')}.`, `EBITDA reaches ${r('ebe')}${enEvolution('ebe')}.`),
      m0 !== null && m1 !== null && (Math.abs(m1 - m0) < 0.002
        ? t(`La marge d'EBE se maintient à ${r('marge_ebe')}, contre ${r('marge_ebe', P)} un an plus tôt.`, `The EBITDA margin holds at ${r('marge_ebe')}, against ${r('marge_ebe', P)} a year earlier.`)
        : m1 > m0 ? t(`La marge d'EBE s'améliore, à ${r('marge_ebe')}, contre ${r('marge_ebe', P)} un an plus tôt.`, `The EBITDA margin improves to ${r('marge_ebe')}, from ${r('marge_ebe', P)} a year earlier.`)
          : t(`La marge d'EBE se contracte, à ${r('marge_ebe')}, contre ${r('marge_ebe', P)} un an plus tôt.`, `The EBITDA margin narrows to ${r('marge_ebe')}, from ${r('marge_ebe', P)} a year earlier.`)),
      ec !== null && ee !== null && Math.abs(ee - ec) > 0.03 && (ee > ec
        ? t("L'EBE évolue plus favorablement que l'activité : les charges d'exploitation ont été contenues en proportion des ventes.", 'EBITDA is outperforming revenue: operating costs were contained relative to sales.')
        : t("L'EBE évolue moins favorablement que l'activité : les charges d'exploitation ont pesé davantage en proportion des ventes.", 'EBITDA is underperforming revenue: operating costs weighed more heavily relative to sales.')),
    ),
    phrases(
      Math.abs(ecartOp) > 0.1 * Math.abs(v('rop_courant') ?? 0) && (ecartOp < 0
        ? t(`Le résultat opérationnel (${r('res_op')}) reste inférieur au résultat opérationnel courant (${r('rop_courant')}) : des éléments non courants ont pesé sur l'exercice et doivent être expliqués.`, `Operating profit (${r('res_op')}) falls short of recurring operating profit (${r('rop_courant')}): non-recurring items weighed on the year and need to be explained.`)
        : t(`Le résultat opérationnel (${r('res_op')}) dépasse le résultat opérationnel courant (${r('rop_courant')}) : des éléments non courants ont soutenu l'exercice et doivent être expliqués.`, `Operating profit (${r('res_op')}) exceeds recurring operating profit (${r('rop_courant')}): non-recurring items supported the year and need to be explained.`)),
      resultat(),
      connu('roce') && (v('capitaux_propres') ?? 0) > 0 && t(`La rentabilité des capitaux employés, avant impôt, ressort à ${r('roce')}.`, `Pre-tax return on capital employed stands at ${r('roce')}.`),
    ),
  ];


  const lev = a.valeur('levier', N), l0 = v('levier', P), cSp = a.classe('levier'), cFfo = a.classe('ffo_dette'), brut = v('levier_brut'), bce = REPERES.bce;
  const nomClasse = (i: number) => lire(REPERES.sp.classes[i]).toLowerCase();
  const structure = [
    phrases(
      connu('capitaux_propres') ? (v('capitaux_propres')! < 0
        ? t(`Les capitaux propres sont négatifs, à ${r('capitaux_propres')} : le total des dettes dépasse celui des actifs.`, `Equity is negative, at ${r('capitaux_propres')}: total liabilities exceed total assets.`)
        : t(`Les capitaux propres s'établissent à ${r('capitaux_propres')}`, `Equity stands at ${r('capitaux_propres')}`) + (connu('autonomie') ? t(` et financent ${r('autonomie')} du bilan`, ` and funds ${r('autonomie')} of the balance sheet`) : '') + (connu('autonomie') && v('autonomie', P) !== null ? t(`, contre ${r('autonomie', P)} un an plus tôt.`, `, against ${r('autonomie', P)} a year earlier.`) : '.'))
        : connu('autonomie') ? t(`Les capitaux propres financent ${r('autonomie')} du bilan.`, `Equity funds ${r('autonomie')} of the balance sheet.`) : absent('autonomie', t('Le poids des capitaux propres ne peut pas être apprécié.', 'The weight of equity cannot be assessed.')),
      connu('cp_tangibles') && v('capitaux_propres')! > 0 && v('cp_tangibles')! < 0 && t(`Hors écarts d'acquisition, ils seraient négatifs (${r('cp_tangibles')}) : la solidité du bilan dépend de la valeur des activités acquises.`, `Excluding goodwill it would be negative (${r('cp_tangibles')}): balance sheet strength relies on the value of acquired businesses.`),
    ),
    connu('dette_fin', 'tresorerie') ? phrases(
      h.detteBrute(', dettes de location comprises,', ', lease liabilities included,'),
      t(`Après déduction de la trésorerie (${r('tresorerie')}), la dette nette ressort à ${r('dette_nette')}`, `After deducting cash (${r('tresorerie')}), net debt stands at ${r('dette_nette')}`) + (v('dette_nette')! > 0 && (v('dette_nette', P) ?? 0) > 0 ? enEvolution('dette_nette') : '') + '.',
      lev.valeur === null ? t("Le levier n'est pas significatif, l'EBE étant négatif ou nul.", 'Leverage is not meaningful, as EBITDA is negative or nil.')
        : netTreso ? t(`Le groupe est en trésorerie nette.`, 'The group holds net cash.')
          : t(`Le levier s'établit à ${r('levier')}`, `Leverage stands at ${r('levier')}`) + (l0 === null ? '.' : t(`, contre ${r('levier', P)} un an plus tôt : l'endettement `, `, against ${r('levier', P)} a year earlier: indebtedness `) + (Math.abs(lev.valeur - l0) < 0.1 ? t("reste stable au regard de l'EBE.", 'is stable relative to EBITDA.') : lev.valeur > l0 ? t("s'alourdit au regard de l'EBE.", 'is increasing relative to EBITDA.') : t("s'allège au regard de l'EBE.", 'is easing relative to EBITDA.'))),
      connu('levier_ajuste') && t(`En réintégrant les créances cédées et sorties du bilan (${r('deconsolide')}), il atteint ${r('levier_ajuste')}.`, `Adding back receivables sold and derecognised (${r('deconsolide')}), it reaches ${r('levier_ajuste')}.`),
    ) : phrases(
      h.detteBrute(), connu('levier_brut') && t(`Elle représente ${r('levier_brut')} l'EBE.`, `It represents ${r('levier_brut')} EBITDA.`),
      connu('gearing') && t(`Les dettes représentent ${r('gearing')} les capitaux propres.`, `Debt represents ${r('gearing')} equity.`),
      absent('dette_nette', t('Le levier (dette nette / EBE) ne peut pas être calculé.', 'Leverage (net debt / EBITDA) cannot be calculated.')),
    ),
    connu('ech_ct', 'ech_mt', 'part_ech_ct') ? phrases(
      echeancier(), covenant(),
    ) : !a.dossier.direct && a.valeur('ech_ct', N).raison,
    cSp !== null && cFfo !== null && phrases(
      cSp === cFfo ? t(`Rapporté au barème public de S&P (volatilité standard), le profil financier se lit comme « ${nomClasse(cSp)} » sur les deux ratios principaux.`, `Against S&P's public scale (standard volatility), the financial risk profile reads as "${nomClasse(cSp)}" on both core ratios.`)
        : t(`Rapporté au barème public de S&P (volatilité standard), le profil financier se lit comme « ${nomClasse(cSp)} » sur le levier et « ${nomClasse(cFfo)} » sur le ratio FFO / dette.`, `Against S&P's public scale (standard volatility), the financial risk profile reads as "${nomClasse(cSp)}" on leverage and "${nomClasse(cFfo)}" on FFO / debt.`),
      brut !== null && brut > bce.levier && (brut > bce.exceptionnel
        ? t(`La dette brute (${r('levier_brut')} l'EBE) dépasse le repère au-delà duquel la BCE juge le levier exceptionnel.`, `Gross debt (${r('levier_brut')} EBITDA) exceeds the level the ECB regards as exceptionally high leverage.`)
        : t(`La dette brute (${r('levier_brut')} l'EBE) dépasse le repère retenu par la BCE pour les opérations à effet de levier.`, `Gross debt (${r('levier_brut')} EBITDA) exceeds the ECB's reference level for leveraged transactions.`)),
    ),
  ];


  const flux = [
    phrases(
      connu('caf') ? (v('caf')! < 0 ? t(`La capacité d'autofinancement est négative, à ${r('caf')}.`, `Cash flow before working capital is negative, at ${r('caf')}.`) : t(`La capacité d'autofinancement s'élève à ${r('caf')}${(v('caf', P) ?? 0) > 0 ? enEvolution('caf') : ''}.`, `Cash flow before working capital amounts to ${r('caf')}${(v('caf', P) ?? 0) > 0 ? enEvolution('caf') : ''}.`))
        : absent('caf', t("Le montant n'est pas repris, seuls les ratios fournis par la source sont affichés.", 'The amount is not provided; only the ratios supplied by the source are shown.')),
      connu('var_bfr', 'flux_exploitation') && (v('var_bfr')! > 0
        ? t(`Le besoin en fonds de roulement a consommé de la trésorerie (${r('var_bfr')}), et le flux d'exploitation ressort à ${r('flux_exploitation')}.`, `Working capital absorbed cash (${r('var_bfr')}), and operating cash flow comes to ${r('flux_exploitation')}.`)
        : t(`Le besoin en fonds de roulement a libéré de la trésorerie (variation de ${r('var_bfr')}), et le flux d'exploitation ressort à ${r('flux_exploitation')}.`, `Working capital released cash (change of ${r('var_bfr')}), and operating cash flow comes to ${r('flux_exploitation')}.`)),
      connu('var_bfr', 'flux_exploitation') && v('var_bfr')! < 0 && v('flux_exploitation')! > 0 && -v('var_bfr')! > 0.25 * v('flux_exploitation')! && t('Une part importante de ce flux vient donc du BFR et pourrait ne pas se reproduire.', 'A significant share of this cash flow therefore comes from working capital and may not recur.'),
    ),
    phrases(
      connu('flux_libre') && (Math.abs(v('flux_libre')!) < 0.001 * (v('ca') ?? 0)
        ? t(`Le flux d'exploitation couvre tout juste les investissements (${r('capex')}) et les intérêts : le flux libre est à l'équilibre (${r('flux_libre')}).`, `Operating cash flow just covers capital expenditure (${r('capex')}) and interest: free cash flow breaks even (${r('flux_libre')}).`)
        : v('flux_libre')! > 0
        ? t(`Après investissements (${r('capex')}), le flux libre est positif, à ${r('flux_libre')}.`, `After capital expenditure (${r('capex')}), free cash flow is positive, at ${r('flux_libre')}.`)
        : t(`Après investissements (${r('capex')}), le flux libre est négatif, à ${r('flux_libre')} : la différence a été financée par la trésorerie, la dette ou des cessions.`, `After capital expenditure (${r('capex')}), free cash flow is negative, at ${r('flux_libre')}: the gap was funded from cash, debt or disposals.`)),
      connu('flux_final', 'flux_libre') && (v('flux_final')! >= 0
        ? t(`Il couvre les loyers, les acquisitions et les dividendes de l'exercice, avec un solde de ${r('flux_final')}.`, `It covers the year's leases, acquisitions and dividends, leaving ${r('flux_final')}.`)
        : t(`Loyers, acquisitions et dividendes compris, le solde ressort à ${r('flux_final')}, financé hors exploitation.`, `Including leases, acquisitions and dividends, the balance is ${r('flux_final')}, funded from outside operations.`)),
    ),
    phrases(
      connu('couv_interets') && t(`L'EBE couvre ${r('couv_interets')} les charges d'intérêts.`, `EBITDA covers interest expense ${r('couv_interets')}.`),
      connu('couv_service') && (v('couv_service')! >= 1
        ? t(`Après impôts, il couvre ${r('couv_service')} les dettes à moins d'un an et les intérêts.`, `After tax, it covers debt due within one year plus interest ${r('couv_service')}.`)
        : t(`Après impôts, il ne couvre que ${r('couv_service')} les dettes à moins d'un an et les intérêts : une partie des échéances suppose un refinancement ou l'usage de la trésorerie.`, `After tax, it covers only ${r('couv_service')} of debt due within one year plus interest: part of the maturities relies on refinancing or cash on hand.`)),
      connu('dette_caf') ? detteCaf() : a.valeur('dette_caf', N).statut === 'non_significatif' && t("Le ratio dette / CAF n'est pas significatif, la CAF étant négative ou nulle.", 'The debt / cash flow ratio is not meaningful, as cash flow is negative or nil.'),
    ),
  ];


  const liquidite = [
    phrases(
      connu('couv_echeances') && (v('couv_echeances')! >= 1
        ? t(`La liquidité disponible (${r('liquidite_dispo')}) couvre ${r('couv_echeances')} les dettes financières à moins d'un an (${r('dette_ct')}).`, `Available liquidity (${r('liquidite_dispo')}) covers financial debt due within one year (${r('dette_ct')}) ${r('couv_echeances')}.`)
        : t(`La liquidité disponible (${r('liquidite_dispo')}) ${v('couv_echeances')! > 0.9 ? 'reste légèrement inférieure aux' : 'ne couvre pas les'} dettes financières à moins d'un an (${r('dette_ct')}) : le refinancement à court terme est un point clé.`, `Available liquidity (${r('liquidite_dispo')}) ${v('couv_echeances')! > 0.9 ? 'falls just short of' : 'does not cover'} financial debt due within one year (${r('dette_ct')}): short-term refinancing is a key issue.`)),
      connu('couv_echeances') && (connu('lignes_dispo') ? t(`Elle réunit la trésorerie (${r('tresorerie')}) et les lignes confirmées non tirées (${r('lignes_dispo')}).`, `It combines cash (${r('tresorerie')}) and undrawn committed lines (${r('lignes_dispo')}).`) : t("Elle se limite à la trésorerie : aucun montant de ligne confirmée non tirée n'est retenu.", 'It consists of cash only: no amount of undrawn committed lines is included.')),
    ),
    phrases(
      connu('bfr') ? (v('bfr')! < 0
        ? t(`Le cycle d'exploitation est une ressource (${r('bfr')}, soit ${r('bfr_jours')} de chiffre d'affaires) : les fournisseurs financent plus que les stocks et les créances clients. Un raccourcissement de leurs délais pèserait directement sur la trésorerie.`, `The operating cycle is a source of funds (${r('bfr')}, or ${r('bfr_jours')} of revenue): suppliers fund more than inventories and receivables. Shorter supplier terms would directly reduce cash.`)
        : t(`Le cycle d'exploitation représente un besoin de ${r('bfr')}, soit ${r('bfr_jours')} de chiffre d'affaires.`, `The operating cycle requires ${r('bfr')}, or ${r('bfr_jours')} of revenue.`))
        : connu('bfr_jours') && t(`Le BFR d'exploitation représente ${r('bfr_jours')} de chiffre d'affaires.`, `Trade working capital represents ${r('bfr_jours')} of revenue.`),
      a.valeur('stocks', N).statut === 'indisponible' && !a.dossier.direct && t("Aucun stock n'est présenté séparément au bilan : le BFR est calculé sur les créances clients et les dettes fournisseurs.", 'No inventories are shown separately on the balance sheet: working capital is based on trade receivables and payables.'),
      connu('fdr') && (v('fdr')! < 0 ? t(`Le fonds de roulement est négatif (${r('fdr')}) : une partie des actifs non courants est financée à court terme.`, `Net working capital is negative (${r('fdr')}): part of non-current assets is funded short term.`) : t(`Le fonds de roulement est positif (${r('fdr')}) : les ressources stables couvrent les actifs non courants.`, `Net working capital is positive (${r('fdr')}): long-term funds cover non-current assets.`)),
      connu('liquidite') && t(`L'actif courant représente ${r('liquidite')} le passif courant.`, `Current assets represent ${r('liquidite')} current liabilities.`),
    ) || absent('liquidite', t('La liquidité ne peut pas être appréciée à partir des données ouvertes.', 'Liquidity cannot be assessed from open data.')),
  ];


  const ml = v('marge_levier');
  const sensibilite = [
    connu('levier_b', 'couv_b') ? phrases(
      netTreso ? t("Le groupe étant en trésorerie nette, une baisse de l'EBE ne crée pas de tension sur l'endettement.", 'As the group holds net cash, a fall in EBITDA does not strain its debt profile.')
        : t(`Une baisse de l'EBE de ${r('choc_b')} porterait le levier à ${r('levier_b')} et ramènerait la couverture des intérêts à ${r('couv_b')}.`, `A ${r('choc_b')} fall in EBITDA would take leverage to ${r('levier_b')} and interest cover down to ${r('couv_b')}.`),
      !netTreso && ml !== null && (ml > 0 ? t(`À dette inchangée, l'EBE pourrait baisser de ${r('marge_levier')} avant que le levier n'atteigne le seuil élevé de la grille (${r('seuil_levier')}).`, `At constant debt, EBITDA could fall by ${r('marge_levier')} before leverage reaches the high threshold of the grid (${r('seuil_levier')}).`)
        : t(`Le levier dépasse déjà le seuil élevé de la grille (${r('seuil_levier')}) : le dossier n'a pas de marge avant toute dégradation.`, `Leverage already exceeds the high threshold of the grid (${r('seuil_levier')}): there is no headroom before any deterioration.`)),
      connu('couv_combine') && t(`Une hausse des taux d'un point coûterait ${r('cout_hausse_taux')} par an sur la dette à taux variable.`, `A one-point rate increase would cost ${r('cout_hausse_taux')} a year on floating-rate debt.`),
    ) : v('ebe') !== null && v('ebe')! <= 0 ? t("L'EBE étant négatif, les scénarios de baisse n'ont pas de sens : la question est celle du retour à l'équilibre et de son financement.", 'With negative EBITDA, downside scenarios are not meaningful: the question is how and when the company returns to break-even, and how this is funded.')
      : t('Les données disponibles ne permettent pas de mesurer la sensibilité du levier ou de la couverture des intérêts.', 'The available data do not allow leverage or interest cover to be stress-tested.'),
  ];

  return { synthese, parties: { rentabilite, structure, flux, liquidite }, sensibilite };
}
