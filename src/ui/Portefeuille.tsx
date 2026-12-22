import { useEffect, useMemo, useState } from 'react';
import { Analyse, axeLibelle, NIVEAUX, niveauLibelle, type NiveauAxe } from '../engine/analyse';
import { nomFichier, remplirPortefeuille, telecharger } from '../engine/excel';
import { afficher, dateLue, symbole, type Echelle } from '../engine/format';
import { langue, lire, t } from '../engine/langue';
import { Icone, ICONE_NIVEAU, secteur } from './composants';
import { charger, EXEMPLE, useEtat } from './etat';

const M: Echelle = { diviseur: 1e6, prefixe: 'M', decimales: 1 };
const RANG: NiveauAxe[] = ['redhibitoire', 'majeur', 'vigilance', 'non_evalue', 'correct', 'solide'];

/** Métier réel du groupe pour les exemples, sinon code NAF : celui d'une société de tête décrit souvent un siège. */
const metier = (a: Analyse) => lire(EXEMPLE.find(e => e.slug === a.dossier.slug)?.secteur) || secteur(a.dossier.identite.naf);
const signaux = (a: Analyse) => NIVEAUX.map(n => ({ n, nb: a.alertes().filter(x => x.niveau === n).length }));

export function Portefeuille() {
  const { lot, dossiers, corrections, langue: l0 } = useEtat(), [tri, setTri] = useState<{ cle: string; sens: 1 | -1 }>({ cle: 'signaux', sens: -1 }), [echecs, setEchecs] = useState<string[]>([]);
  const slugs = useMemo(() => { const p = lot?.lignes.filter(l => l.statut === 'pret').map(l => l.slug) ?? []; return p.length ? p : EXEMPLE.map(e => e.slug); }, [lot]);
  useEffect(() => { setEchecs([]); slugs.forEach(s => charger(s).catch(() => setEchecs(x => [...x, s]))); }, [slugs]);
  const lignes = useMemo(() => slugs.filter(s => dossiers[s]).map(s => { const a = new Analyse(dossiers[s], corrections[s]); return { a, profil: a.profil(), sig: signaux(a) }; }), [slugs, dossiers, corrections, l0]);
  const axes = lignes[0]?.profil ?? [];
  const colonnes: [string, string, string?][] = [['nom', t('Société', 'Company'), 'gauche'],
    ...axes.map((x): [string, string, string] => [x.id, x.libelle, 'axe']), ['signaux', t('Signaux', 'Signals'), 'axe'], ['ca', `${t("Chiffre d'affaires", 'Revenue')}, ${symbole(M)}`], ['flux_apres_loyers', `${t('Flux libre après loyers', 'FCF after leases')}, ${symbole(M)}`]];
  const cle = ({ a, profil, sig }: typeof lignes[number]): string | number | null => {
    if (tri.cle === 'nom') return a.dossier.nom;
    if (tri.cle === 'signaux') return sig.reduce((s, x) => s * 100 + x.nb, 0);
    const axe = profil.find(x => x.id === tri.cle);
    // À niveau égal, l'ordre suit le ratio clé ; le levier se lit à l'envers des autres.
    return axe ? RANG.indexOf(axe.niveau) + Math.min(0.99, Math.max(0, 0.5 + (axe.id === 'endettement' ? -1 : 1) * (axe.cle.valeur ?? 0) / 200)) : a.valeur(tri.cle, a.dernier).valeur;
  };
  const triees = [...lignes].sort((x, y) => {
    const a = cle(x), b = cle(y);
    if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1; // les valeurs absentes restent en bas
    return (typeof a === 'string' ? a.localeCompare(b as string, langue()) : a - (b as number)) * tri.sens || x.a.dossier.nom.localeCompare(y.a.dossier.nom, langue());
  });
  const manquants = slugs.length - lignes.length - echecs.length, n = lignes.length;
  return <>
    <div className="titre-rang"><div><h1>{t('Portefeuille', 'Portfolio')}</h1><p role="status" className="discret">{t(`${n} contrepartie${n > 1 ? 's' : ''}${manquants > 0 ? `, chargement de ${manquants} fiche${manquants > 1 ? 's' : ''}…` : ''}${echecs.length ? `, ${echecs.length} non chargée${echecs.length > 1 ? 's' : ''}` : ''}`, `${n} counterpart${n > 1 ? 'ies' : 'y'}${manquants > 0 ? `, loading ${manquants} more…` : ''}${echecs.length ? `, ${echecs.length} not loaded` : ''}`)}</p></div>
      <button className="bouton principal" type="button" disabled={!n} onClick={() => telecharger(nomFichier(t('portefeuille', 'portfolio')), wb => remplirPortefeuille(wb, triees.map(x => x.a), location.origin + location.pathname))}>{t('Exporter en Excel', 'Export to Excel')}</button></div>
    <div className="feuille-simple"><div className="defile" tabIndex={0} role="region" aria-label={t('Tableau du portefeuille', 'Portfolio table')}><table className="montants portefeuille"><caption className="cache">{t('Contreparties analysées. Les en-têtes trient le tableau.', 'Counterparties analysed. Column headers sort the table.')}</caption>
      <thead><tr>{colonnes.map(([k, l, c]) => <th key={k} scope="col" className={c} aria-sort={tri.cle === k ? (tri.sens === 1 ? 'ascending' : 'descending') : 'none'}><button type="button" onClick={() => setTri({ cle: k, sens: tri.cle === k ? (-tri.sens as 1 | -1) : k === 'signaux' || k === 'ca' ? -1 : 1 })}>{l}{tri.cle === k && <span aria-hidden="true" className="fleche">{tri.sens === 1 ? '↑' : '↓'}</span>}</button>{axes.some(x => x.id === k) && <small>{axes.find(x => x.id === k)!.cle.libelle}</small>}</th>)}</tr></thead>
      <tbody>{triees.map(({ a, profil, sig }) => { const v = (id: string) => afficher(a.valeur(id, a.dernier), M); return <tr key={a.dossier.slug}>
        <th scope="row"><a href={`#/fiche/${a.dossier.slug}`}>{a.dossier.nom}</a><small>{metier(a) || '–'}, {dateLue(a.dossier.clotures.at(-1)!)}</small></th>
        {profil.map(x => <td key={x.id} className={`axe n-${x.niveau}`} title={[axeLibelle(x.niveau), ...x.motifs].join('\n')}><span><Icone nom={ICONE_NIVEAU[x.niveau]} />{afficher(x.cle, M)}</span><span className="cache">{t(' : ', ': ')}{axeLibelle(x.niveau)}</span></td>)}
        <td className="axe signaux" title={a.alertes().map(x => x.texte).join('\n')}>{sig.every(x => !x.nb) ? <span className="discret">{t('aucun', 'none')}</span> : sig.filter(x => x.nb).map(x => <span key={x.n} className={`badge n-${x.n}`}><Icone nom={ICONE_NIVEAU[x.n]} />{x.nb}<span className="cache"> {niveauLibelle(x.n)}</span></span>)}</td><td>{v('ca')}</td><td>{v('flux_apres_loyers')}</td></tr>; })}</tbody>
    </table></div>
    <p className="legende note">{([...RANG].reverse().filter(x => x !== 'non_evalue')).map(x => <span key={x} className={`badge n-${x}`}><Icone nom={ICONE_NIVEAU[x]} />{axeLibelle(x)}</span>)}</p></div>
    <p className="note">{t("Chaque case montre le ratio clé de l'axe. Sa couleur suit la règle la plus sévère de l'axe : un bon ratio peut donc être teinté par un autre signal. Seuils de démonstration, identiques pour tous les secteurs.", 'Each cell shows the key ratio of the axis. Its colour follows the most severe rule of the axis, so a good ratio may be tinted by another signal. Demonstration thresholds, identical across industries.')}</p>
  </>;
}
