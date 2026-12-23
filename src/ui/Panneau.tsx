import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { afficher, formater, symbole, lisible, type Echelle } from '../engine/format';
import { langue, lire, t } from '../engine/langue';
import type { Document, Unite, Valeur } from '../engine/types';
import { secteurDe } from '../engine/secteurs';
import { Chiffre, marque, useFil } from './composants';
import { corriger } from './etat';
import { pourcent } from './figures';

type Rect = [number, number, number, number];

/** Page du document officiel, avec le ou les passages surlignés. S'ouvre centrée sur le premier. */
export function Extrait({ doc, page, rects, decrit, dossier }: { doc: Document; page: string; rects: Rect[]; decrit: string; dossier: string }) {
  const p = doc.pages.find(x => x.id === page)!, cadre = useRef<HTMLDivElement>(null);
  const [entiere, setEntiere] = useState(false), [largeur, setLargeur] = useState(p.largeur * 0.92);
  const numero = p.rang ? `page ${p.rang}${p.total ? t(` sur ${p.total}`, ` of ${p.total}`) : ''}` : `${t('extrait', 'extract')} ${doc.pages.indexOf(p) + 1}`;
  const g = Math.min(...rects.map(r => r[0])), h = Math.min(...rects.map(r => r[1])), d = Math.max(...rects.map(r => r[0] + r[2])), b = Math.max(...rects.map(r => r[1] + r[3]));
  // Le zoom suit la largeur du passage : une phrase tient dans le cadre, un chiffre reste de près.
  useLayoutEffect(() => { const c = cadre.current; if (c) setLargeur(Math.max(c.clientWidth, Math.min(p.largeur * 0.92, (c.clientWidth - 32) / (d - g)))); }, [page, g, d]);
  useLayoutEffect(() => {
    const c = cadre.current; if (!c) return;
    const img = c.firstElementChild as HTMLElement, haut = (b - h) * img.offsetHeight, etendue = (d - g) * img.offsetWidth;
    // Un passage plus grand que le cadre se lit depuis son début.
    c.scrollTop = haut > c.clientHeight ? h * img.offsetHeight - 24 : ((h + b) / 2) * img.offsetHeight - c.clientHeight / 2;
    c.scrollLeft = etendue > c.clientWidth ? g * img.offsetWidth - 24 : ((g + d) / 2) * img.offsetWidth - c.clientWidth / 2;
  }, [page, entiere, largeur, g, h, d, b]);
  return <figure className="extrait">
    <figcaption><span>{numero[0].toUpperCase() + numero.slice(1)}</span><button type="button" className="lien" onClick={() => setEntiere(!entiere)}>{entiere ? t('Agrandir', 'Zoom in') : t('Voir toute la largeur', 'Fit to width')}</button></figcaption>
    <div className="cadre" ref={cadre} tabIndex={0} role="region" aria-label={`${lisible(doc.titre)}, ${numero}`}>
      <div className="page" style={{ width: entiere ? '100%' : largeur, aspectRatio: `${p.largeur} / ${p.hauteur}` }}>
        <img src={`${import.meta.env.BASE_URL}data/${dossier}/${p.id}.webp`} alt={`${t('Reproduction', 'Reproduction')}, ${numero}. ${t('Passage surligné :', 'Highlighted:')} ${decrit}`} />
        {rects.map((r, i) => <span key={i} className="surligne" style={{ left: `${r[0] * 100}%`, top: `${r[1] * 100}%`, width: `${r[2] * 100}%`, height: `${r[3] * 100}%` }} />)}
      </div>
    </div>
  </figure>;
}

const saisie = (u: Unite) => ({ montant: { suffixe: '', facteur: 1 }, pct: { suffixe: '%', facteur: 0.01 }, fois: { suffixe: 'x', facteur: 1 }, annees: { suffixe: t('ans', 'years'), facteur: 1 }, jours: { suffixe: t('jours', 'days'), facteur: 1 }, nombre: { suffixe: '', facteur: 1 }, pb: { suffixe: t('pb', 'bps'), facteur: 1e-4 } })[u];
/** Unité de saisie d'une valeur, et facteur vers l'unité de calcul. */
export const uniteSaisie = (u: Unite, e: Echelle) => (u === 'montant' ? { suffixe: symbole(e), facteur: e.diviseur } : saisie(u));
/** Lit un nombre saisi à la française ou à l'anglaise ; null s'il n'est pas clair. */
export function lireSaisi(texte: string): number | null {
  const s = texte.replace(/[\s\u00a0\u202f]/g, '').replace('−', '-');
  const n = Number(langue() === 'en' ? s.replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.') : s.replace(',', '.'));
  return s && Number.isFinite(n) ? n : null;
}

function Correction({ v }: { v: Valeur }) {
  const { a, cle } = useFil(), [ouvert, setOuvert] = useState(false), [texte, setTexte] = useState(''), [erreur, setErreur] = useState(false);
  const s = uniteSaisie(v.unite, a.echelle);
  if (v.modifie) return <div className="correction"><p>{v.origine == null ? <strong>{t("Saisi par l'analyste. La source ne donnait pas cette valeur.", 'Entered by the analyst. The source did not provide this value.')}</strong> : <><strong>{t("Modifié par l'analyste.", 'Changed by the analyst.')}</strong> {t("Valeur d'origine :", 'Original value:')} {formater(v.origine, v.unite, a.echelle, true)}.</>}</p><button type="button" className="bouton" onClick={() => corriger(cle, { [v.ref]: null })}>{v.origine == null ? t('Effacer la saisie', 'Clear the entry') : t("Rétablir la valeur d'origine", 'Restore original value')}</button></div>;
  if (!ouvert) return <button type="button" className="lien" onClick={() => { setOuvert(true); setTexte(''); }}>{v.valeur === null ? t('Saisir cette valeur', 'Enter this value') : t('Corriger cette valeur', 'Correct this value')}</button>;
  const valider = (e: React.FormEvent) => {
    e.preventDefault();
    const n = lireSaisi(texte);
    if (n === null) return setErreur(true);
    corriger(cle, { [v.ref]: n * s.facteur }); setOuvert(false); setErreur(false);
  };
  return <form className="correction" onSubmit={valider}>
    <label htmlFor="correction">{t('Nouvelle valeur', 'New value')}{s.suffixe && `${t(', en', ', in')} ${s.suffixe}`}</label>
    <div className="rang"><input id="correction" autoFocus inputMode="decimal" value={texte} onChange={e => setTexte(e.target.value)} aria-describedby="aide-correction" aria-invalid={erreur} /><button className="bouton" type="submit">{t('Appliquer', 'Apply')}</button><button className="lien" type="button" onClick={() => setOuvert(false)}>{t('Annuler', 'Cancel')}</button></div>
    <p id="aide-correction" className={erreur ? 'erreur' : 'note'}>{erreur ? t('Saisissez un nombre, par exemple 1 234,5.', 'Enter a number, for example 1,234.5.') : t("Les ratios et le profil seront recalculés. La valeur d'origine reste conservée.", 'Ratios and the profile will be recalculated. The original value is kept.')}</p>
  </form>;
}

const Document_ = ({ doc }: { doc: Document }) => <p className="doc">{lisible(doc.titre)}</p>;
const Officiel = ({ doc }: { doc: Document }) => <p><a href={doc.url} rel="noreferrer">{t('Télécharger le document officiel (archive ZIP)', 'Download the official document (ZIP archive, in French)')}</a></p>;

export function Panneau({ pile, clavier, fermer, retour }: { pile: string[]; clavier: boolean; fermer: () => void; retour: () => void }) {
  const { a } = useFil(), titre = useRef<HTMLHeadingElement>(null), ref = pile[pile.length - 1], d = a.dossier;
  const constat = (r: string) => (r.startsWith('constat:') ? d.annexes?.constats.find(c => c.id === r.slice(8)) : undefined);
  /** Point d'analyse sectorielle, ou évolution du marché : une affirmation et les fragments d'étude qui l'établissent. */
  const sect = secteurDe(d), etude = (r: string) => { if (!r.startsWith('etude:') || !sect) return undefined; const k = r.slice(6), m = sect.croissance; return k === 'croissance' ? m && { texte: `${lire(m.perimetre)}, ${m.annee}${t(' : ', ': ')}${pourcent(m.valeur)}`, preuves: [m] } : ((p = sect.points.find(x => x.theme === k)) => p && { texte: lire(p), preuves: p.preuves })(); };
  const nom = (r: string) => (constat(r) || etude(r) ? t('Extrait', 'Extract') : a.resoudre(r)?.libelle ?? '');
  const c = constat(ref), e = etude(ref), v = c || e ? null : a.resoudre(ref);
  // À la souris, le regard reste dans le mémo : seul un usage au clavier déplace le focus dans le panneau.
  useEffect(() => { titre.current?.closest('aside')?.scrollTo(0, 0); if (clavier) titre.current?.focus({ preventScroll: true }); }, [ref, clavier]);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') fermer(); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [fermer]);
  if (!v && !c && !e) return null;
  const mt = v?.montant, doc = mt && d.documents.find(x => x.id === mt.source.document), type = mt?.source.type;
  const pages = mt ? [...new Set(mt.lignes.filter(l => l.rect).map(l => l.page!))] : [];
  const echelle = mt?.lignes[0]?.echelle, somme = (mt?.lignes.length ?? 0) > 1;
  const genre = c || e || type === 'ixbrl' || type === 'annexe' || type === 'structure' ? 'Source' : type === 'hypothese' ? t('Hypothèse', 'Assumption') : type === 'saisie' ? t('Saisie', 'Input') : t('Calcul', 'Calculation');
  return <aside className="panneau" aria-label={t('Provenance du chiffre', 'Origin of the figure')}>
    <div className="panneau-tete">
      {pile.length > 1 ? <button type="button" className="lien" onClick={retour}>← {nom(pile[pile.length - 2])}</button> : <span className="note">{genre}</span>}
      <button type="button" className="bouton" onClick={fermer} title={t('Fermer (Échap)', 'Close (Esc)')}>{t('Fermer', 'Close')}</button>
    </div>

    {c && <>
      <h2 ref={titre} tabIndex={-1}>{t('Relevé dans le document', 'From the document')}</h2>
      <p>{lire(c.texte)}</p>
      {c.extraits.map((x, i) => { const src = d.documents.find(z => z.pages.some(p => p.id === x.page))!; return <div key={i}>{i === 0 && <Document_ doc={src} />}<Extrait doc={src} page={x.page} rects={x.rects} decrit={x.texte} dossier={d.slug} />{i === c.extraits.length - 1 && <Officiel doc={src} />}</div>; })}
      <p className="encart">{t("Passage choisi à la préparation du dossier. Le code a vérifié que les nombres du résumé figurent bien dans l'extrait surligné.", 'Passage selected when the file was prepared. The code checked that the figures in the summary appear in the highlighted extract. The document is in French.')}</p>
    </>}

    {e && <>
      <h2 ref={titre} tabIndex={-1}>{t('Étude sectorielle', 'Industry study')}</h2>
      <p>{e.texte}</p>
      {[...new Set(e.preuves.map(p => p.etude))].map(id => {
        const x = sect!.etudes.find(z => z.id === id)!, siennes = e.preuves.filter(p => p.etude === id), pages = [...new Set(siennes.map(p => p.page))];
        return <section key={id} className="etude"><p className="doc"><strong>{x.editeur}</strong><br />{x.titre}, {x.date.slice(0, 4)}</p>
          {pages.map(n => <Fragment key={n ?? 0}><blockquote lang={x.langue}>{siennes.filter(p => p.page === n).map((p, i) => <p key={i}><span className="surligneur">{p.extrait}</span></p>)}</blockquote>
            <p><a href={`${x.url}${n && /\.pdf($|\?)/i.test(x.url) ? `#page=${n}` : ''}`} target="_blank" rel="noreferrer">{n ? t(`Ouvrir l'étude, page ${n}`, `Open the study, page ${n}`) : t("Ouvrir l'étude", 'Open the study')}</a></p></Fragment>)}</section>; })}
      <p className="encart">{t("Résumé écrit à la préparation du dossier. Le code a vérifié que chaque nombre figure dans le fragment cité et que ce fragment se trouve dans l'étude. Ces chiffres de marché n'entrent dans aucun ratio.", 'Summary written when the file was prepared. The code checked that every figure appears in the quoted fragment and that the fragment is in the study. These market figures are not used in any ratio.')}</p>
    </>}

    {v && <>
      <h2 ref={titre} tabIndex={-1}>{v.libelle}, {v.exercice}</h2>
      <p className={`grand ${v.statut}`}>{afficher(v, a.echelle, true)}{marque(v, a) && <span className="marque">{marque(v, a)}</span>}</p>
      {v.raison && <p className="encart">{v.raison}</p>}

      {!mt && v.formule && <>
        <h3>{t('Formule', 'Formula')}</h3><p>{v.formule}</p>
        {v.pose && <><h3>{t('Calcul', 'Calculation')}</h3><p className="pose">{v.pose}</p></>}
        <h3>{t('Composantes', 'Components')}</h3>
        <ul className="composantes">{v.composantes!.map(r => { const x = a.resoudre(r); return x && <li key={r}><span>{x.libelle}, {x.exercice}</span><span><Chiffre refe={r} complet /></span></li>; })}</ul>
      </>}

      {mt && doc && (type === 'ixbrl' || type === 'annexe') && mt.lignes.length > 0 && <>
        <Document_ doc={doc} />
        <ul className="composantes">{mt.lignes.map((l, i) => <li key={i}><span>{l.signe < 0 ? '− ' : somme && i ? '+ ' : ''}{l.libelle ? `« ${l.libelle} »` : l.concept}</span><span className="tab">{l.texte}</span></li>)}</ul>
        <p className="note">{t('Texte exact du document', 'Exact wording of the document, in French')}{echelle ? `, ${t('exprimé en', 'stated in')} ${echelle === 9 ? t("milliards d'euros", 'billions of euros') : echelle === 6 ? t("millions d'euros", 'millions of euros') : t("milliers d'euros", 'thousands of euros')}` : ''}.{somme ? t(' Le montant est la somme de ces lignes.', ' The amount is the sum of these lines.') : ''}</p>
        {pages.map(p => { const ls = mt.lignes.filter(l => l.page === p); return <Extrait key={p} doc={doc} page={p} rects={ls.map(l => l.rect!)} decrit={ls.map(l => `${l.libelle ?? l.concept}, ${l.texte}`).join(' ; ')} dossier={d.slug} />; })}
        <Officiel doc={doc} />
        <details><summary>{t('Détail technique', 'Technical details')}</summary><dl className="technique">
          <dt>{t('Origine', 'Origin')}</dt><dd>{type === 'annexe' ? t('Passage choisi dans les annexes, relu dans la page', 'Passage selected in the notes, re-read on the page') : `${t('Balise', 'Tag')} ${mt.lignes.map(l => l.concept).join(', ')}`}</dd>
          <dt>{t('Fichier', 'File')}</dt><dd>{doc.fichier}</dd>{doc.empreinte && <><dt>{t('Empreinte SHA-256', 'SHA-256 checksum')}</dt><dd>{doc.empreinte}</dd></>}
          {mt.publie_avant && <><dt>{t("Publié l'année précédente", 'Published the previous year')}</dt><dd>{formater(mt.publie_avant.valeur, 'montant', a.echelle, true)}</dd></>}
        </dl></details>
      </>}

      {mt && doc && type === 'structure' && <>
        <Document_ doc={doc} />
        <dl className="technique"><dt>{t('Champ de la source', 'Source field')}</dt><dd>{mt.source.champ}</dd>{mt.source.brut !== undefined && <><dt>{t('Valeur dans la source', 'Value in the source')}</dt><dd>{mt.source.brut}</dd></>}{mt.source.reconstitue && <><dt>{t('Reconstitution', 'Reconstruction')}</dt><dd>{lire(mt.source.reconstitue)}</dd></>}{mt.source.formule_liasse && <><dt>{t('Codes de la liasse fiscale', 'French tax return codes')}</dt><dd>{mt.source.formule_liasse}</dd></>}</dl>
        {mt.source.reconstitue && <p className="encart">{t("La source publie ce ratio, pas ce montant. Le montant est déduit de la formule qu'elle documente, à l'arrondi près. À rapprocher de la liasse fiscale.", 'The source publishes this ratio, not this amount. The amount is derived from the formula it documents, subject to rounding. To be checked against the tax accounts.')}</p>}
        <p className="note">{mt.source.document === 'registre' ? t("Montant diffusé par le registre des entreprises. Aucune page de document n'est disponible.", 'Amount released by the business registry. No document page is available.') : t("Donnée ouverte diffusée par le ministère de l'Économie à partir des comptes déposés. Aucune page de document n'est disponible.", 'Open data released by the French Ministry of the Economy from filed accounts. No document page is available.')}</p>
        <p><a href={doc.url} target="_blank" rel="noreferrer">{t('Ouvrir la réponse de la source', 'Open the source response')}</a></p>
      </>}

      {type === 'hypothese' && <p className="encart">{t("Valeur fixée par la grille d'analyse, pas par la société. Vous pouvez la remplacer pour ce dossier.", 'Value set by the analysis grid, not by the company. You can replace it for this memo.')}</p>}
      {type === 'saisie' && <p className="encart">{v.id.startsWith('op_') ? t("Valeur du projet, saisie par le chargé d'affaires. Le bouton « Modifier le projet », en haut de la fiche, permet de la changer.", 'Project value, entered by the relationship manager. Use "Edit project" at the top of the memo to change it.') : t("Valeur saisie par l'analyste, sans document à l'appui.", 'Value entered by the analyst, with no supporting document.')}</p>}

      {v.note && <p className="encart">{v.note}</p>}
      {(mt ? !v.id.startsWith('op_') : v.statut === 'indisponible' && !v.id.startsWith('evol_') && !v.id.startsWith('regle_')) && <Correction key={v.ref} v={v} />}
    </>}
  </aside>;
}
