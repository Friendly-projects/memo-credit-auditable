import { useEffect, useRef, useState } from 'react';
import { useEtat } from './etat';
import { Fiche } from './Fiche';
import { Lancement } from './Lancement';
import { Methode } from './Methode';
import { Portefeuille } from './Portefeuille';
import { Suivi } from './Suivi';

const lireRoute = () => { const [chemin, requete] = location.hash.replace(/^#\/?/, '').split('?'); return { segments: chemin.split('/'), requete: new URLSearchParams(requete) }; };
export const aller = (chemin: string) => { location.hash = '#/' + chemin; };

export function App() {
  const [route, setRoute] = useState(lireRoute), { stockage } = useEtat(), principal = useRef<HTMLElement>(null), premier = useRef(true);
  useEffect(() => { const f = () => setRoute(lireRoute()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const [ecran, slug] = route.segments;
  useEffect(() => {
    scrollTo(0, 0);
    if (premier.current) premier.current = false; else principal.current?.focus({ preventScroll: true });
    if (ecran !== 'fiche') document.title = { suivi: 'Suivi', portefeuille: 'Portefeuille', methode: 'Comment ça marche' }[ecran] ? `${{ suivi: 'Suivi', portefeuille: 'Portefeuille', methode: 'Comment ça marche' }[ecran]} · Mémo crédit` : 'Mémo crédit';
  }, [ecran, slug]);
  const lien = (cible: string, texte: string) => <a href={`#/${cible}`} aria-current={(ecran ?? '') === cible ? 'page' : undefined}>{texte}</a>;
  return <>
    <a className="saut" href="#contenu" onClick={e => { e.preventDefault(); principal.current?.focus(); }}>Aller au contenu</a>
    <header className="barre"><a className="marque-site" href="#/">Mémo crédit</a><nav aria-label="Navigation principale">{lien('', 'Nouvelle analyse')}{lien('portefeuille', 'Portefeuille')}{lien('methode', 'Comment ça marche')}</nav></header>
    {!stockage && <p className="alerte-globale" role="alert">Ce navigateur refuse l'enregistrement local : vos modifications seront perdues à la fermeture de la page.</p>}
    <main id="contenu" ref={principal} tabIndex={-1} className={ecran === 'fiche' ? 'large' : ''}>
      {ecran === 'fiche' && slug ? <Fiche key={slug} slug={slug} source={route.requete.get('source')} /> : ecran === 'suivi' ? <Suivi /> : ecran === 'portefeuille' ? <Portefeuille /> : ecran === 'methode' ? <Methode /> : <Lancement />}
    </main>
  </>;
}
