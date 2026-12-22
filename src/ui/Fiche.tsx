import type { JSONContent } from '@tiptap/core';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Analyse, GRILLE, seuilTexte, type Alerte, type ResultatRegle } from '../engine/analyse';
import { nomFichier, remplirClasseur, telecharger } from '../engine/excel';
import { afficher, dateLue, lisible, NON_DISPONIBLE } from '../engine/format';
import { champ, lire, t, type Texte } from '../engine/langue';
import { numeroDe, PARTIES, rediger, titres, type Partie } from '../engine/redaction';
import { secteurDe, themeLibelle } from '../engine/secteurs';
import { verifier } from '../engine/verificateur';
import { BadgeNiveau, Chiffre, Constats, FilContexte, Icone, marque, secteur, Tableau, useFil, type Fil } from './composants';
import { Editeur, Rendu, versDocument, versParagraphes } from './Editeur';
import { charger, cleMemo, enregistrerMemo, EXEMPLE, messageDe, useEtat } from './etat';
import { Bareme, Cascade, Echeancier, Environnement, Faits, Marche, Operation, Profil, Secteurs, Sensibilite, Suivi, traces, Trajectoire } from './figures';
import { Panneau } from './Panneau';

/** Texte à gauche, figure à droite quand la largeur le permet. */
const Duo = ({ texte, figure }: { texte: ReactNode; figure: ReactNode }) => <div className="duo"><div>{texte}</div><div className="duo-figure">{figure}</div></div>;
const phrase = (p: string, i = 0) => <Rendu key={i} doc={versDocument([p])} />;

export function Fiche({ slug, source }: { slug: string; source: string | null }) {
  const { dossiers, corrections, memos, operations, langue } = useEtat(), dossier = dossiers[slug];
  const [erreur, setErreur] = useState<Texte>(''), [pile, setPile] = useState<string[]>(source ? [source] : []), [clavier, setClavier] = useState(false), [edition, setEdition] = useState(false), [active, setActive] = useState<string>(PARTIES[0]), [retours, setRetours] = useState(0);
  const origine = useRef<HTMLElement | null>(null), ancre = useRef<{ e: HTMLElement; y: number } | null>(null);
  useEffect(() => { charger(slug).catch(e => setErreur(messageDe(e))); }, [slug]);
  useEffect(() => { if (source) setPile(p => (p.at(-1) === source ? p : [source])); }, [source]);
  const a = useMemo(() => dossier && new Analyse(dossier, corrections[slug], operations[slug]), [dossier, corrections, operations, slug, langue]);
  const sections = useMemo(() => a && rediger(a), [a]);

  /** Retient où se trouve l'élément lu : ouvrir ou fermer le panneau change la largeur du texte, pas la ligne sous les yeux. */
  const retenir = (e: HTMLElement | null) => { ancre.current = e?.isConnected ? { e, y: e.getBoundingClientRect().top } : null; };
  const ouvert = pile.length > 0;
  useLayoutEffect(() => {
    const x = ancre.current; ancre.current = null;
    if (!x?.e.isConnected) return;
    // Sur petit écran, le panneau occupe le bas : la ligne cliquée remonte si elle se retrouverait dessous.
    const bas = matchMedia('(max-width: 719px)').matches && ouvert ? innerHeight * 0.32 : innerHeight - 60;
    scrollBy({ top: x.e.getBoundingClientRect().top - Math.min(x.y, bas), behavior: 'instant' });
  }, [ouvert, pile]);

  const adresse = (ref?: string) => history.replaceState(null, '', `#/fiche/${slug}${ref ? `?source=${ref}` : ''}`);
  const ouvrir = useCallback<Fil['ouvrir']>((ref, e) => {
    // Depuis le panneau on empile, pour revenir au ratio ; depuis la fiche, le nouveau chiffre remplace l'ancien.
    const el = e?.currentTarget as HTMLElement | null, dedans = !!el?.closest('.panneau');
    if (!dedans) { origine.current = el; retenir(el); }
    setClavier(e?.detail === 0);
    setPile(p => (dedans && p.length ? [...p, ref] : [ref]));
    adresse(ref);
  }, [slug]);
  const fermer = useCallback(() => {
    const o = origine.current?.isConnected ? origine.current : document.querySelector<HTMLElement>('article .actif'), r = o?.getBoundingClientRect();
    // Si le lecteur a avancé depuis, c'est la partie sous ses yeux qui reste en place.
    const vu = r && r.top > 56 && r.top < innerHeight ? o : [...document.querySelectorAll<HTMLElement>('article p, article tr, article li, article h2')].find(x => x.getBoundingClientRect().top > 60) ?? null;
    retenir(vu); setPile([]); adresse(); o?.focus({ preventScroll: true });
  }, [slug]);
  const retour = () => setPile(p => { const q = p.slice(0, -1); adresse(q.at(-1)); return q; });

  // Renvois numérotés de l'annexe imprimée : un numéro par donnée affichée, dans l'ordre du mémo.
  const renvois = useMemo(() => {
    if (!a) return new Map<string, number>();
    const ids = [...GRILLE.indicateurs.map(i => i.id), ...Object.values(GRILLE.sections).flat().map(x => x.replace(/^-/, '')), ...a.donnees().map(m => m.poste)];
    return new Map([...new Set(ids)].filter(id => !(id.startsWith('op_') && !a.operation) && a.exercices.some(ex => a.valeur(id, ex).statut !== 'indisponible')).map((id, i) => [id, i + 1]));
  }, [a]);
  const actif = pile[0] ?? null;
  const fil = useMemo(() => a && { a, ouvrir, actif, renvoi: (id: string) => renvois.get(id) ?? 0 }, [a, ouvrir, actif, renvois]);

  useEffect(() => {
    if (!a) return;
    document.title = `${a.dossier.nom} · ${t('Mémo crédit', 'Credit memo')}`;
    const o = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) setActive(e.target.id.slice(7)); }, { rootMargin: '-15% 0px -75% 0px' });
    document.querySelectorAll('section[id^="partie-"]').forEach(s => o.observe(s));
    return () => o.disconnect();
  }, [!!a, langue]);
  // Un lien vers une source ouvre le mémo à l'endroit où ce chiffre est cité.
  useEffect(() => { if (a && source) document.querySelector(`article section.partie [data-ref="${CSS.escape(source)}"]`)?.scrollIntoView({ block: 'center', behavior: 'instant' }); }, [!!a]);

  if (erreur) return <div className="vide"><h1>{t('Fiche indisponible', 'Memo unavailable')}</h1><p>{lire(erreur)}</p><p><a className="bouton principal" href="#/">{t('Lancer une analyse', 'Start an analysis')}</a></p></div>;
  if (!a || !sections || !fil) return <p className="vide" role="status">{t('Chargement de la fiche…', 'Loading memo…')}</p>;

  const T = titres(), d = a.dossier, alertes = a.alertes(), forces = a.forces(), memo = memos[slug] ?? {}, cloture = dateLue(d.clotures.at(-1)!);
  // Un fait hors ratios (continuité d'exploitation, procédure collective) passe avant toute lecture des chiffres.
  const majeures = alertes.filter(x => x.constat || x.lien), metier = lire(EXEMPLE.find(e => e.slug === slug)?.secteur) || secteur(d.identite.naf);
  const modifiees = PARTIES.filter(n => memo[cleMemo(n)]), nbModifs = Object.keys(corrections[slug] ?? {}).length + modifiees.length, autre = langue === 'en' ? 'fr' as const : 'en' as const;

  const texte = (n: Partie) => {
    const s = sections.find(x => x.id === n)!, genere = versDocument(s.paragraphes), cle = cleMemo(n), modifie = memo[cle];
    const maj = (doc: JSONContent) => enregistrerMemo(slug, cle, JSON.stringify(versParagraphes(doc)) === JSON.stringify(s.paragraphes) && !/"marks"|List"/.test(JSON.stringify(doc)) ? null : doc);
    const libres = modifie ? verifier(versParagraphes(modifie), a).filter(e => /^(Nombre|Number)/.test(e)).length : 0;
    return <div className="texte">
      {modifie && <p className="etat-partie"><span className="marque">{t("modifié par l'analyste", 'edited by the analyst')}</span>{edition && <button type="button" className="lien" onClick={() => { enregistrerMemo(slug, cle, null); setRetours(retours + 1); }}>{t('Revenir au texte généré', 'Restore generated text')}</button>}</p>}
      {/* La clé ne change qu'au retour au texte généré ou au changement de langue : la changer pendant la frappe recréerait l'éditeur et perdrait le curseur. */}
      {edition ? <Editeur key={`${langue}${retours}`} doc={modifie ?? genere} changer={maj} titre={s.titre} /> : <Rendu doc={modifie ?? genere} />}
      {libres > 0 && <p className="note">{t(`Cette partie contient ${libres} nombre${libres > 1 ? 's' : ''} saisi${libres > 1 ? 's' : ''} à la main, sans source.`, `This section contains ${libres} manually entered number${libres > 1 ? 's' : ''}, without a source.`)}</p>}
      {!modifie && memo[cleMemo(n, autre)] && <p className="note">{t('Cette partie a été modifiée dans la version anglaise. Le texte français reste celui généré.', 'This section was edited in the French version. The English text is still the generated one.')}</p>}
    </div>;
  };
  const Motif = ({ x }: { x: Alerte }) => <>{x.texte}{x.ref && <>{t(' : ', ': ')}<Chiffre refe={x.ref} complet renvoi /></>}{x.lien && <>{t(' : ', ': ')}<a href={x.lien} target="_blank" rel="noreferrer">{x.date ? t(`annonce du ${dateLue(x.date)}`, `notice of ${dateLue(x.date)}`) : t("voir l'annonce", 'view notice')}</a></>}{x.constat && <>{t(' : ', ': ')}<button type="button" className="voir" data-ref={`constat:${x.constat}`} onClick={e => ouvrir(`constat:${x.constat}`, e)}>{t("voir l'extrait", 'view extract')}</button></>}</>;

  const contenu: Record<Partie, ReactNode> = {
    synthese: <><Duo texte={<>{texte('synthese')}{(forces.length > 0 || alertes.length > 0) && <div className="balance">
        <div><h3>{t('Forces', 'Strengths')}</h3>{forces.length ? <ul>{forces.map(f => <li key={f.ref}><Icone nom="plus" /><span>{f.texte}{t(' : ', ': ')}<Chiffre refe={f.ref} complet renvoi /></span></li>)}</ul> : <p className="note">{t('Aucun ratio ne dépasse les seuils de force de la grille.', 'No ratio exceeds the strength thresholds of the grid.')}</p>}</div>
        <div className="risques"><h3>{t('Risques', 'Risks')}</h3>{alertes.length ? <ul>{alertes.slice(0, 6).map((x, i) => <li key={i}><Icone nom="moins" /><span><Motif x={x} /></span></li>)}</ul> : <p className="note">{t("Aucune règle d'alerte n'est déclenchée.", 'No alert rule is triggered.')}</p>}
          {alertes.length > 6 && <p className="note">{t(`La liste complète figure en partie ${numeroDe('risques')}.`, `The full list is in section ${numeroDe('risques')}.`)}</p>}</div></div>}</>} figure={<Profil />} /><Trajectoire ids={traces(a)} titre={t('Trajectoire', 'Track record')} />
      <Constats themes={['continuite', 'evenement']} titre={t('Événements récents', 'Recent events')} /></>,
    contrepartie: <><Duo texte={texte('contrepartie')} figure={<dl className="identite">
      <dt>{t('Raison sociale', 'Company name')}</dt><dd>{d.identite.denomination}</dd><dt>SIREN</dt><dd className="tab">{d.siren}</dd><dt>{t('Secteur (NAF)', 'Sector (NAF code)')}</dt><dd>{d.identite.naf ? `${secteur(d.identite.naf)} (${d.identite.naf})` : NON_DISPONIBLE()}</dd>
      <dt>{t('Création', 'Founded')}</dt><dd>{d.identite.creation ? dateLue(d.identite.creation) : NON_DISPONIBLE()}</dd><dt>{t('Siège', 'Registered office')}</dt><dd>{d.identite.adresse ?? NON_DISPONIBLE()}</dd>
      <dt>{t('Dirigeants', 'Executives')}</dt><dd>{d.identite.dirigeants.length ? d.identite.dirigeants.map(x => `${x.nom}${x.qualite ? ` (${x.qualite.toLowerCase()})` : ''}`).join(', ') : NON_DISPONIBLE()}</dd></dl>} />
      <Secteurs />
      {d.procedures.length > 0 && <><h3>{t('Annonces au BODACC', 'BODACC notices')}</h3><ul className="liste">{d.procedures.map(p => <li key={p.id}><a href={p.url} target="_blank" rel="noreferrer">{dateLue(p.date)}{t(' : ', ': ')}{p.nature}</a>{p.tribunal ? `, ${p.tribunal}` : ''}</li>)}</ul></>}
      <p className="note">{t('Identité :', 'Identity:')} <a href={d.identite.source} target="_blank" rel="noreferrer">{t('registre des entreprises', 'French business registry')}</a>, {t('consulté le', 'accessed on')} {dateLue(d.collecte)}.</p></>,
    secteur: <><Duo texte={texte('secteur')} figure={<Marche />} /><Environnement /></>,
    ratios: <Tableau titre={T.ratios} groupes={d.direct ? GRILLE.themes.map(x => ({ libelle: champ(x, 'libelle'), ids: GRILLE.indicateurs.filter(i => i.theme === x.id).map(i => i.id) })) : GRILLE.themes.map(x => ({ libelle: champ(x, 'libelle'), ids: GRILLE.sections.ratios.filter(id => GRILLE.indicateurs.find(i => i.id === id)?.theme === x.id) }))} />,
    rentabilite: <><Duo texte={texte('rentabilite')} figure={<Trajectoire ids={['marge_ebe', 'res_net']} />} /><Tableau titre={T.rentabilite} ids={GRILLE.sections.rentabilite} forts={['ca', 'ebe', 'res_net']} /><Constats themes={['performance']} titre={t('Marche des affaires', 'Trading')} /></>,
    structure: <><Duo texte={texte('structure')} figure={<Trajectoire ids={['levier', 'autonomie']} />} /><Tableau titre={T.structure} ids={GRILLE.sections.structure} forts={['dette_nette']} /><Echeancier />
      <Faits titre={t('Lignes de crédit et covenants', 'Credit lines and covenants')} ids={['lignes_dispo', 'dette_variable', 'deconsolide', 'levier_ajuste', 'cov_max', 'cov_constate', 'marge_covenant', 'evenements', 'levier_evt']} />
      <Constats themes={['dette']} titre={t('Financement', 'Funding')} /><Bareme /></>,
    flux: <><Duo texte={texte('flux')} figure={<Cascade />} />{!d.direct && <><Tableau titre={t("Passage de l'EBE au flux libre", 'Bridge from EBITDA to free cash flow')} ids={GRILLE.sections.flux} forts={['ebe', 'flux_exploitation', 'flux_libre', 'flux_final']} /><h3>{t('Ratios de remboursement', 'Debt service ratios')}</h3></>}<Tableau titre={T.flux} ids={GRILLE.sections.remboursement} /></>,
    liquidite: <><Duo texte={texte('liquidite')} figure={<Trajectoire ids={['tresorerie', 'bfr_jours']} />} /><Tableau titre={T.liquidite} ids={GRILLE.sections.liquidite} forts={['liquidite_dispo', 'bfr']} /><Constats themes={['liquidite']} titre={t('Liquidité', 'Liquidity')} /></>,
    sensibilite: <>{texte('sensibilite')}<Sensibilite /><Operation slug={slug} /></>,
    risques: <>{texte('risques')}
      {alertes.length > 0 && <ul className="alertes">{alertes.map((x, i) => <li key={i}><BadgeNiveau niveau={x.niveau} /><div><p><strong><Motif x={x} /></strong></p>
        {x.attenuants.length > 0 && <div className="attenuant"><span>{t('Atténuation', 'Mitigants')}</span><div>{x.attenuants.map(phrase)}</div></div>}
        <div className="attenuant"><span>{t('À demander', 'To ask')}</span><div><p>{x.question}</p></div></div></div></li>)}</ul>}
      <Constats themes={['risque']} titre={t('Risques décrits par la société', 'Risks described by the company')} />
      <Suivi />
      <details className="regles"><summary>{t('Toutes les règles et leurs seuils', 'All rules and thresholds')}</summary><Regles resultats={a.regles()} /></details></>,
    limites: <>{texte('limites')}
      <h3>{t('Documents utilisés', 'Documents used')}</h3><ul className="liste">{d.documents.map(x => <li key={x.id}><a href={x.url} rel="noreferrer">{lisible(x.titre)}</a></li>)}</ul>{d.note && <p className="note">{lire(d.note)}</p>}
      <h3>{t('Contrôles automatiques', 'Automatic checks')}</h3><ul className="controles">{a.controles().map((c, i) => <li key={i} className={c.statut}><Icone nom={c.statut === 'ok' ? 'ok' : 'attention'} /><span>{c.libelle}<span className="cache">{c.statut === 'ok' ? t(' : conforme', ': pass') : t(' : écart à examiner', ': difference to review')}</span></span><span className="note">{c.detail}</span></li>)}</ul></>,
  };
  // Le classeur reprend le mémo tel qu'il est lu, modifications comprises.
  const lues = sections.map(s => { const m = memo[cleMemo(s.id)]; return m ? { ...s, paragraphes: versParagraphes(m) } : s; });

  const css = (s: string) => JSON.stringify(s).replace(/<\//g, '<\\/');
  return <FilContexte.Provider value={fil}>
    <style>{`@page { @top-left { content: ${css(`${d.nom} · SIREN ${d.siren}`)}; } @top-right { content: ${css(`${t('Édité le', 'Printed on')} ${dateLue(new Date().toISOString().slice(0, 10))}`)}; } @bottom-left { content: ${css(t('Document préparé automatiquement, à valider par un analyste.', 'Prepared automatically, to be validated by an analyst.'))}; } @bottom-right { content: "Page " counter(page) ${css(t(' sur ', ' of '))} counter(pages); } }`}</style>
    <div className={`fiche${ouvert ? ' avec-panneau' : ''}`}>
      <nav className="sommaire" aria-label={t('Sommaire de la fiche', 'Memo contents')}><ol>{PARTIES.map(n => <li key={n}><button type="button" aria-current={active === n ? 'true' : undefined} onClick={() => { const s = document.getElementById(`partie-${n}`)!; s.scrollIntoView(); s.focus({ preventScroll: true }); setActive(n); }}><span>{numeroDe(n)}</span>{T[n]}</button></li>)}</ol></nav>
      <article>
        <header className="entete"><div><h1>{d.nom}</h1><p>{metier || t('Secteur non renseigné', 'Sector not provided')}</p></div>
          <div className="actions"><button type="button" className={`bouton${edition ? ' principal' : ''}`} aria-pressed={edition} onClick={() => setEdition(!edition)}>{edition ? t('Terminer', 'Done') : t('Modifier', 'Edit')}</button>
            <button type="button" className="bouton" title={t("Ouvre l'impression : choisissez « Enregistrer au format PDF »", 'Opens the print dialog: choose "Save as PDF"')} onClick={() => { setEdition(false); setTimeout(print, 60); }}>PDF</button>
            <button type="button" className="bouton" onClick={() => telecharger(nomFichier(`memo-${slug}`), wb => remplirClasseur(wb, a, location.origin + location.pathname, lues))}>Excel</button></div></header>
        {(edition || nbModifs > 0) && <p className="etat" role="status">{edition ? t("Mode édition. Les changements s'enregistrent au fil de la frappe, dans ce navigateur.", 'Edit mode. Changes are saved as you type, in this browser.') : t(`Fiche modifiée par l'analyste : ${nbModifs} changement${nbModifs > 1 ? 's' : ''}.`, `Memo changed by the analyst: ${nbModifs} change${nbModifs > 1 ? 's' : ''}.`)}</p>}

        <dl className="reperes"><div><dt>{t('Exercice clos le', 'Year ended')}</dt><dd>{cloture}</dd></div><div><dt>{t('Comptes', 'Accounts')}</dt><dd>{d.direct ? t(`${d.perimetre === 'social' ? 'Sociaux' : 'Consolidés'}, données ouvertes`, `${d.perimetre === 'social' ? 'Stand-alone' : 'Consolidated'}, open data`) : t('Consolidés, IFRS', 'Consolidated, IFRS')}</dd></div>
          <div><dt>SIREN</dt><dd className="tab">{d.siren.replace(/(\d{3})(?=\d)/g, '$1\u00a0')}</dd></div><div><dt>{t('Données du', 'Data as of')}</dt><dd>{dateLue(d.collecte)}</dd></div></dl>
        {majeures.map((x, i) => <p key={i} className="alerte-dossier"><Icone nom="attention" /><span><Motif x={x} /></span></p>)}
        <p className="mode-emploi note"><span className="surligneur">{t('Chaque chiffre souligné', 'Every underlined figure')}</span> {t('ouvre sa source à côté du texte, sans quitter la lecture.', 'opens its source next to the text, so you can keep reading.')}</p>

        {PARTIES.map(n => <section key={n} id={`partie-${n}`} className="partie" tabIndex={-1} aria-labelledby={`titre-${n}`}><h2 id={`titre-${n}`}><span>{numeroDe(n)}</span>{T[n]}</h2>{contenu[n]}</section>)}
        <Annexe renvois={renvois} a={a} />
      </article>
      {ouvert && <Panneau pile={pile} clavier={clavier} fermer={fermer} retour={retour} />}
    </div>
  </FilContexte.Provider>;
}

function Regles({ resultats }: { resultats: ResultatRegle[] }) {
  const { a } = useFil();
  return <div className="defile" tabIndex={0} role="region" aria-label={t('Règles et seuils', 'Rules and thresholds')}><table className="montants"><thead><tr><th scope="col">{t('Règle', 'Rule')}</th><th scope="col">{t('Valeur', 'Value')}</th><th scope="col">{t('Vigilance', 'Watch')}</th><th scope="col">{t('Majeur', 'Major')}</th><th scope="col">{t('Critique', 'Critical')}</th><th scope="col">{t('Résultat', 'Result')}</th></tr></thead>
    <tbody>{resultats.map(r => { const s = (n: 'vigilance' | 'majeur' | 'redhibitoire') => { const x = r.regle.niveaux[n]; return x ? seuilTexte(x, r.regle.unite) : '–'; };
      return <tr key={r.regle.id}><th scope="row">{champ(r.regle, 'libelle')}</th><td>{r.valeur.ref.startsWith('regle_') ? afficher(r.valeur, a.echelle) : <Chiffre refe={r.valeur.ref} />}</td><td>{s('vigilance')}</td><td>{s('majeur')}</td><td>{s('redhibitoire')}</td><td>{r.niveau === 'conforme' ? t('conforme', 'pass') : r.niveau === 'non_evalue' ? t('non évalué', 'not assessed') : <BadgeNiveau niveau={r.niveau} />}</td></tr>; })}</tbody></table></div>;
}

/** Imprimée seulement : à l'écran, le panneau latéral joue ce rôle. */
function Annexe({ renvois, a }: { renvois: Map<string, number>; a: Analyse }) {
  const dp = t(' : ', ': '), d = a.dossier, sect = secteurDe(d);
  const lieu = (doc: typeof d.documents[number] | undefined, page?: string) => { const i = doc?.pages.findIndex(z => z.id === page) ?? -1; return i < 0 ? '' : doc!.pages[i].rang ? `page ${doc!.pages[i].rang}` : `${t('extrait', 'extract')} ${i + 1}`; };
  const origine = (id: string) => {
    const v = a.valeur(id, a.dernier), type = v.montant?.source.type;
    if (type === 'hypothese') return `${afficher(v, a.echelle, true)}, ${t("hypothèse de la grille d'analyse", 'assumption of the analysis grid')}`;
    if (type === 'saisie') return `${afficher(v, a.echelle, true)}, ${t("saisi par l'analyste", 'entered by the analyst')}`;
    if (!v.montant && v.formule) return `${v.formule}\n${a.dernier}${dp}${v.pose ?? NON_DISPONIBLE()}${v.raison ? `. ${v.raison}` : ''}`;
    if (!a.exercices.some(ex => a.valeur(id, ex).montant)) return v.raison ?? '';
    return a.exercices.filter(ex => type !== 'annexe' || a.valeur(id, ex).montant).map(ex => {
      const x = a.valeur(id, ex), m = x.montant, doc = d.documents.find(z => z.id === m?.source.document);
      if (!m || x.valeur === null) return `${ex}${dp}${NON_DISPONIBLE()}`;
      const lieux = [...new Set(m.lignes.map(l => lieu(doc, l.page)))].filter(Boolean).join(', '), an = doc?.cloture.slice(0, 4) ?? '';
      const modif = marque(x) ? ` (${t("modifié par l'analyste, valeur d'origine", 'changed by the analyst, original value')} ${x.origine == null ? NON_DISPONIBLE() : afficher({ ...x, valeur: x.origine }, a.echelle, true)})` : '';
      return `${ex}${dp}${afficher(x, a.echelle, true)}${modif}, ${an === String(ex) ? t('document', 'document') : t('comparatif du document', 'comparative in document')} ${an}${lieux ? `, ${lieux}` : ''}${m.source.champ ? `, ${t('champ', 'field')} ${m.source.champ}` : m.lignes[0]?.libelle ? `, « ${m.lignes.map(l => l.libelle).join(' » + « ')} »` : ''}`;
    }).join('\n');
  };
  return <section className="annexe"><h2>{t('Annexe : sources et formules', 'Appendix: sources and formulas')}</h2><p>{t('Les numéros entre crochets du mémo renvoient aux lignes de ce tableau.', 'Numbers in square brackets in the memo refer to the rows of this table.')}</p><table><thead><tr><th>{t('N°', 'No.')}</th><th>{t('Donnée', 'Item')}</th><th>{t('Origine', 'Origin')}</th></tr></thead>
    <tbody>{[...renvois].map(([id, n]) => <tr key={id}><td>{n}</td><td>{a.libelle(id)}</td><td>{origine(id)}</td></tr>)}</tbody></table>
    {d.annexes && <><h3>{t('Faits relevés dans le document', 'Facts taken from the document')}</h3><table><tbody>{d.annexes.constats.map(c => <tr key={c.id}><td>{lire(c.texte)}</td><td>{[...new Set(c.extraits.map(x => { const doc = d.documents.find(z => z.pages.some(p => p.id === x.page)); return `${t('document', 'document')} ${doc?.cloture.slice(0, 4)}, ${lieu(doc, x.page)}`; }))].join(' ; ')}</td></tr>)}</tbody></table></>}
    {sect && <><h3>{t('Études sectorielles', 'Industry studies')}</h3><table><tbody>{sect.points.map(p => <tr key={p.theme}><td>{themeLibelle(p.theme)}</td><td>{[...new Set(p.preuves.map(x => { const e = sect.etudes.find(z => z.id === x.etude)!; return `${e.editeur}, ${e.titre}, ${e.date.slice(0, 4)}${x.page ? `, page ${x.page}` : ''} (${e.url})`; }))].join('\n')}</td></tr>)}</tbody></table></>}
    <p>{t('Documents : ', 'Documents: ')}{d.documents.map(x => `${lisible(x.titre)} (${x.url})`).join(' ; ')}</p></section>;
}
