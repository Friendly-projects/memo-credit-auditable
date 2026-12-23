import { chocTexte, type ResultatRegle } from '../engine/analyse';
import { symbole } from '../engine/format';
import { champ, lire, t } from '../engine/langue';
import { numeroDe } from '../engine/redaction';
import { BadgeNiveau, Chiffre, Icone, useFil } from './composants';
import { versDocument, Rendu } from './Editeur';
import { exempleProjet, saisirAvis, useEtat } from './etat';

const Situation = ({ r }: { r: ResultatRegle }) => (r.niveau === 'conforme' ? <span className="badge n-correct"><Icone nom="ok" />{t('dans les repères', 'within guidelines')}</span> : r.niveau === 'non_evalue' ? <span className="badge n-non_evalue"><Icone nom="tiret" />{t('non évalué', 'not assessed')}</span> : <BadgeNiveau niveau={r.niveau} />);

/** Une seule colonne de valeurs : le projet n'a pas d'historique. */
function Bloc({ titre, ids, forts = [] }: { titre: string; ids: string[]; forts?: string[] }) {
  const { a, renvoi } = useFil(), N = a.dernier, connus = ids.filter(id => a.valeur(id, N).valeur !== null);
  if (!connus.length) return null;
  return <div><h3>{titre}</h3><table className="montants colonne"><caption className="cache">{titre}</caption><tbody>{connus.map(id => <tr key={id} className={forts.includes(id) ? 'fort' : ''}><th scope="row">{a.libelle(id)}<sup className="renvoi">[{renvoi(id)}]</sup></th><td><Chiffre refe={`${id}_${N}`} complet /></td></tr>)}</tbody></table></div>;
}

/** Les ratios de l'emprunteur avant et après, puis avec un choc. Aucune conclusion : le lecteur juge. */
function AvantApres() {
  const { a } = useFil(), N = a.dernier, su = (id: string) => !!id && a.valeur(id, N).valeur !== null, lignes = a.avantApres();
  if (!lignes.length) return <p className="note">{t("L'effet sur les ratios de l'emprunteur ne peut pas être mesuré : sa dette nette ou son EBE manque. Ces montants se saisissent avec « Compléter les comptes ».", 'The effect on the borrower\'s ratios cannot be measured: its net debt or EBITDA is missing. Enter these amounts with "Complete the accounts".')}</p>;
  const choc = !a.metier.sensibilite.points && lignes.some(l => su(l[2]));
  const cellule = (id: string, r: string) => { if (!su(id)) return <td>–</td>; const n = r && a.regle(r) ? a.niveauDe(r, a.valeur(id, N).valeur) : null; return <td><Chiffre refe={`${id}_${N}`} />{n && n !== 'conforme' && <> <BadgeNiveau niveau={n} /></>}</td>; };
  return <><h3>{t("L'emprunteur avant et après le projet", 'The borrower before and after the project')}</h3>
    <div className="defile" tabIndex={0} role="region" aria-label={t('Avant et après le projet', 'Before and after the project')}><table className="montants"><thead><tr><th scope="col">{t('Montants en', 'Amounts in')} {symbole(a.echelle)}</th><th scope="col">{t('Avant', 'Before')}</th><th scope="col">{t('Après', 'After')}</th>{choc && <th scope="col">{t('Après, EBE', 'After, EBITDA')} {chocTexte(a, 'choc_b')}</th>}</tr></thead>
      <tbody>{lignes.map(([x, y, z, r]) => <tr key={x}><th scope="row">{a.libelle(x)}</th>{cellule(x, r)}{cellule(y, r)}{choc && cellule(z, r)}</tr>)}</tbody></table></div></>;
}

export const Avertissement = () => { const { cle } = useFil(), x = exempleProjet(cle), { projets } = useEtat(); return x && !projets[cle] ? <p className="avertissement"><Icone nom="attention" /><span>{lire(x.avertissement)}</span></p> : null; };

/** Tout ce qu'un comité demande sur le projet : montage, effet, questions, pièces, garanties, covenants. */
export function PartieProjet({ texte }: { texte: React.ReactNode }) {
  const { a } = useFil(), p = a.typeProjet!, regles = a.reglesProjet(), rang = ['redhibitoire', 'majeur', 'vigilance', 'non_evalue', 'conforme'];
  const liste = (titre: string, x: { fr: string; en: string; ref?: string }[]) => x.length > 0 && <div><h3>{titre}</h3><ul className="liste">{x.map(l => <li key={l.fr}>{lire(l)}{l.ref && a.valeur(l.ref, a.dernier).valeur !== null && <span className="note"> {t('après projet :', 'pro forma:')} <Chiffre refe={`${l.ref}_${a.dernier}`} complet /></span>}</li>)}</ul></div>;
  return <><Avertissement />{texte}
    <div className="blocs">{p.tableaux.map(x => <Bloc key={x.libelle} titre={champ(x, 'libelle')} ids={x.ids} forts={x.forts} />)}</div>
    <AvantApres />
    <h3>{t('Ce que le comité demandera', 'What the committee will ask')}</h3>
    <ul className="questions">{[...regles].sort((x, y) => rang.indexOf(x.niveau) - rang.indexOf(y.niveau)).map(r => { const s = a.preuve(r.regle); return <li key={r.regle.id}>
      <div className="question-tete"><strong>{champ(r.regle, 'sujet')}</strong><Situation r={r} /></div>
      {s ? <Rendu doc={versDocument([s])} /> : <p className="note">{t('Les montants saisis ne suffisent pas pour répondre par un chiffre.', 'The amounts entered are not enough to answer with a figure.')}</p>}
      {r.niveau !== 'conforme' && <div className="attenuant"><span>{t('À justifier', 'To justify')}</span><div><p>{champ(r.regle, 'question')}</p></div></div>}</li>; })}</ul>
    <h3>{t('À documenter, hors des chiffres', 'To be documented, beyond the figures')}</h3>
    <dl className="environnement documenter">{p.documenter.map(x => <div key={x.fr}><dt>{lire(x)}</dt><dd>{lire(x.demander)}</dd></div>)}</dl>
    <div className="blocs">{liste(t('Pièces à réunir', 'Documents to collect'), p.pieces)}{liste(t('Garanties usuelles à discuter', 'Usual security to discuss'), p.garanties)}{liste(t('Covenants à discuter', 'Covenants to discuss'), p.covenants)}</div>
    <p className="note">{t("Seuils et listes de démonstration, à remplacer par la politique de crédit de l'établissement.", "Demonstration thresholds and lists, to be replaced by the institution's credit policy.")}</p></>;
}

/** Réservé au chargé d'affaires : l'outil n'écrit rien ici. */
export function PartieAvis() {
  const { cle, a } = useFil(), { avis } = useEtat(), texte = avis[cle] ?? '', n = numeroDe(a, 'projet');
  return <div className="avis"><label htmlFor="avis">{t(`Votre position sur le projet, les conditions que vous proposez, vos réponses aux points de la partie ${n}. L'outil ne propose pas d'avis.`, `Your position on the project, the terms you propose, your answers to the points in section ${n}. The tool does not suggest an opinion.`)}</label>
    <textarea id="avis" rows={6} value={texte} onChange={e => saisirAvis(cle, e.target.value)} />
    <p className="avis-imprime">{texte || t('À compléter', 'To be completed')}</p></div>;
}
