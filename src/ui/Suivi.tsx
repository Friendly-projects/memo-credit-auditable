import { useEffect, useState } from 'react';
import { nombre } from '../engine/format';
import { ETAPES } from '../live/direct';
import { Icone } from './composants';
import { useEtat } from './etat';

export function Suivi() {
  const { lot } = useEtat(), [maintenant, setMaintenant] = useState(Date.now());
  useEffect(() => { if (!lot || lot.fin) return; const t = setInterval(() => setMaintenant(Date.now()), 100); return () => clearInterval(t); }, [lot]);
  if (!lot) return <div className="vide"><h1>Aucune analyse en cours</h1><p><a className="bouton principal" href="#/">Lancer une analyse</a></p></div>;
  const s = (ms: number) => `${nombre(Math.max(0, ms) / 1000, 1)}\u00a0s`, prets = lot.lignes.filter(l => l.statut === 'pret').length, arrets = lot.lignes.filter(l => l.statut === 'arret').length;
  return <>
    <div className="titre-rang"><div><h1>{lot.fin ? 'Analyses terminées' : 'Analyses en cours'}</h1><p role="status">{prets} fiche{prets > 1 ? 's' : ''} prête{prets > 1 ? 's' : ''} sur {lot.lignes.length}{arrets ? `, ${arrets} non réalisée${arrets > 1 ? 's' : ''}` : ''}</p></div>
      <p className="chrono"><span className="note">Temps total</span>{s((lot.fin ?? maintenant) - lot.debut)}</p></div>
    <ul className="suivi">{lot.lignes.map(l => <li key={l.slug} className={l.statut}>
      <div className="suivi-nom">{l.statut === 'pret' ? <a href={`#/fiche/${l.slug}`}>{l.nom || l.siren}</a> : <strong>{l.nom || l.siren}</strong>}<span className="note">{l.siren}</span></div>
      {l.statut === 'arret' ? <p className="motif"><Icone nom="reserve" />{l.message}</p>
        : <ol className="etapes">{ETAPES.map((e, i) => <li key={e} className={i < l.etape ? 'fait' : i === l.etape ? 'encours' : ''}>{i < l.etape && <Icone nom="favorable" />}{e}<span className="cache">{i < l.etape ? ' : terminé' : i === l.etape ? ' : en cours' : ' : à venir'}</span></li>)}</ol>}
      <span className="tab note">{l.duree !== undefined ? s(l.duree) : ''}</span>
    </li>)}</ul>
    {prets > 0 && lot.fin && <p><a className="bouton principal" href="#/portefeuille">Voir le portefeuille</a></p>}
    {lot.lignes.some(l => l.slug !== l.siren) && <p className="note">Pour les sociétés d'exemple, la collecte et l'extraction ont été faites à l'avance : le temps affiché est celui du chargement, des contrôles, des calculs et de la rédaction.</p>}
  </>;
}
