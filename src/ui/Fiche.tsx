import type { JSONContent } from '@tiptap/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Analyse, GRILLE, REGLES, seuilTexte, type ResultatRegle } from '../engine/analyse';
import { remplirClasseur, telecharger } from '../engine/excel';
import { afficher, dateFr, nombre } from '../engine/format';
import { rediger, TITRES } from '../engine/redaction';
import { verifier } from '../engine/verificateur';
import { BadgeAvis, BadgeNiveau, Chiffre, FilContexte, Icone, marque, secteur, Tableau } from './composants';
import { Editeur, Rendu, versDocument, versParagraphes } from './Editeur';
import { charger, enregistrerMemo, useEtat } from './etat';
import { lisible, Panneau } from './Panneau';

const PARTIES = Object.keys(TITRES);

export function Fiche({ slug, source }: { slug: string; source: string | null }) {
  const { dossiers, corrections, memos } = useEtat(), dossier = dossiers[slug];
  const [erreur, setErreur] = useState(''), [pile, setPile] = useState<string[]>(source ? [source] : []), [edition, setEdition] = useState(false), [active, setActive] = useState('1'), [retours, setRetours] = useState(0);
  const origine = useRef<HTMLElement | null>(null);
  useEffect(() => { charger(slug).catch(e => setErreur(e instanceof Error ? e.message : String(e))); }, [slug]);
  useEffect(() => { if (source) setPile([source]); }, [source]);
  const a = useMemo(() => dossier && new Analyse(dossier, corrections[slug]), [dossier, corrections, slug]);
  const sections = useMemo(() => a && rediger(a), [a]);

  const adresse = (ref?: string) => history.replaceState(null, '', `#/fiche/${slug}${ref ? `?source=${ref}` : ''}`);
  const ouvrir = useCallback((ref: string) => {
    setPile(p => {
      // Depuis le panneau on empile, pour revenir au ratio ; depuis la fiche on repart de zéro.
      const depuisPanneau = !!document.activeElement?.closest('.panneau');
      if (!depuisPanneau) origine.current = document.activeElement as HTMLElement;
      return depuisPanneau && p.length ? [...p, ref] : [ref];
    });
    adresse(ref);
  }, [slug]);
  const fermer = useCallback(() => { setPile([]); adresse(); origine.current?.focus(); }, [slug]);
  const retour = () => setPile(p => { const q = p.slice(0, -1); adresse(q.at(-1)); return q; });

  // Renvois numérotés de l'annexe imprimée : un numéro par donnée, dans l'ordre du tableau récapitulatif.
  const renvois = useMemo(() => new Map([...new Set([...GRILLE.indicateurs.map(i => i.id), ...Object.values(GRILLE.sections).flat()])].map((id, i) => [id, i + 1])), []);
  const fil = useMemo(() => a && { a, ouvrir, actif: pile.at(-1) ?? null, renvoi: (id: string) => renvois.get(id) ?? 0 }, [a, ouvrir, pile, renvois]);

  useEffect(() => {
    if (!a) return;
    document.title = `${a.dossier.nom} · Mémo crédit`;
    const o = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) setActive(e.target.id.slice(7)); }, { rootMargin: '-15% 0px -75% 0px' });
    document.querySelectorAll('section[id^="partie-"]').forEach(s => o.observe(s));
    return () => o.disconnect();
  }, [!!a]);

  if (erreur) return <div className="vide"><h1>Fiche indisponible</h1><p>{erreur}</p><p><a className="bouton principal" href="#/">Lancer une analyse</a></p></div>;
  if (!a || !sections || !fil) return <p className="vide" role="status">Chargement de la fiche…</p>;

  const d = a.dossier, avis = a.avis(), alertes = a.alertes(), forces = a.forces(), memo = memos[slug] ?? {}, cloture = dateFr(d.clotures.at(-1)!);
  const motifs = a.motifsSansAvis(), cles = d.direct ? ['ca', ...['ebe', 'autonomie', 'dette_caf', 'marge_ebe', 'res_op', 'res_net', 'gearing'].filter(id => a.valeur(id, a.dernier).valeur !== null)].slice(0, 5) : GRILLE.chiffres_cles;
  // Sous un avis favorable, une alerte n'est pas un motif : elle est annoncée comme un point à surveiller.
  const signaux = [...new Set(alertes.map(x => x.texte))], raisons = motifs.length ? motifs : avis === 'favorable' ? [...forces.slice(0, 3 - Math.min(signaux.length, 2)).map(x => x.texte), ...signaux.slice(0, 2).map(t => `À surveiller : ${t[0].toLowerCase()}${t.slice(1)}`)] : signaux.slice(0, 3);
  const nbModifs = Object.keys(corrections[slug] ?? {}).length + Object.keys(memo).length;

  const texte = (n: string) => {
    const s = sections.find(x => x.numero === n)!, genere = versDocument(s.paragraphes), modifie = memo[n];
    const maj = (doc: JSONContent) => enregistrerMemo(slug, n, JSON.stringify(versParagraphes(doc)) === JSON.stringify(s.paragraphes) && !/"marks"|List"/.test(JSON.stringify(doc)) ? null : doc);
    const libres = modifie ? verifier(versParagraphes(modifie), a).filter(e => e.startsWith('Nombre')).length : 0;
    return <div className="texte">
      {modifie && <p className="etat-partie"><span className="marque">modifié par l'analyste</span>{edition && <button type="button" className="lien" onClick={() => { enregistrerMemo(slug, n, null); setRetours(retours + 1); }}>Revenir au texte généré</button>}</p>}
      {/* La clé ne change qu'au retour au texte généré : la changer pendant la frappe recréerait l'éditeur et perdrait le curseur. */}
      {edition ? <Editeur key={retours} doc={modifie ?? genere} changer={maj} titre={s.titre} /> : <Rendu doc={modifie ?? genere} />}
      {libres > 0 && <p className="note">Cette partie contient {libres} nombre{libres > 1 ? 's' : ''} saisi{libres > 1 ? 's' : ''} à la main, sans source.</p>}
    </div>;
  };

  const contenu: Record<string, React.ReactNode> = {
    '1': texte('1'),
    '2': <><dl className="identite">
      <dt>Raison sociale</dt><dd>{d.identite.denomination}</dd><dt>SIREN</dt><dd className="tab">{d.siren}</dd><dt>Secteur (NAF)</dt><dd>{d.identite.naf ? `${secteur(d.identite.naf)} (${d.identite.naf})` : 'non disponible'}</dd>
      <dt>Création</dt><dd>{d.identite.creation ? dateFr(d.identite.creation) : 'non disponible'}</dd><dt>Siège</dt><dd>{d.identite.adresse ?? 'non disponible'}</dd>
      <dt>Dirigeants</dt><dd>{d.identite.dirigeants.length ? d.identite.dirigeants.map(x => `${x.nom}${x.qualite ? ` (${x.qualite.toLowerCase()})` : ''}`).join(', ') : 'non disponible'}</dd></dl>
      {texte('2')}
      {d.procedures.length > 0 && <ul className="liste">{d.procedures.map(p => <li key={p.id}><a href={p.url} target="_blank" rel="noreferrer">{dateFr(p.date)} : {p.nature}</a>{p.tribunal ? `, ${p.tribunal}` : ''}</li>)}</ul>}
      <p className="note">Source : <a href={d.identite.source} target="_blank" rel="noreferrer">registre des entreprises</a>, consulté le {dateFr(d.collecte)}.</p></>,
    '3': <Tableau titre="Tableau récapitulatif" groupes={GRILLE.themes.map(t => ({ libelle: t.libelle, ids: GRILLE.indicateurs.filter(i => i.theme === t.id).map(i => i.id) }))} />,
    ...Object.fromEntries(['4', '5', '6', '7'].map(n => [n, <><Tableau titre={TITRES[n]} ids={GRILLE.sections[n]} />{texte(n)}</>])),
    '8': <>{texte('8')}
      {alertes.length > 0 && <ul className="alertes">{alertes.map((x, i) => <li key={i}><BadgeNiveau niveau={x.niveau} /><div><p><strong>{x.texte}</strong>{x.ref && <> : <Chiffre refe={x.ref} complet renvoi /></>}{x.lien && <> : <a href={x.lien} target="_blank" rel="noreferrer">voir l'annonce</a></>}</p><p>{x.question}</p></div></li>)}</ul>}
      <details className="regles"><summary>Toutes les règles et leurs seuils</summary><Regles resultats={a.regles()} /></details></>,
    '9': <>{texte('9')}
      <h3>Documents utilisés</h3><ul className="liste">{d.documents.map(x => <li key={x.id}><a href={x.url} rel="noreferrer">{lisible(x.titre)}</a></li>)}</ul>{d.note && <p className="note">{d.note}</p>}
      <h3>Contrôles automatiques</h3><ul className="controles">{a.controles().map((c, i) => <li key={i} className={c.statut}><Icone nom={c.statut === 'ok' ? 'favorable' : 'reserve'} /><span>{c.libelle}<span className="cache">{c.statut === 'ok' ? ' : conforme' : ' : écart à examiner'}</span></span><span className="note">{c.detail}</span></li>)}</ul></>,
  };

  const pied = JSON.stringify("Document préparé automatiquement, à valider par un analyste."), tete = JSON.stringify(`${d.nom} · SIREN ${d.siren}`);
  return <FilContexte.Provider value={fil}>
    <style>{`@page { @top-left { content: ${tete}; } @top-right { content: "Édité le ${dateFr(new Date().toISOString().slice(0, 10))}"; } @bottom-left { content: ${pied}; } @bottom-right { content: "Page " counter(page) " sur " counter(pages); } }`}</style>
    <div className={`fiche${pile.length ? ' avec-panneau' : ''}`}>
      <nav className="sommaire" aria-label="Sommaire de la fiche"><ol>{PARTIES.map(n => <li key={n}><button type="button" aria-current={active === n ? 'true' : undefined} onClick={() => { const s = document.getElementById(`partie-${n}`)!; s.scrollIntoView(); s.focus({ preventScroll: true }); setActive(n); }}><span>{n}</span>{TITRES[n]}</button></li>)}</ol></nav>
      <article>
        <header className="entete"><div><h1>{d.nom}</h1><p>SIREN {d.siren} · Exercice clos le {cloture} · {d.direct ? `Comptes ${d.perimetre === 'social' ? 'sociaux' : 'consolidés'}, données ouvertes INPI-BCE` : 'Comptes consolidés IFRS, document officiel AMF'}</p></div>
          <div className="actions"><button type="button" className={`bouton${edition ? ' principal' : ''}`} aria-pressed={edition} onClick={() => setEdition(!edition)}>{edition ? 'Terminer' : 'Modifier'}</button>
            <button type="button" className="bouton" title="Ouvre l'impression : choisissez « Enregistrer au format PDF »" onClick={() => { setEdition(false); setTimeout(print, 60); }}>PDF</button>
            <button type="button" className="bouton" onClick={() => telecharger(`memo-${slug}.xlsx`, wb => remplirClasseur(wb, a, location.origin + location.pathname))}>Excel</button></div></header>
        {(edition || nbModifs > 0) && <p className="etat" role="status">{edition ? "Mode édition. Les changements s'enregistrent au fil de la frappe, dans ce navigateur." : `Fiche modifiée par l'analyste : ${nbModifs} changement${nbModifs > 1 ? 's' : ''}.`}</p>}

        <section className={`bandeau ${avis}`} aria-label="Proposition d'avis et chiffres clés">
          <div className="avis"><p className="note">Proposition d'avis, à valider par l'analyste</p><BadgeAvis avis={avis} />
            <ul>{raisons.map(t => <li key={t}>{t}</li>)}</ul></div>
          <dl className="cles">{cles.map((id, i) => { const v = a.valeur(id, a.dernier); return <div key={id} className={i === 0 ? 'premier' : ''}><dt>{a.libelle(id)}</dt><dd className={v.valeur === null ? 'absent' : ''}><Chiffre refe={v.ref} complet /></dd></div>; })}</dl>
        </section>

        {PARTIES.map(n => <section key={n} id={`partie-${n}`} className="partie" tabIndex={-1} aria-labelledby={`titre-${n}`}><h2 id={`titre-${n}`}><span>{n}</span>{TITRES[n]}</h2>{contenu[n]}</section>)}
        <Annexe renvois={renvois} a={a} />
      </article>
      {pile.length > 0 && <Panneau pile={pile} fermer={fermer} retour={retour} />}
    </div>
  </FilContexte.Provider>;
}

function Regles({ resultats }: { resultats: ResultatRegle[] }) {
  return <div className="defile" tabIndex={0} role="region" aria-label="Règles d'avis"><table className="montants"><thead><tr><th scope="col">Règle</th><th scope="col">Valeur</th><th scope="col">Vigilance</th><th scope="col">Majeur</th><th scope="col">Rédhibitoire</th><th scope="col">Résultat</th></tr></thead>
    <tbody>{resultats.map(r => { const s = (n: 'vigilance' | 'majeur' | 'redhibitoire') => { const x = REGLES.find(z => z.id === r.regle.id)!.niveaux[n]; return x ? seuilTexte(x, r.regle.unite) : '–'; };
      return <tr key={r.regle.id}><th scope="row">{r.regle.libelle}</th><td>{r.valeur.ref.startsWith('regle_') ? (r.valeur.valeur === null ? 'non disponible' : r.regle.unite === 'pct' ? `${nombre(r.valeur.valeur * 100, 1)}\u00a0%` : 'voir résultat net') : <Chiffre refe={r.valeur.ref} />}</td><td>{s('vigilance')}</td><td>{s('majeur')}</td><td>{s('redhibitoire')}</td><td>{r.niveau === 'conforme' ? 'conforme' : r.niveau === 'non_evalue' ? 'non évalué' : <BadgeNiveau niveau={r.niveau} />}</td></tr>; })}</tbody></table></div>;
}

/** Imprimée seulement : à l'écran, le panneau latéral joue ce rôle. */
function Annexe({ renvois, a }: { renvois: Map<string, number>; a: Analyse }) {
  return <section className="annexe"><h2>Annexe : sources et formules</h2><p>Les numéros entre crochets du mémo renvoient aux lignes de ce tableau.</p><table><thead><tr><th>N°</th><th>Donnée</th><th>Origine</th></tr></thead><tbody>{[...renvois].map(([id, n]) => {
    const v = a.valeur(id, a.dernier);
    const origine = v.montant ? a.exercices.map(ex => { const x = a.valeur(id, ex), m = x.montant, doc = a.dossier.documents.find(z => z.id === m?.source.document); if (!m || x.valeur === null) return `${ex} : non disponible`;
      const lieux = [...new Set(m.lignes.map(l => l.page))].map(p => { const i = doc?.pages.findIndex(z => z.id === p) ?? -1; return i < 0 ? '' : doc!.pages[i].rang ? `page ${doc!.pages[i].rang}` : `extrait ${i + 1}`; }).filter(Boolean).join(', ');
      return `${ex} : ${afficher(x, a.echelle, true)}${marque(x) ? ` (modifié par l'analyste, valeur d'origine ${x.origine == null ? 'non disponible' : afficher({ ...x, valeur: x.origine }, a.echelle, true)})` : ''}, ${doc?.cloture.slice(0, 4) === String(ex) ? 'document' : 'comparatif du document'} ${doc?.cloture.slice(0, 4) ?? ''}${lieux ? `, ${lieux}` : ''}${m.source.champ ? `, champ ${m.source.champ}` : m.lignes[0]?.libelle ? `, « ${m.lignes.map(l => l.libelle).join(' » et « ')} »` : ''}`; }).join('\n')
      : v.formule ? `${v.formule}\n${a.dernier} : ${v.pose ?? 'non disponible'}${v.raison ? `. ${v.raison}` : ''}` : v.raison ?? '';
    return <tr key={id}><td>{n}</td><td>{a.libelle(id)}</td><td>{origine}</td></tr>; })}</tbody></table>
    <p>Documents : {a.dossier.documents.map(x => `${lisible(x.titre)} (${x.url})`).join(' ; ')}</p></section>;
}
