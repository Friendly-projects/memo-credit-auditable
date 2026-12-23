import { createContext, useContext, type MouseEvent, type ReactNode } from 'react';
import naf from '../../commun/naf.json';
import nafEn from '../../commun/naf-en.json';
import { axeLibelle, niveauLibelle, type Analyse, type Niveau, type NiveauAxe } from '../engine/analyse';
import { afficher, formater, nombre, symbole } from '../engine/format';
import { langue, lire, t } from '../engine/langue';
import type { Constat, Unite, Valeur } from '../engine/types';

/** ouvrir : la source s'affiche dans le panneau. L'événement dit d'où vient le clic, pour ne pas déplacer la lecture. */
export interface Fil { a: Analyse; /** Clé de la fiche : société, ou société et projet d'exemple. */ cle: string; ouvrir: (ref: string, e?: { currentTarget: EventTarget | null; detail: number }) => void; actif: string | null; renvoi: (id: string) => number }
export const FilContexte = createContext<Fil>(null!);
export const useFil = () => useContext(FilContexte);

export const secteur = (code: string | null) => (code ? ((langue() === 'en' ? nafEn : naf) as Record<string, string>)[code.slice(0, 2)] ?? '' : '');

const TRACES: Record<string, string> = {
  ok: 'M4 10.5l4 4 8-9', attention: 'M10 5v6M10 14.5v.5', croix: 'M5.5 5.5l9 9M14.5 5.5l-9 9', tiret: 'M5 10h10', egal: 'M5 7.5h10M5 12.5h10', plus: 'M10 4.5v11M4.5 10h11', moins: 'M4.5 10h11', triangle: 'M10 4.5l6.5 11h-13z', fait: 'M10 9v6M10 5v.5',
};
export function Icone({ nom }: { nom: string }) {
  return <svg className="icone" viewBox="0 0 20 20" aria-hidden="true"><path d={TRACES[nom]} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
export const ICONE_NIVEAU: Record<NiveauAxe, string> = { solide: 'ok', correct: 'egal', vigilance: 'attention', majeur: 'triangle', redhibitoire: 'croix', non_evalue: 'tiret' }; // pas de tiret pour un niveau courant : devant un ratio, il se lirait comme un signe moins
export const BadgeAxe = ({ niveau }: { niveau: NiveauAxe }) => <span className={`badge n-${niveau}`}><Icone nom={ICONE_NIVEAU[niveau]} />{axeLibelle(niveau)}</span>;
export const BadgeNiveau = ({ niveau }: { niveau: Niveau }) => <span className={`badge n-${niveau}`}><Icone nom={ICONE_NIVEAU[niveau]} />{niveauLibelle(niveau)}</span>;

/** « modifié » : corrigé à la main. « saisi » : la source ne donnait rien. « recalculé » : dépend d'une de ces valeurs ; inutile à dire quand toute la fiche est saisie. */
export const marque = (v: Valeur, a: Analyse) => (!v.modifie ? null : v.montant ? (v.origine == null ? t('saisi', 'entered') : t('modifié', 'changed')) : a.dossier.vide ? null : t('recalculé', 'recalculated'));

/** Un chiffre du mémo : toujours un bouton qui ouvre sa provenance. Aucun autre composant n'affiche de valeur. */
export function Chiffre({ refe, complet = false, renvoi = false, enfants }: { refe: string; complet?: boolean; renvoi?: boolean; enfants?: ReactNode }) {
  const { a, ouvrir, actif, renvoi: numero } = useFil();
  if (refe.startsWith('exercice_')) return <>{refe.slice(9)}</>;
  const v = a.resoudre(refe);
  if (!v) return <span className="erreur">{t('référence inconnue', 'unknown reference')}</span>;
  const m = marque(v, a), aide = v.montant ? t('Voir la source : ', 'View source: ') : t('Voir le calcul : ', 'View calculation: ');
  return <>
    <button type="button" className={`chiffre ${v.statut}${actif === refe ? ' actif' : ''}`} data-ref={refe} onClick={e => ouvrir(refe, e)} title={`${aide}${v.libelle}, ${v.exercice}${v.raison ? `. ${v.raison}` : ''}`}>{enfants ?? afficher(v, a.echelle, complet)}</button>
    {m && <span className="marque">{m}</span>}
    {renvoi && numero(v.id.replace(/^evol_/, '')) > 0 && <sup className="renvoi">[{numero(v.id.replace(/^evol_/, ''))}]</sup>}
  </>;
}

/** Dernière colonne des tableaux : évolution en % pour un montant, écart pour un ratio. */
export function Variation({ id, unite }: { id: string; unite: Unite }) {
  const { a } = useFil(), n = a.dernier;
  const v1 = a.valeur(id, n).valeur, v0 = a.valeur(id, n - 1).valeur;
  if (v1 === null || v0 === null) return <span className="discret">–</span>;
  if (unite === 'montant') {
    const e = a.variation(id, n);
    if (e.valeur === null) return <abbr title={e.raison}>{t('n. s.', 'n.m.')}</abbr>;
    return <Chiffre refe={e.ref} enfants={(e.valeur > 0 ? '+' : '') + formater(e.valeur, 'pct', a.echelle)} />;
  }
  if (id === 'croissance') return <span className="discret">–</span>;
  const e = v1 - v0, s = unite === 'pct' ? nombre(e * 100, 1) + '\u00a0pt' : formater(e, unite, a.echelle);
  return <span title={t(`Écart entre ${n - 1} et ${n}`, `Change from ${n - 1} to ${n}`)}>{e > 0 && /[1-9]/.test(s) ? '+' : ''}{s}</span>;
}

/** Tableau d'indicateurs. « -capex » : poste soustrait dans un passage. « forts » : sous-totaux. */
export function Tableau({ ids, titre, groupes, forts = [], seul = false }: { ids?: string[]; titre: string; groupes?: { libelle: string; ids: string[] }[]; forts?: string[]; seul?: boolean }) {
  const { a, renvoi } = useFil();
  const blocs = groupes ?? [{ libelle: '', ids: ids! }], nu = (id: string) => id.replace(/^-/, '');
  const absents = blocs.flatMap(b => b.ids).filter(id => (seul ? [a.dernier] : a.exercices).every(ex => a.valeur(nu(id), ex).statut === 'indisponible'));
  // « seul » : données du dernier exercice uniquement, sans colonne d'évolution.
  const exercices = seul ? [a.dernier] : a.exercices, evolution = exercices.length > 1;
  const ligne = (id: string) => {
    const x = nu(id);
    return <tr key={id} className={forts.includes(x) ? 'fort' : ''}><th scope="row">{id !== x && <span className="signe">− </span>}{a.libelle(x)}<sup className="renvoi">[{renvoi(x)}]</sup></th>
      {exercices.map(ex => <td key={ex}><Chiffre refe={`${x}_${ex}`} /></td>)}
      {evolution && <td><Variation id={x} unite={a.valeur(x, a.dernier).unite} /></td>}</tr>;
  };
  const manque = absents.length > 0 && <p className="note">{t('Non disponible dans la source :', 'Not available in the source:')} {absents.map(id => a.libelle(nu(id))).join(', ')}.</p>;
  if (blocs.every(b => b.ids.every(id => absents.includes(id)))) return manque;
  return <>
    <div className="defile" tabIndex={0} role="region" aria-label={titre}><table className="montants">
      <caption className="cache">{titre}</caption>
      <thead><tr><th scope="col">{t('Montants en', 'Amounts in')} {symbole(a.echelle)}</th>{exercices.map(c => <th key={c} scope="col">{c}</th>)}{evolution && <th scope="col">{t('Variation', 'Change')}</th>}</tr></thead>
      {blocs.filter(b => b.ids.some(id => !absents.includes(id))).map(b => <tbody key={b.libelle}>{b.libelle && <tr className="groupe"><th scope="colgroup" colSpan={exercices.length + 2}>{b.libelle}</th></tr>}{b.ids.filter(id => !absents.includes(id)).map(ligne)}</tbody>)}
    </table></div>
    {manque}
  </>;
}

/** Faits relevés dans le document : chacun s'ouvre sur son extrait surligné. */
export function Constats({ themes, titre }: { themes: Constat['theme'][]; titre: string }) {
  const { a, ouvrir, actif } = useFil(), liste = (a.dossier.annexes?.constats ?? []).filter(c => themes.includes(c.theme));
  if (!liste.length) return null;
  const libelle = { '+': t('Point favorable', 'Positive'), '-': t('Point de vigilance', 'Watch point'), '=': t('Fait', 'Fact') };
  return <div className="constats"><h3>{titre} <span className="note">{t('relevé dans le document officiel', 'from the official document')}</span></h3>
    <ul>{liste.map(c => { const ref = `constat:${c.id}`; return <li key={c.id} className={c.sens === '+' ? 'plus' : c.sens === '-' ? 'moins' : 'fait'}>
      <Icone nom={c.sens === '+' ? 'plus' : c.sens === '-' ? 'moins' : 'fait'} /><span><span className="cache">{libelle[c.sens]}{t(' : ', ': ')}</span>{lire(c.texte)}{' '}
        <button type="button" className={`voir${actif === ref ? ' actif' : ''}`} data-ref={ref} onClick={(e: MouseEvent) => ouvrir(ref, e)}>{t("Voir l'extrait", 'View extract')}</button></span></li>; })}</ul></div>;
}
