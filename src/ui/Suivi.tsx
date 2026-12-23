import { useEffect, useState } from 'react';
import { nombre } from '../engine/format';
import { lire, t } from '../engine/langue';
import { ETAPES } from '../live/direct';
import { Icone } from './composants';
import { societeDe, useEtat } from './etat';

export function Suivi() {
  const { lot } = useEtat(), [maintenant, setMaintenant] = useState(Date.now());
  useEffect(() => { if (!lot || lot.fin) return; const i = setInterval(() => setMaintenant(Date.now()), 100); return () => clearInterval(i); }, [lot]);
  if (!lot) return <div className="vide"><h1>{t('Aucune analyse en cours', 'No analysis running')}</h1><p><a className="bouton principal" href="#/">{t('Lancer une analyse', 'Start an analysis')}</a></p></div>;
  const s = (ms: number) => `${nombre(Math.max(0, ms) / 1000, 1)}\u00a0s`, prets = lot.lignes.filter(l => l.statut === 'pret').length, arrets = lot.lignes.filter(l => l.statut === 'arret').length, n = lot.lignes.length;
  return <>
    <div className="titre-rang"><div><h1>{lot.fin ? t('Analyses terminées', 'Analyses complete') : t('Analyses en cours', 'Analyses in progress')}</h1><p role="status">{t(`${prets} fiche${prets > 1 ? 's' : ''} prête${prets > 1 ? 's' : ''} sur ${n}${arrets ? `, ${arrets} non réalisée${arrets > 1 ? 's' : ''}` : ''}`, `${prets} of ${n} memos ready${arrets ? `, ${arrets} not completed` : ''}`)}</p></div>
      <p className="chrono"><span className="note">{t('Temps total', 'Total time')}</span>{s((lot.fin ?? maintenant) - lot.debut)}</p></div>
    <ul className="suivi">{lot.lignes.map(l => <li key={l.slug} className={l.statut}>
      <div className="suivi-nom">{l.statut === 'pret' ? <a href={`#/fiche/${l.slug}`}>{l.nom || l.siren}</a> : <strong>{l.nom || l.siren}</strong>}<span className="note">{l.siren}</span></div>
      {l.statut === 'arret' ? <p className="motif"><Icone nom="attention" />{lire(l.message)}</p>
        : <ol className="etapes">{ETAPES.map((e, i) => <li key={i} className={i < l.etape ? 'fait' : i === l.etape ? 'encours' : ''}>{i < l.etape && <Icone nom="ok" />}{lire(e)}<span className="cache">{i < l.etape ? t(' : terminé', ': done') : i === l.etape ? t(' : en cours', ': in progress') : t(' : à venir', ': pending')}</span></li>)}</ol>}
      <span className="tab note">{l.duree !== undefined ? s(l.duree) : ''}</span>
    </li>)}</ul>
    {prets > 0 && lot.fin && n > 1 && <p><a className="bouton principal" href="#/portefeuille">{t('Voir le portefeuille', 'View portfolio')}</a></p>}
    {lot.lignes.some(l => societeDe(l.slug) !== l.siren) && <p className="note">{t("Pour les sociétés d'exemple, la collecte et l'extraction ont été faites à l'avance : le temps affiché est celui du chargement, des contrôles, des calculs et de la rédaction.", 'For the sample companies, collection and extraction were done in advance: the time shown covers loading, checks, calculations and drafting.')}</p>}
  </>;
}
