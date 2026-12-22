import { useEffect, useMemo, useState } from 'react';
import { Analyse, type Avis } from '../engine/analyse';
import { remplirPortefeuille, telecharger } from '../engine/excel';
import { afficher, dateFr } from '../engine/format';
import { BadgeAvis, secteur } from './composants';
import { charger, EXEMPLE, useEtat } from './etat';

const RANG: Record<Avis, number> = { defavorable: 0, reserve: 1, non_propose: 2, favorable: 3 };
type Cle = 'nom' | 'secteur' | 'exercice' | 'ca' | 'ebe' | 'levier' | 'avis' | 'alertes';
const COLONNES: [Cle, string][] = [['nom', 'Raison sociale'], ['secteur', 'Secteur (NAF)'], ['exercice', 'Clôture'], ['ca', "Chiffre d'affaires, M€"], ['ebe', 'EBE, M€'], ['levier', 'Levier'], ['avis', "Proposition d'avis"], ['alertes', 'Alertes']];
const M = { diviseur: 1e6, symbole: 'M€', decimales: 1 };

export function Portefeuille() {
  const { lot, dossiers, corrections } = useEtat(), [tri, setTri] = useState<{ cle: Cle; sens: 1 | -1 }>({ cle: 'avis', sens: 1 }), [echecs, setEchecs] = useState<string[]>([]);
  const slugs = useMemo(() => { const p = lot?.lignes.filter(l => l.statut === 'pret').map(l => l.slug) ?? []; return p.length ? p : EXEMPLE.map(e => e.slug); }, [lot]);
  useEffect(() => { setEchecs([]); slugs.forEach(s => charger(s).catch(() => setEchecs(x => [...x, s]))); }, [slugs]);
  const analyses = useMemo(() => slugs.filter(s => dossiers[s]).map(s => new Analyse(dossiers[s], corrections[s])), [slugs, dossiers, corrections]);
  const cle = (a: Analyse): string | number | null => {
    switch (tri.cle) {
      case 'nom': return a.dossier.nom; case 'secteur': return secteur(a.dossier.identite.naf); case 'exercice': return a.dossier.clotures.at(-1)!;
      case 'avis': return RANG[a.avis()]; case 'alertes': return a.alertes().length; default: return a.valeur(tri.cle, a.dernier).valeur;
    }
  };
  const triees = [...analyses].sort((x, y) => {
    const a = cle(x), b = cle(y);
    if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1; // les valeurs absentes restent en bas
    return (typeof a === 'string' ? a.localeCompare(b as string, 'fr') : a - (b as number)) * tri.sens || x.dossier.nom.localeCompare(y.dossier.nom, 'fr');
  });
  const manquants = slugs.length - analyses.length - echecs.length;
  return <>
    <div className="titre-rang"><div><h1>Portefeuille</h1><p role="status">{analyses.length} contrepartie{analyses.length > 1 ? 's' : ''}{manquants > 0 ? `, chargement de ${manquants} fiche${manquants > 1 ? 's' : ''}…` : ''}{echecs.length ? `, ${echecs.length} non chargée${echecs.length > 1 ? 's' : ''}` : ''}</p></div>
      <button className="bouton principal" type="button" disabled={!analyses.length} onClick={() => telecharger('portefeuille.xlsx', wb => remplirPortefeuille(wb, triees, location.origin + location.pathname))}>Exporter en Excel</button></div>
    <div className="defile" tabIndex={0} role="region" aria-label="Tableau du portefeuille"><table className="montants portefeuille"><caption className="cache">Contreparties analysées. Les en-têtes trient le tableau.</caption>
      <thead><tr>{COLONNES.map(([k, l]) => <th key={k} scope="col" className={['nom', 'secteur', 'avis'].includes(k) ? 'gauche' : ''} aria-sort={tri.cle === k ? (tri.sens === 1 ? 'ascending' : 'descending') : 'none'}><button type="button" onClick={() => setTri({ cle: k, sens: tri.cle === k ? (-tri.sens as 1 | -1) : 1 })}>{l}<span aria-hidden="true" className="fleche">{tri.cle === k ? (tri.sens === 1 ? '↑' : '↓') : ''}</span></button></th>)}</tr></thead>
      <tbody>{triees.map(a => { const v = (id: string) => afficher(a.valeur(id, a.dernier), M), n = a.alertes(); return <tr key={a.dossier.slug}>
        <th scope="row"><a href={`#/fiche/${a.dossier.slug}`}>{a.dossier.nom}</a></th><td className="gauche">{secteur(a.dossier.identite.naf) || '–'}</td><td>{dateFr(a.dossier.clotures.at(-1)!)}</td><td>{v('ca')}</td><td>{v('ebe')}</td><td>{v('levier')}</td><td className="gauche"><BadgeAvis avis={a.avis()} /></td><td title={n.map(x => x.texte).join('\n')}>{n.length}</td></tr>; })}</tbody>
    </table></div>
    <p className="note">Le secteur est celui de la société de tête au registre : pour un groupe, il décrit souvent une activité de siège. Les avis sont des propositions automatiques, fondées sur des seuils de démonstration.</p>
  </>;
}
