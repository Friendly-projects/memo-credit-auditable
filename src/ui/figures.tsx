import { chocTexte, seuilTexte, type Analyse } from '../engine/analyse';
import { formater, nombre, symbole } from '../engine/format';
import { champ, lire, t } from '../engine/langue';
import { REPERES } from '../engine/reperes';
import { secteurDe, themeLibelle, type Preuve } from '../engine/secteurs';
import { BadgeAxe, Chiffre, Icone, useFil, Variation } from './composants';

/** Activité et résultat par secteur, tels que publiés dans la note sectorielle. */
export function Secteurs() {
  const { a } = useFil(), seg = a.dossier.annexes?.segments, N = a.dernier;
  if (!seg?.liste.length) return null;
  const pct = a.valeur(`seg_${seg.liste[0].id}`, N).unite === 'pct', connu = (id: string, ex = N) => a.valeur(id, ex).valeur !== null;
  const avant = seg.liste.some(s => connu(`seg_${s.id}`, N - 1)), res = seg.liste.some(s => connu(`segr_${s.id}`)), max = Math.max(...seg.liste.map(s => a.valeur(`part_seg_${s.id}`, N).valeur ?? 0));
  return <><h3>{lire(seg.axe)} <span className="note">{t(`exercice ${N}, note sectorielle`, `year ${N}, segment note`)}</span></h3>
    <div className="defile" tabIndex={0} role="region" aria-label={lire(seg.axe)}><table className="montants secteurs">
      <thead><tr><th scope="col">{pct ? t('Secteur', 'Segment') : `${t('Montants en', 'Amounts in')} ${symbole(a.echelle)}`}</th>{!pct && <th scope="col">{lire(a.metier.revenu).replace(/^./, x => x.toUpperCase())}</th>}<th scope="col" className="gauche">{t('Part', 'Share')}</th>{avant && <th scope="col">{t('Sur un an', 'Year on year')}</th>}{res && <><th scope="col">{lire(seg.mesure)}</th><th scope="col">{t('Marge', 'Margin')}</th></>}</tr></thead>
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
  const { a } = useFil(), N = a.dernier, connus = ids.filter(id => a.valeur(id, N).valeur !== null && !(['marge_levier', 'marge_valeur'].includes(id) && a.valeur(id, N).valeur! < 0));
  if (!connus.length) return null;
  const absents = ['lignes_dispo', 'cov_max'].filter(id => ids.includes(id) && !connus.includes(id) && a.valeur(id, N).montant);
  return <><h3>{titre}</h3><dl className="faits">{connus.map(id => <div key={id}><dt>{a.libelle(id)}</dt><dd><Chiffre refe={`${id}_${N}`} complet renvoi /></dd></div>)}</dl>
    {absents.map(id => <p className="note" key={id}>{a.libelle(id)}{t(' : ', ': ')}{a.valeur(id, N).raison}</p>)}</>;
}

/** Place chaque ratio dans les classes publiées par S&P, sans produire de note. */
export function Bareme() {
  const { a } = useFil(), sp = REPERES.sp, N = a.dernier, bce = REPERES.bce;
  if (a.dossier.direct && sp.mesures.every(m => a.valeur(m.id, N).valeur === null)) return null;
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

/** Scénarios de la grille appliqués au dernier exercice. Le métier dit ce qui baisse, et les ratios à suivre. */
export function Sensibilite() {
  const { a } = useFil(), N = a.dernier, s = a.metier.sensibilite, ok = (id: string) => a.valeur(id, N).valeur !== null, cas = ['a', 'b', 'c'];
  const lignes = s.lignes.filter(([, p]) => cas.some(c => ok(`${p}_${c}`)));
  if (!lignes.length) return null;
  const haut = (id: string, c: string) => s.seuil?.[0] === id && (a.valeur(c, N).valeur ?? 0) > a.valeur(s.seuil[1], N).valeur!;
  return <><h3>{champ(s, 'libelle')}</h3>
    <div className="defile" tabIndex={0} role="region" aria-label={t('Sensibilité', 'Sensitivity')}><table className="montants"><thead><tr><th scope="col">{champ(s, 'choc')}</th><th scope="col">{t(`Constaté ${N}`, `Actual ${N}`)}</th>{cas.map(c => <th key={c} scope="col"><Chiffre refe={`choc_${c}_${N}`} enfants={a.valeur(`choc_${c}`, N).modifie ? undefined : chocTexte(a, `choc_${c}`)} /></th>)}</tr></thead>
      <tbody>{lignes.map(([id, p]) => <tr key={id}><th scope="row">{a.libelle(id)}{a.valeur(id, N).unite === 'montant' && <span className="note"> {symbole(a.echelle)}</span>}</th><td><Chiffre refe={`${id}_${N}`} /></td>{cas.map(c => <td key={c}><Chiffre refe={`${p}_${c}_${N}`} />{haut(id, `${p}_${c}`) && <span className="au-dela" title={t('Au-delà du seuil élevé de la grille', 'Above the high threshold of the grid')}><Icone nom="attention" /><span className="cache">{t("au-delà du seuil d'alerte", 'above the alert threshold')}</span></span>}</td>)}</tr>)}</tbody></table></div>
    <Faits titre={champ(s.faits, 'libelle')} ids={s.faits.ids} /></>;
}

/** Seuils de suivi proposés : le prochain palier de la grille pour chaque indicateur. */
export function Suivi() {
  const { a } = useFil(), s = a.suivi();
  if (!s.length) return null;
  return <><h3>{t('Suivi proposé', 'Proposed monitoring')}</h3><div className="defile" tabIndex={0} role="region" aria-label={t('Suivi proposé', 'Proposed monitoring')}><table className="montants"><thead><tr><th scope="col">{t('Indicateur', 'Indicator')}</th><th scope="col">{t('Niveau constaté', 'Current level')}</th><th scope="col">{t('Alerter si', 'Alert if')}</th><th scope="col">{t('Situation', 'Status')}</th></tr></thead>
    <tbody>{s.map(x => <tr key={x.regle.id}><th scope="row">{champ(x.regle, 'libelle')}</th><td><Chiffre refe={x.valeur.ref} complet /></td><td>{seuilTexte(x.seuil, x.regle.unite)}</td><td>{x.depasse ? <span className="badge n-majeur"><Icone nom="moins" />{t('déjà atteint', 'already hit')}</span> : t('non atteint', 'not hit')}</td></tr>)}</tbody></table></div>
    <p className="note">{t('Seuils issus de la grille, à ajuster à la documentation de crédit.', 'Thresholds from the grid, to be aligned with the credit documentation.')}</p></>;
}

/** Profil de crédit : cinq axes, leur ratio clé et le niveau donné par les règles de la grille. */
export function Profil() {
  const { a } = useFil();
  return <div className="profil"><h3>{t('Profil de crédit', 'Credit profile')}</h3>
    <ul>{a.profil().map(x => <li key={x.id} title={x.motifs.join('\n') || undefined}><strong>{x.libelle}</strong><BadgeAxe niveau={x.niveau} />
      <span className="profil-ratio">{x.cle.libelle}</span><span className="profil-valeur"><Chiffre refe={x.cle.ref} complet renvoi />{x.avant.valeur !== null && <small>{x.avant.exercice}{t(' : ', ': ')}{formater(x.avant.valeur, x.avant.unite, a.echelle)}</small>}</span></li>)}</ul>
    <p className="note">{t('Chaque axe prend le niveau le plus grave de ses règles. Ce profil décrit la société avant tout projet, il ne vaut pas décision.', 'Each axis takes the most severe level of its rules. This profile describes the company before any project; it is not a decision.')}</p></div>;
}

/** Un indicateur sur les exercices connus, en barres depuis zéro. Chaque valeur s'ouvre sur sa source. */
function Barres({ id }: { id: string }) {
  const { a } = useFil(), vs = a.exercices.map(ex => a.valeur(id, ex)), n = vs.map(v => v.valeur ?? 0), haut = Math.max(0, ...n), etendue = haut - Math.min(0, ...n) || 1;
  const u = vs.at(-1)!.unite;
  return <figure className="barres"><figcaption>{a.libelle(id)}{u === 'montant' && <span className="note">{symbole(a.echelle)}</span>}</figcaption>
    <div className="barres-corps">{vs.map((v, i) => { const y = Math.max(0, n[i]); return <div key={v.ref} className={i === vs.length - 1 ? 'dernier' : ''}>
      <div className="barres-trace" title={`${v.exercice}${t(' : ', ': ')}${v.valeur === null ? v.raison ?? '' : formater(v.valeur, u, a.echelle, true)}`}>
        <span className="barres-valeur" style={{ bottom: `${100 - ((haut - y) / etendue) * 100}%` }}><Chiffre refe={v.ref} /></span>
        <i className={n[i] < 0 ? 'negatif' : ''} style={{ top: `${((haut - y) / etendue) * 100}%`, height: `${(Math.abs(n[i]) / etendue) * 100}%` }} /><b style={{ top: `${(haut / etendue) * 100}%` }} /></div>
      <span className="barres-an">{v.exercice}</span></div>; })}</div></figure>;
}
/** Seuls les indicateurs connus au dernier exercice sont tracés. */
export function Trajectoire({ ids, titre }: { ids: string[]; titre?: string }) {
  const { a } = useFil(), connus = ids.filter(id => a.valeur(id, a.dernier).valeur !== null);
  if (!connus.length) return null;
  return <div className="trajectoire">{titre && <h3>{titre}</h3>}<div className="trajectoire-grille">{connus.map(id => <Barres key={id} id={id} />)}</div></div>;
}
export const traces = (a: Analyse) => { const l = [...new Set([...a.metier.grille.trajectoire, 'res_op', 'res_net', 'marge_ebe', 'autonomie', 'capitaux_propres'])]; return l.filter(id => a.valeur(id, a.dernier).valeur !== null).slice(0, 4); };

/** Du haut vers le bas, ce que devient le premier poste : chaque barre part d'où la précédente s'arrête. */
export function Cascade({ ids }: { ids: string[] }) {
  const { a } = useFil(), N = a.dernier, v = (id: string) => a.valeur(id, N).valeur;
  if (ids.some(id => v(id.replace('-', '')) === null && !['-interets_fin'].includes(id)) || v(ids[0])! <= 0) return null;
  let cumul = 0;
  const pas = ids.filter(id => v(id.replace('-', '')) !== null).map(id => {
    const nu = id.replace('-', ''), x = v(nu)!, total = id === nu, de = total ? 0 : cumul, vers = total ? x : cumul - x;
    cumul = vers; return { nu, total, de, vers };
  });
  const bornes = pas.flatMap(p => [p.de, p.vers]), haut = Math.max(0, ...bornes), bas = Math.min(0, ...bornes), e = haut - bas;
  return <figure className="cascade"><h3>{t("D'où vient le flux libre", 'What drives free cash flow')} <span className="note">{N}, {symbole(a.echelle)}</span></h3>
    <ul>{pas.map(p => <li key={p.nu} className={p.total ? 'total' : p.vers < p.de ? 'baisse' : 'hausse'}><span>{!p.total && '− '}{a.libelle(p.nu)}</span>
      <span className="piste"><b style={{ left: `${(-bas / e) * 100}%` }} /><i style={{ left: `${((Math.min(p.de, p.vers) - bas) / e) * 100}%`, width: `${(Math.abs(p.vers - p.de) / e) * 100}%` }} /></span><Chiffre refe={`${p.nu}_${N}`} /></li>)}</ul></figure>;
}

/** Bouton vers l'étude citée. Comme pour un chiffre, la preuve s'ouvre à côté du texte. */
function Etude({ refe, preuves }: { refe: string; preuves: Preuve[] }) {
  const { a, ouvrir, actif } = useFil(), s = secteurDe(a.dossier)!;
  const noms = [...new Set(preuves.map(p => { const e = s.etudes.find(x => x.id === p.etude)!; return `${e.editeur}, ${e.date.slice(0, 4)}`; }))];
  return <button type="button" className={`voir${actif === refe ? ' actif' : ''}`} data-ref={refe} onClick={x => ouvrir(refe, x)}>{noms.join(' ; ')}</button>;
}
export const pourcent = (x: number) => `${x > 0 ? '+' : ''}${nombre(x * 100, 1)}${t('\u00a0%', '%')}`;

/** Évolution du chiffre d'affaires de la société et de son marché, la même année, sur une même échelle. */
export function Marche() {
  const { a, ouvrir, actif } = useFil(), c = secteurDe(a.dossier)?.croissance;
  if (!c || !a.exercices.includes(c.annee) || a.valeur('croissance', c.annee).valeur === null) return null;
  const x = a.valeur('croissance', c.annee).valeur!, haut = Math.max(0, x, c.valeur), bas = Math.min(0, x, c.valeur), e = haut - bas || 1, ref = 'etude:croissance';
  const barre = (n: number, classe: string) => <span className="piste"><b style={{ left: `${(-bas / e) * 100}%` }} /><i className={classe} style={{ left: `${((Math.min(0, n) - bas) / e) * 100}%`, width: `${(Math.abs(n) / e) * 100}%` }} /></span>;
  return <figure className="cascade marche"><h3>{t('Évolution sur un an', 'Year-on-year change')} <span className="note">{c.annee}</span></h3>
    <ul><li className="total"><span>{a.dossier.nom}</span>{barre(x, '')}<Chiffre refe={`croissance_${c.annee}`} enfants={pourcent(x)} /></li>
      <li><span>{lire(c.perimetre).replace(/^./, z => z.toUpperCase())}</span>{barre(c.valeur, 'repere')}<button type="button" className={`chiffre${actif === ref ? ' actif' : ''}`} data-ref={ref} onClick={y => ouvrir(ref, y)}>{pourcent(c.valeur)}</button></li></ul></figure>;
}

/** Points d'analyse sectorielle, chacun relié à l'étude qui l'établit. */
export function Environnement() {
  const { a } = useFil(), s = secteurDe(a.dossier);
  if (!s) return null;
  return <><dl className="environnement">{s.points.map(p => <div key={p.theme}><dt>{themeLibelle(p.theme)}</dt><dd>{lire(p)} <Etude refe={`etude:${p.theme}`} preuves={p.preuves} /></dd></div>)}</dl>
    <p className="note">{t('Études utilisées :', 'Studies used:')} {s.etudes.map((e, i) => <span key={e.id}>{i > 0 && ' ; '}<a href={e.url} target="_blank" rel="noreferrer">{e.editeur}, {e.titre}</a> ({e.date.slice(0, 4)})</span>)}.</p></>;
}
