import { useEffect, useMemo, useState } from 'react';
import { Analyse, type Avis } from '../engine/analyse';
import { nomFichier, remplirPortefeuille, telecharger } from '../engine/excel';
import { afficher, dateLue, symbole, type Echelle } from '../engine/format';
import { langue, lire, t } from '../engine/langue';
import { BadgeAvis, secteur } from './composants';
import { charger, EXEMPLE, useEtat } from './etat';

const RANG: Record<Avis, number> = { defavorable: 0, reserve: 1, non_propose: 2, favorable: 3 };
const M: Echelle = { diviseur: 1e6, prefixe: 'M', decimales: 1 };
type Cle = 'nom' | 'secteur' | 'exercice' | 'ca' | 'marge_ebe' | 'levier' | 'couv_interets' | 'flux_apres_loyers' | 'avis' | 'alertes';
const colonnes = (): [Cle, string][] => [['nom', t('Raison sociale', 'Company')], ['avis', t("Proposition d'avis", 'Proposed opinion')], ['secteur', t('Secteur', 'Sector')], ['exercice', t('Clôture', 'Year-end')], ['ca', `${t("Chiffre d'affaires", 'Revenue')}, ${symbole(M)}`], ['marge_ebe', t("Marge d'EBE", 'EBITDA margin')], ['levier', t('Levier', 'Leverage')], ['couv_interets', t('EBE / intérêts', 'EBITDA / interest')], ['flux_apres_loyers', `${t('Flux libre après loyers', 'FCF after leases')}, ${symbole(M)}`], ['alertes', t('Alertes', 'Alerts')]];

/** Métier réel du groupe pour les exemples, sinon code NAF : celui d'une société de tête décrit souvent un siège. */
const metier = (a: Analyse) => lire(EXEMPLE.find(e => e.slug === a.dossier.slug)?.secteur) || secteur(a.dossier.identite.naf);

export function Portefeuille() {
  const { lot, dossiers, corrections, langue: l0 } = useEtat(), [tri, setTri] = useState<{ cle: Cle; sens: 1 | -1 }>({ cle: 'avis', sens: 1 }), [echecs, setEchecs] = useState<string[]>([]);
  const slugs = useMemo(() => { const p = lot?.lignes.filter(l => l.statut === 'pret').map(l => l.slug) ?? []; return p.length ? p : EXEMPLE.map(e => e.slug); }, [lot]);
  useEffect(() => { setEchecs([]); slugs.forEach(s => charger(s).catch(() => setEchecs(x => [...x, s]))); }, [slugs]);
  const analyses = useMemo(() => slugs.filter(s => dossiers[s]).map(s => new Analyse(dossiers[s], corrections[s])), [slugs, dossiers, corrections, l0]);
  const cle = (a: Analyse): string | number | null => {
    switch (tri.cle) {
      case 'nom': return a.dossier.nom; case 'secteur': return metier(a); case 'exercice': return a.dossier.clotures.at(-1)!;
      case 'avis': return RANG[a.avis()]; case 'alertes': return a.alertes().length; default: return a.valeur(tri.cle, a.dernier).valeur;
    }
  };
  const triees = [...analyses].sort((x, y) => {
    const a = cle(x), b = cle(y);
    if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1; // les valeurs absentes restent en bas
    return (typeof a === 'string' ? a.localeCompare(b as string, langue()) : a - (b as number)) * tri.sens || x.dossier.nom.localeCompare(y.dossier.nom, langue());
  });
  const manquants = slugs.length - analyses.length - echecs.length;
  return <>
    <div className="titre-rang"><div><h1>{t('Portefeuille', 'Portfolio')}</h1><p role="status">{t(`${analyses.length} contrepartie${analyses.length > 1 ? 's' : ''}${manquants > 0 ? `, chargement de ${manquants} fiche${manquants > 1 ? 's' : ''}…` : ''}${echecs.length ? `, ${echecs.length} non chargée${echecs.length > 1 ? 's' : ''}` : ''}`, `${analyses.length} counterpart${analyses.length > 1 ? 'ies' : 'y'}${manquants > 0 ? `, loading ${manquants} more…` : ''}${echecs.length ? `, ${echecs.length} not loaded` : ''}`)}</p></div>
      <button className="bouton principal" type="button" disabled={!analyses.length} onClick={() => telecharger(nomFichier(t('portefeuille', 'portfolio')), wb => remplirPortefeuille(wb, triees, location.origin + location.pathname))}>{t('Exporter en Excel', 'Export to Excel')}</button></div>
    <div className="defile" tabIndex={0} role="region" aria-label={t('Tableau du portefeuille', 'Portfolio table')}><table className="montants portefeuille"><caption className="cache">{t('Contreparties analysées. Les en-têtes trient le tableau.', 'Counterparties analysed. Column headers sort the table.')}</caption>
      <thead><tr>{colonnes().map(([k, l]) => <th key={k} scope="col" className={['nom', 'secteur', 'avis'].includes(k) ? 'gauche' : ''} aria-sort={tri.cle === k ? (tri.sens === 1 ? 'ascending' : 'descending') : 'none'}><button type="button" onClick={() => setTri({ cle: k, sens: tri.cle === k ? (-tri.sens as 1 | -1) : 1 })}>{l}{tri.cle === k && <span aria-hidden="true" className="fleche">{tri.sens === 1 ? '↑' : '↓'}</span>}</button></th>)}</tr></thead>
      <tbody>{triees.map(a => { const v = (id: string) => afficher(a.valeur(id, a.dernier), M), n = a.alertes(); return <tr key={a.dossier.slug}>
        <th scope="row"><a href={`#/fiche/${a.dossier.slug}`}>{a.dossier.nom}</a></th><td className="gauche"><BadgeAvis avis={a.avis()} /></td><td className="gauche">{metier(a) || '–'}</td><td>{dateLue(a.dossier.clotures.at(-1)!).replace(/([A-Z][a-z]{2})[a-z]+/, '$1')}</td><td>{v('ca')}</td><td>{v('marge_ebe')}</td><td>{v('levier')}</td><td>{v('couv_interets')}</td><td>{v('flux_apres_loyers')}</td><td title={n.map(x => x.texte).join('\n')}>{n.length}</td></tr>; })}</tbody>
    </table></div>
    <p className="note">{t('Pour une société analysée en direct, le secteur est celui du registre. Les avis sont des propositions automatiques, fondées sur des seuils de démonstration.', 'For companies analysed live, the sector is that of the registry. Opinions are automatic proposals based on demonstration thresholds.')}</p>
  </>;
}
