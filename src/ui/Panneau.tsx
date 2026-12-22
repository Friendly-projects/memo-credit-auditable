import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { afficher, dateFr, formater, nombre } from '../engine/format';
import type { Document, Ligne, Unite, Valeur } from '../engine/types';
import { Chiffre, marque, useFil } from './composants';
import { corriger } from './etat';

const lisible = (titre: string) => titre.replace(/\d{4}-\d{2}-\d{2}/, dateFr);

/** Page du document officiel, avec le ou les chiffres surlignés. Ouvre centrée sur le chiffre. */
function Extrait({ doc, page, lignes, dossier }: { doc: Document; page: string; lignes: Ligne[]; dossier: string }) {
  const p = doc.pages.find(x => x.id === page)!, cadre = useRef<HTMLDivElement>(null);
  const [entiere, setEntiere] = useState(false);
  const numero = p.rang ? `page ${p.rang}${p.total ? ` sur ${p.total}` : ''}` : `extrait ${doc.pages.indexOf(p) + 1}`;
  const zone = lignes[0].rect!;
  useLayoutEffect(() => {
    const c = cadre.current; if (!c) return;
    const img = c.firstElementChild as HTMLElement;
    c.scrollTop = (zone[1] + zone[3] / 2) * img.offsetHeight - c.clientHeight / 2;
    c.scrollLeft = (zone[0] + zone[2] / 2) * img.offsetWidth - c.clientWidth / 2;
  }, [page, entiere, zone]);
  return <figure className="extrait">
    <figcaption><span>{numero[0].toUpperCase() + numero.slice(1)}</span><button type="button" className="lien" onClick={() => setEntiere(!entiere)}>{entiere ? 'Agrandir sur le chiffre' : "Voir toute la largeur"}</button></figcaption>
    <div className="cadre" ref={cadre} tabIndex={0} role="region" aria-label={`${lisible(doc.titre)}, ${numero}`}>
      <div className="page" style={{ width: entiere ? '100%' : p.largeur * 0.92, aspectRatio: `${p.largeur} / ${p.hauteur}` }}>
        <img src={`${import.meta.env.BASE_URL}data/${dossier}/${p.id}.webp`} alt={`Reproduction : ${numero}. Montant surligné : ${lignes.map(l => `${l.libelle ?? l.concept}, ${l.texte}`).join(' ; ')}`} />
        {lignes.map((l, i) => <span key={i} className="surligne" style={{ left: `${l.rect![0] * 100}%`, top: `${l.rect![1] * 100}%`, width: `${l.rect![2] * 100}%`, height: `${l.rect![3] * 100}%` }} />)}
      </div>
    </div>
  </figure>;
}

const SAISIE: Record<Unite, { suffixe: string; facteur: number }> = { montant: { suffixe: '', facteur: 1 }, pct: { suffixe: '%', facteur: 0.01 }, fois: { suffixe: 'x', facteur: 1 }, annees: { suffixe: 'ans', facteur: 1 }, jours: { suffixe: 'jours', facteur: 1 } };

function Correction({ v, slug }: { v: Valeur; slug: string }) {
  const { a } = useFil(), [ouvert, setOuvert] = useState(false), [texte, setTexte] = useState(''), [erreur, setErreur] = useState('');
  const s = v.unite === 'montant' ? { suffixe: a.echelle.symbole, facteur: a.echelle.diviseur } : SAISIE[v.unite];
  if (v.modifie) return <div className="correction"><p><strong>Modifié par l'analyste.</strong> Valeur d'origine : {v.origine == null ? 'non disponible' : formater(v.origine, v.unite, a.echelle, true)}.</p><button type="button" className="bouton" onClick={() => corriger(slug, v.ref, null)}>Rétablir la valeur d'origine</button></div>;
  if (!ouvert) return <button type="button" className="lien" onClick={() => { setOuvert(true); setTexte(''); }}>Corriger cette valeur</button>;
  const valider = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(texte.replace(/[\s\u00a0\u202f]/g, '').replace('−', '-').replace(',', '.'));
    if (!texte.trim() || !Number.isFinite(n)) return setErreur('Saisissez un nombre, par exemple 1 234,5.');
    corriger(slug, v.ref, n * s.facteur); setOuvert(false); setErreur('');
  };
  return <form className="correction" onSubmit={valider}>
    <label htmlFor="correction">Nouvelle valeur, en {s.suffixe}</label>
    <div className="rang"><input id="correction" autoFocus inputMode="decimal" value={texte} onChange={e => setTexte(e.target.value)} aria-describedby="aide-correction" aria-invalid={!!erreur} /><button className="bouton" type="submit">Appliquer</button><button className="lien" type="button" onClick={() => setOuvert(false)}>Annuler</button></div>
    <p id="aide-correction" className={erreur ? 'erreur' : 'note'}>{erreur || "Les ratios et l'avis seront recalculés. La valeur d'origine reste conservée."}</p>
  </form>;
}

export function Panneau({ pile, fermer, retour }: { pile: string[]; fermer: () => void; retour: () => void }) {
  const { a } = useFil(), titre = useRef<HTMLHeadingElement>(null), ref = pile[pile.length - 1];
  const v = a.resoudre(ref), avant = pile.length > 1 ? a.resoudre(pile[pile.length - 2]) : null;
  useEffect(() => { titre.current?.focus(); titre.current?.closest('aside')?.scrollTo(0, 0); }, [ref]);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') fermer(); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [fermer]);
  if (!v) return null;
  const mt = v.montant, doc = mt && a.dossier.documents.find(d => d.id === mt.source.document);
  const pages = mt ? [...new Set(mt.lignes.filter(l => l.rect).map(l => l.page!))] : [];
  return <aside className="panneau" aria-label="Provenance du chiffre">
    <div className="panneau-tete">
      {avant ? <button type="button" className="lien" onClick={retour}>← {avant.libelle}</button> : <span className="note">{mt ? 'Source' : 'Calcul'}</span>}
      <button type="button" className="bouton" onClick={fermer}>Fermer</button>
    </div>
    <h2 ref={titre} tabIndex={-1}>{v.libelle}, {v.exercice}</h2>
    <p className={`grand ${v.statut}`}>{afficher(v, a.echelle, true)}{marque(v) && <span className="marque">{marque(v)}</span>}</p>
    {v.raison && <p className="encart">{v.raison}</p>}

    {!mt && v.formule && <>
      <h3>Formule</h3><p>{v.formule}</p>
      <h3>Composantes</h3>
      <ul className="composantes">{v.composantes!.map(r => { const c = a.resoudre(r); return c && <li key={r}><span>{c.libelle}, {c.exercice}</span><span><Chiffre refe={r} complet /></span></li>; })}</ul>
      {v.pose && <><h3>Calcul</h3><p className="pose">{v.pose}</p></>}
    </>}

    {mt && doc && !a.dossier.direct && mt.lignes.length > 0 && <>
      <p className="doc">{lisible(doc.titre)}</p>
      <ul className="composantes">{mt.lignes.map((l, i) => <li key={i}><span>{l.signe < 0 ? '− ' : mt.lignes.length > 1 && i ? '+ ' : ''}« {l.libelle ?? l.concept} »</span><span className="tab">{l.texte}</span></li>)}</ul>
      <p className="note">Texte exact du document{mt.lignes[0].echelle ? `, exprimé en ${mt.lignes[0].echelle === 6 ? "millions d'euros" : "milliers d'euros"}` : ''}{mt.lignes.length > 1 ? '. Le montant est la somme de ces lignes.' : '.'}</p>
      {pages.map(p => <Extrait key={p} doc={doc} page={p} lignes={mt.lignes.filter(l => l.page === p)} dossier={a.dossier.slug} />)}
      <p><a href={doc.url} rel="noreferrer">Télécharger le document officiel (archive ZIP)</a></p>
      <details><summary>Détail technique</summary><dl className="technique">
        <dt>Balise</dt><dd>{mt.lignes.map(l => l.concept).join(', ')}</dd><dt>Fichier</dt><dd>{doc.fichier}</dd>{doc.empreinte && <><dt>Empreinte SHA-256</dt><dd>{doc.empreinte}</dd></>}
        {mt.publie_avant && <><dt>Publié l'année précédente</dt><dd>{formater(mt.publie_avant.valeur, 'montant', a.echelle, true)}</dd></>}
      </dl></details>
    </>}

    {mt && doc && a.dossier.direct && <>
      <p className="doc">{lisible(doc.titre)}</p>
      <dl className="technique"><dt>Champ de la source</dt><dd>{mt.source.champ}</dd>{mt.source.brut !== undefined && <><dt>Valeur dans la source</dt><dd>{mt.source.brut}</dd></>}{mt.source.formule_liasse && <><dt>Codes de la liasse fiscale</dt><dd>{mt.source.formule_liasse}</dd></>}</dl>
      <p className="note">Donnée ouverte diffusée par le ministère de l'Économie à partir des comptes déposés. Aucune page de document n'est disponible.</p>
      <p><a href={doc.url} target="_blank" rel="noreferrer">Ouvrir la réponse de la source</a></p>
    </>}

    {v.note && <p className="encart">{v.note}</p>}
    {mt && <Correction key={v.ref} v={v} slug={a.dossier.slug} />}
  </aside>;
}
export { lisible, nombre };
