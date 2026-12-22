import { useEffect, useRef, useState } from 'react';
import { t, type Langue } from '../engine/langue';
import { choisirLangue, useEtat } from './etat';
import { Fiche } from './Fiche';
import { Lancement } from './Lancement';
import { Methode } from './Methode';
import { Portefeuille } from './Portefeuille';
import { Suivi } from './Suivi';

const lireRoute = () => { const [chemin, requete] = location.hash.replace(/^#\/?/, '').split('?'); return { segments: chemin.split('/'), requete: new URLSearchParams(requete) }; };
export const aller = (chemin: string) => { location.hash = '#/' + chemin; };

export function App() {
  const [route, setRoute] = useState(lireRoute), { stockage, langue } = useEtat(), principal = useRef<HTMLElement>(null), premier = useRef(true);
  useEffect(() => { const f = () => setRoute(lireRoute()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const [ecran, slug] = route.segments;
  useEffect(() => {
    scrollTo(0, 0);
    if (premier.current) premier.current = false; else principal.current?.focus({ preventScroll: true });
  }, [ecran, slug]);
  useEffect(() => {
    if (ecran === 'fiche') return;
    const titre = { suivi: t('Suivi', 'Progress'), portefeuille: t('Portefeuille', 'Portfolio'), methode: t('Comment ça marche', 'How it works') }[ecran], site = t('Mémo crédit', 'Credit memo');
    document.title = titre ? `${titre} · ${site}` : site;
  }, [ecran, langue]);
  const lien = (cible: string, texte: string) => <a href={`#/${cible}`} aria-current={(ecran ?? '') === cible ? 'page' : undefined}>{texte}</a>;
  const choix = (l: Langue, nom: string) => <button type="button" lang={l} aria-pressed={langue === l} aria-label={nom} title={nom} onClick={() => choisirLangue(l)}>{l.toUpperCase()}</button>;
  return <>
    <a className="saut" href="#contenu" onClick={e => { e.preventDefault(); principal.current?.focus(); }}>{t('Aller au contenu', 'Skip to content')}</a>
    <header className="barre"><a className="marque-site" href="#/"><svg viewBox="0 0 24 24" aria-hidden="true"><path className="trait" d="M4 5h16M4 19h11" /><path className="jaune" d="M4 12h16" /></svg>{t('Mémo crédit', 'Credit memo')}</a><nav aria-label={t('Navigation principale', 'Main navigation')}>{lien('', t('Nouvelle analyse', 'New analysis'))}{lien('portefeuille', t('Portefeuille', 'Portfolio'))}{lien('methode', t('Comment ça marche', 'How it works'))}</nav>
      <div className="langues" role="group" aria-label={t('Langue', 'Language')}>{choix('fr', 'Français')}{choix('en', 'English')}</div></header>
    {!stockage && <p className="alerte-globale" role="alert">{t("Ce navigateur refuse l'enregistrement local : vos modifications seront perdues à la fermeture de la page.", 'This browser blocks local storage: your changes will be lost when you close the page.')}</p>}
    <main id="contenu" ref={principal} tabIndex={-1} className={ecran === 'fiche' || !ecran ? 'large' : ''}>
      {ecran === 'fiche' && slug ? <Fiche key={slug} slug={slug} source={route.requete.get('source')} /> : ecran === 'suivi' ? <Suivi /> : ecran === 'portefeuille' ? <Portefeuille /> : ecran === 'methode' ? <Methode /> : <Lancement />}
    </main>
  </>;
}
