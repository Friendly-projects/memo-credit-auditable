import { createContext, useContext, type ReactNode } from 'react';
import naf from '../../config/naf.json';
import { AVIS_LIBELLE, LIBELLE_NIVEAU, type Analyse, type Avis, type Niveau } from '../engine/analyse';
import { afficher, formater, nombre } from '../engine/format';
import type { Unite, Valeur } from '../engine/types';

export interface Fil { a: Analyse; ouvrir: (ref: string) => void; actif: string | null; renvoi: (id: string) => number }
export const FilContexte = createContext<Fil>(null!);
export const useFil = () => useContext(FilContexte);

export const secteur = (code: string | null) => (code ? (naf as Record<string, string>)[code.slice(0, 2)] ?? '' : '');

const TRACES: Record<string, string> = {
  favorable: 'M4 10.5l4 4 8-9', reserve: 'M10 5v6M10 14.5v.5', defavorable: 'M5.5 5.5l9 9M14.5 5.5l-9 9', non_propose: 'M5 10h10',
};
export function Icone({ nom }: { nom: keyof typeof TRACES }) {
  return <svg className="icone" viewBox="0 0 20 20" aria-hidden="true"><path d={TRACES[nom]} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
export const BadgeAvis = ({ avis }: { avis: Avis }) => <span className={`badge ${avis}`}><Icone nom={avis} />{AVIS_LIBELLE[avis]}</span>;
export const BadgeNiveau = ({ niveau }: { niveau: Niveau }) => <span className={`badge ${niveau === 'vigilance' ? 'reserve' : 'defavorable'}`}><Icone nom={niveau === 'vigilance' ? 'reserve' : 'defavorable'} />{LIBELLE_NIVEAU[niveau]}</span>;

/** « modifié » : corrigé à la main. « recalculé » : dépend d'une valeur corrigée. */
export const marque = (v: Valeur) => (!v.modifie ? null : v.montant ? 'modifié' : 'recalculé');

/** Un chiffre du mémo : toujours un bouton qui ouvre sa provenance. Aucun autre composant n'affiche de valeur. */
export function Chiffre({ refe, complet = false, renvoi = false, enfants }: { refe: string; complet?: boolean; renvoi?: boolean; enfants?: ReactNode }) {
  const { a, ouvrir, actif, renvoi: numero } = useFil();
  if (refe.startsWith('exercice_')) return <>{refe.slice(9)}</>;
  const v = a.resoudre(refe);
  if (!v) return <span className="erreur">référence inconnue</span>;
  const m = marque(v);
  const aide = v.montant ? 'Voir la source' : 'Voir le calcul';
  return <>
    <button type="button" className={`chiffre ${v.statut}${actif === refe ? ' actif' : ''}`} data-ref={refe} onClick={() => ouvrir(refe)} title={`${aide} : ${v.libelle}, ${v.exercice}${v.raison ? `. ${v.raison}` : ''}`}>{enfants ?? afficher(v, a.echelle, complet)}</button>
    {m && <span className="marque">{m}</span>}
    {renvoi && <sup className="renvoi">[{numero(v.id.replace(/^evol_/, ''))}]</sup>}
  </>;
}

/** Dernière colonne des tableaux : évolution en % pour un montant, écart pour un ratio. */
export function Variation({ id, unite }: { id: string; unite: Unite }) {
  const { a } = useFil(), n = a.dernier;
  const v1 = a.valeur(id, n).valeur, v0 = a.valeur(id, n - 1).valeur;
  if (v1 === null || v0 === null) return <span className="discret">–</span>;
  if (unite === 'montant') {
    const e = a.variation(id, n);
    if (e.valeur === null) return <abbr title={e.raison}>n. s.</abbr>;
    return <Chiffre refe={e.ref} enfants={(e.valeur > 0 ? '+' : '') + formater(e.valeur, 'pct', a.echelle)} />;
  }
  if (id === 'croissance') return <span className="discret">–</span>;
  const e = v1 - v0, s = unite === 'pct' ? nombre(e * 100, 1) + '\u00a0pt' : formater(e, unite, a.echelle);
  return <span title={`Écart entre ${n - 1} et ${n}`}>{e > 0 && /[1-9]/.test(s) ? '+' : ''}{s}</span>;
}

export function Tableau({ ids, titre, groupes }: { ids?: string[]; titre: string; groupes?: { libelle: string; ids: string[] }[] }) {
  const { a, renvoi } = useFil();
  const blocs = groupes ?? [{ libelle: '', ids: ids! }];
  const vide = (id: string) => a.exercices.every(ex => a.valeur(id, ex).statut === 'indisponible');
  const absents = groupes && !a.dossier.direct ? [] : blocs.flatMap(b => b.ids).filter(vide);
  const ligne = (id: string) => {
    const u = a.valeur(id, a.dernier).unite;
    return <tr key={id}><th scope="row">{a.libelle(id)}<sup className="renvoi">[{renvoi(id)}]</sup></th>
      {a.exercices.map(ex => <td key={ex}><Chiffre refe={`${id}_${ex}`} /></td>)}
      {a.exercices.length > 1 && <td><Variation id={id} unite={u} /></td>}</tr>;
  };
  return <>
    <div className="defile" tabIndex={0} role="region" aria-label={titre}><table className="montants">
      <caption className="cache">{titre}</caption>
      <thead><tr><th scope="col">Montants en {a.echelle.symbole}</th>{a.dossier.clotures.map(c => <th key={c} scope="col">{c.slice(0, 4)}</th>)}{a.exercices.length > 1 && <th scope="col">Variation</th>}</tr></thead>
      {blocs.filter(b => b.ids.some(id => !absents.includes(id))).map(b => <tbody key={b.libelle}>{b.libelle && <tr className="groupe"><th scope="colgroup" colSpan={a.exercices.length + 2}>{b.libelle}</th></tr>}{b.ids.filter(id => !absents.includes(id)).map(ligne)}</tbody>)}
    </table></div>
    {absents.length > 0 && <p className="note">Non disponible dans la source : {absents.map(id => a.libelle(id)).join(', ')}.</p>}
  </>;
}
