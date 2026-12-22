import { useState } from 'react';
import { GRILLE, REPERES, chocTexte, seuilTexte } from '../engine/analyse';
import { formater, symbole } from '../engine/format';
import { champ, lire, t } from '../engine/langue';
import { Chiffre, Icone, Tableau, useFil, Variation } from './composants';
import { saisirOperation, useEtat } from './etat';
import { lireSaisi } from './Panneau';

/** Chiffre d'affaires et résultat par secteur, tels que publiés dans la note sectorielle. */
export function Secteurs() {
  const { a } = useFil(), seg = a.dossier.annexes?.segments, N = a.dernier;
  if (!seg?.liste.length) return null;
  const pct = a.valeur(`seg_${seg.liste[0].id}`, N).unite === 'pct', connu = (id: string, ex = N) => a.valeur(id, ex).valeur !== null;
  const avant = seg.liste.some(s => connu(`seg_${s.id}`, N - 1)), res = seg.liste.some(s => connu(`segr_${s.id}`)), max = Math.max(...seg.liste.map(s => a.valeur(`part_seg_${s.id}`, N).valeur ?? 0));
  return <><h3>{lire(seg.axe)} <span className="note">{t(`exercice ${N}, note sectorielle`, `year ${N}, segment note`)}</span></h3>
    <div className="defile" tabIndex={0} role="region" aria-label={lire(seg.axe)}><table className="montants secteurs">
      <thead><tr><th scope="col">{pct ? t('Secteur', 'Segment') : `${t('Montants en', 'Amounts in')} ${symbole(a.echelle)}`}</th>{!pct && <th scope="col">{t("Chiffre d'affaires", 'Revenue')}</th>}<th scope="col" className="gauche">{t('Part', 'Share')}</th>{avant && <th scope="col">{t('Sur un an', 'Year on year')}</th>}{res && <><th scope="col">{lire(seg.mesure)}</th><th scope="col">{t('Marge', 'Margin')}</th></>}</tr></thead>
      <tbody>{seg.liste.map(s => <tr key={s.id}><th scope="row">{lire(s)}</th>{!pct && <td><Chiffre refe={`seg_${s.id}_${N}`} /></td>}
        <td className="gauche"><span className="barre-part"><span className="piste"><i style={{ width: `${((a.valeur(`part_seg_${s.id}`, N).valeur ?? 0) / max) * 100}%` }} /></span><Chiffre refe={`${pct ? '' : 'part_'}seg_${s.id}_${N}`} /></span></td>
        {avant && <td><Variation id={`seg_${s.id}`} unite={pct ? 'pct' : 'montant'} /></td>}{res && <><td>{connu(`segr_${s.id}`) ? <Chiffre refe={`segr_${s.id}_${N}`} /> : '–'}</td><td>{connu(`segr_${s.id}`) ? <Chiffre refe={`marge_seg_${s.id}_${N}`} /> : '–'}</td></>}</tr>)}</tbody></table></div></>;
}

/** Échéances de la dette face à la liquidité disponible, sur une même échelle. */
export function Echeancier() {
  const { a } = useFil(), N = a.dernier, ids = ['ech_ct', 'ech_mt', 'ech_lt'], v = (id: string) => a.valeur(id, N).valeur;
  if (v('ech_ct') === null) return null;
  const lignes = [{ id: 'liquidite_dispo', libelle: a.libelle('liquidite_dispo'), c: 'ressource' }, { id: 'ech_ct', libelle: t("Moins d'un an", 'Within one year'), c: '' }, { id: 'ech_mt', libelle: t('Un à cinq ans', 'One to five years'), c: '' }, { id: 'ech_lt', libelle: t('Plus de cinq ans', 'Over five years'), c: '' }].filter(l => v(l.id) !== null);
  const max = Math.max(...lignes.map(l => v(l.id)!));
  return <figure className="echeancier"><h3>{t('Échéances de la dette et liquidité disponible', 'Debt maturities and available liquidity')} <span className="note">{t(`fin ${N}, en`, `end ${N}, in`)} {symbole(a.echelle)}</span></h3>
    <ul>{lignes.map(l => <li key={l.id} className={l.c} title={`${l.libelle}${t(' : ', ': ')}${formater(v(l.id)!, 'montant', a.echelle, true)}`}><span>{l.libelle}</span><span className="piste"><i style={{ width: `${(v(l.id)! / max) * 100}%` }} /></span><Chiffre refe={`${l.id}_${N}`} />
      {ids.includes(l.id) ? <Chiffre refe={`part_${l.id}_${N}`} /> : <span />}</li>)}</ul>
    <figcaption className="note">{lire(a.dossier.annexes?.echeancier)} {t('La liquidité réunit la trésorerie et les lignes confirmées non tirées.', 'Liquidity combines cash and undrawn committed lines.')}</figcaption></figure>;
}

/** Valeurs connues au seul dernier exercice : une liste plutôt qu'un tableau à moitié vide. */
export function Faits({ titre, ids }: { titre: string; ids: string[] }) {
  const { a } = useFil(), N = a.dernier, connus = ids.filter(id => a.valeur(id, N).valeur !== null && !(id === 'marge_levier' && a.valeur(id, N).valeur! < 0));
  if (!connus.length) return null;
  const absents = ['lignes_dispo', 'cov_max'].filter(id => ids.includes(id) && !connus.includes(id) && a.valeur(id, N).montant);
  return <><h3>{titre}</h3><dl className="faits">{connus.map(id => <div key={id}><dt>{a.libelle(id)}</dt><dd><Chiffre refe={`${id}_${N}`} complet renvoi /></dd></div>)}</dl>
    {absents.map(id => <p className="note" key={id}>{a.libelle(id)}{t(' : ', ': ')}{a.valeur(id, N).raison}</p>)}</>;
}

/** Place chaque ratio dans les classes publiées par S&P, sans produire de note. */
export function Bareme() {
  const { a } = useFil(), sp = REPERES.sp, N = a.dernier, bce = REPERES.bce;
  if (a.dossier.direct) return null;
  const borne = (m: typeof sp.mesures[number], i: number) => {
    const u = a.valeur(m.id, N).unite, f = (x: number) => formater(x, u, a.echelle).replace(/[.,]0(?=\D|$)/, ''), b = m.bornes, bas = m.sens === 'bas';
    if (i === 0) return `${bas ? '<' : '≥'} ${f(b[0])}`;
    if (i === b.length) return `${bas ? '≥' : '<'} ${f(b.at(-1)!)}`;
    return bas ? `${f(b[i - 1])} – ${f(b[i])}` : `${f(b[i])} – ${f(b[i - 1])}`;
  };
  return <><h3>{t('Lecture sur un barème public', 'Reading against a public scale')}</h3>
    <div className="defile" tabIndex={0} role="region" aria-label={t('Barème public', 'Public scale')}><table className="montants bareme"><thead><tr><th scope="col">{t('Ratio', 'Ratio')}</th><th scope="col">{N}</th>{sp.classes.map(c => <th key={c.en} scope="col">{lire(c)}</th>)}</tr></thead>
      <tbody>{sp.mesures.map(m => { const c = a.classe(m.id); return <tr key={m.id}><th scope="row">{a.libelle(m.id)}</th><td><Chiffre refe={`${m.id}_${N}`} /></td>{sp.classes.map((x, i) => <td key={x.en} className={c === i ? 'ici' : ''} aria-label={c === i ? `${borne(m, i)}, ${t('classe du dossier', 'category of this file')}` : undefined}>{borne(m, i)}</td>)}</tr>; })}</tbody></table></div>
    <p className="note"><a href={sp.url} target="_blank" rel="noreferrer">{champ(sp, 'source')}</a>. {t("Lecture mécanique, sans les ajustements de l'agence : ce n'est pas une notation.", "Mechanical reading, without the agency's adjustments: this is not a rating.")}{' '}
      {a.valeur(bce.mesure, N).valeur !== null && <>{t('Dette brute / EBE :', 'Gross debt / EBITDA:')} <Chiffre refe={`${bce.mesure}_${N}`} />{t(' ; ', '; ')}{t(`repères de la BCE : opération à effet de levier au-delà de ${bce.levier}x, levier exceptionnel au-delà de ${bce.exceptionnel}x`, `ECB reference levels: leveraged transaction above ${bce.levier}x, exceptionally high leverage above ${bce.exceptionnel}x`)} (<a href={bce.url} target="_blank" rel="noreferrer">{champ(bce, 'source')}</a>).</>}</p></>;
}

/** Baisses de l'EBE appliquées au dernier exercice, à dette inchangée. */
export function Sensibilite() {
  const { a } = useFil(), N = a.dernier, ok = (id: string) => a.valeur(id, N).valeur !== null;
  if (!ok('levier_b') && !ok('couv_b')) return null;
  const cas = ['a', 'b', 'c'], S = a.valeur('seuil_levier', N).valeur!, haut = (id: string) => (a.valeur(id, N).valeur ?? 0) > S;
  return <><h3>{t("Si l'EBE baissait, à dette inchangée", 'If EBITDA fell, at constant debt')}</h3>
    <div className="defile" tabIndex={0} role="region" aria-label={t('Sensibilité', 'Sensitivity')}><table className="montants"><thead><tr><th scope="col">{t("Baisse de l'EBE", 'Fall in EBITDA')}</th><th scope="col">{t(`Constaté ${N}`, `Actual ${N}`)}</th>{cas.map(c => <th key={c} scope="col"><Chiffre refe={`choc_${c}_${N}`} enfants={a.valeur(`choc_${c}`, N).modifie ? undefined : chocTexte(`choc_${c}`)} /></th>)}</tr></thead>
      <tbody>{[['levier', 'levier'], ['couv_interets', 'couv']].map(([id, p]) => <tr key={id}><th scope="row">{a.libelle(id)}</th><td><Chiffre refe={`${id}_${N}`} /></td>{cas.map(c => <td key={c}><Chiffre refe={`${p}_${c}_${N}`} />{p === 'levier' && haut(`levier_${c}`) && <span className="au-dela" title={t('Au-delà du seuil de levier élevé', 'Above the high-leverage threshold')}><Icone nom="reserve" /><span className="cache">{t("au-delà du seuil d'alerte", 'above the alert threshold')}</span></span>}</td>)}</tr>)}</tbody></table></div>
    <Faits titre={t('Marge de manœuvre et taux', 'Headroom and interest rates')} ids={['marge_levier', 'cout_hausse_taux', 'couv_combine']} /></>;
}

/** Opération envisagée : la demande de crédit que le mémo doit instruire. Vide tant que l'analyste ne la saisit pas. */
export function Operation({ slug }: { slug: string }) {
  const { a } = useFil(), { operations } = useEtat(), op = operations[slug], e = a.echelle;
  const depart = () => ({ objet: op?.objet ?? '', montant: op ? String(op.montant / e.diviseur) : '', duree: op ? String(op.duree) : '', taux: op ? String(+(op.taux * 100).toFixed(4)) : '', refinance: op ? String(op.refinance / e.diviseur) : '' });
  const [ouvert, setOuvert] = useState(false), [s, setS] = useState(depart), [erreur, setErreur] = useState('');
  if (a.valeur('ebe', a.dernier).valeur === null || a.valeur('dette_nette', a.dernier).valeur === null) return <p className="note">{t("L'effet d'une opération ne peut pas être mesuré : l'EBE ou la dette nette manque.", 'The effect of a transaction cannot be measured: EBITDA or net debt is missing.')}</p>;
  const envoyer = (ev: React.FormEvent) => {
    ev.preventDefault();
    const [m, d, i, r] = [s.montant, s.duree, s.taux, s.refinance || '0'].map(lireSaisi);
    if (m === null || d === null || i === null || r === null || m <= 0 || d <= 0 || i < 0 || r < 0) return setErreur(t('Indiquez un montant, une durée et un taux, en nombres positifs.', 'Enter an amount, a term and a rate, as positive numbers.'));
    if (r > m) return setErreur(t("Le refinancement ne peut pas dépasser le montant de l'opération.", 'Refinancing cannot exceed the transaction amount.'));
    setErreur(''); setOuvert(false); saisirOperation(slug, { objet: s.objet.trim(), montant: m * e.diviseur, duree: d, taux: i / 100, refinance: r * e.diviseur });
  };
  const champs = [['montant', t('Montant', 'Amount'), symbole(e)], ['duree', t('Durée', 'Term'), t('ans', 'years')], ['taux', t("Taux d'intérêt", 'Interest rate'), '%'], ['refinance', t('dont refinancement', 'of which refinancing'), symbole(e)]] as const;
  return <div className="operation"><h3>{t('Opération envisagée', 'Proposed transaction')}{op?.objet ? ` · ${op.objet}` : ''}</h3>
    {op && !ouvert && <Tableau titre={t("Effet de l'opération", 'Effect of the transaction')} ids={GRILLE.indicateurs.filter(x => x.theme === 'operation').map(x => x.id)} seul />}
    {!ouvert ? <div className="rang actions-operation"><button type="button" className="bouton" onClick={() => { setS(depart()); setOuvert(true); }}>{op ? t("Modifier l'opération", 'Edit transaction') : t('Simuler une opération', 'Test a transaction')}</button>{op && <button type="button" className="lien" onClick={() => saisirOperation(slug, null)}>{t('Retirer', 'Remove')}</button>}</div>
      : <form onSubmit={envoyer}><label className="objet">{t('Objet (facultatif)', 'Purpose (optional)')}<input value={s.objet} onChange={x => setS({ ...s, objet: x.target.value })} maxLength={80} /></label>
        <div className="champs">{champs.map(([k, l, u]) => <label key={k}>{l}, {u}<input inputMode="decimal" value={s[k]} onChange={x => setS({ ...s, [k]: x.target.value })} aria-invalid={!!erreur} /></label>)}</div>
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
        <div className="rang"><button className="bouton principal" type="submit">{t("Mesurer l'effet", 'Measure effect')}</button><button className="lien" type="button" onClick={() => setOuvert(false)}>{t('Annuler', 'Cancel')}</button></div>
        <p className="note">{t("Remboursement linéaire, EBE inchangé. La saisie reste dans ce navigateur.", 'Straight-line repayment, unchanged EBITDA. Your input stays in this browser.')}</p></form>}</div>;
}

/** Seuils de suivi proposés : le prochain palier de la grille pour chaque indicateur. */
export function Suivi() {
  const { a } = useFil(), s = a.suivi();
  if (!s.length) return null;
  return <><h3>{t('Suivi proposé', 'Proposed monitoring')}</h3><div className="defile" tabIndex={0} role="region" aria-label={t('Suivi proposé', 'Proposed monitoring')}><table className="montants"><thead><tr><th scope="col">{t('Indicateur', 'Indicator')}</th><th scope="col">{t('Niveau constaté', 'Current level')}</th><th scope="col">{t('Alerter si', 'Alert if')}</th><th scope="col">{t('Situation', 'Status')}</th></tr></thead>
    <tbody>{s.map(x => <tr key={x.regle.id}><th scope="row">{champ(x.regle, 'libelle')}</th><td><Chiffre refe={x.valeur.ref} complet /></td><td>{seuilTexte(x.seuil, x.regle.unite)}</td><td>{x.depasse ? <span className="badge defavorable"><Icone nom="defavorable" />{t('déjà atteint', 'already hit')}</span> : t('non atteint', 'not hit')}</td></tr>)}</tbody></table></div>
    <p className="note">{t('Seuils issus de la grille, à ajuster à la documentation de crédit.', 'Thresholds from the grid, to be aligned with the credit documentation.')}</p></>;
}
