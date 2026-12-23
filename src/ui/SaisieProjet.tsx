import type { Echelle } from '../engine/format';
import { champ, lire, t, type Texte } from '../engine/langue';
import { METIERS } from '../engine/metiers';
import { PROJETS, typeProjet, typesPour } from '../engine/projets';
import type { Projet } from '../engine/types';
import { lireSaisi, uniteSaisie } from './Panneau';

export const ECHELLES: Record<'k' | 'M', Echelle> = { k: { diviseur: 1e3, prefixe: 'k', decimales: 0 }, M: { diviseur: 1e6, prefixe: 'M', decimales: 1 } };
/** Projet en cours de saisie : des textes, tant que rien n'est validé. */
export interface Brouillon { type: string; objet: string; textes: Record<string, string>; unite: 'k' | 'M' }

export const brouillonDe = (p: Projet | null, unite: 'k' | 'M' = 'k'): Brouillon => ({
  type: p?.type ?? '', objet: p?.objet ?? '', unite,
  textes: Object.fromEntries((typeProjet(p?.type ?? '')?.champs ?? []).filter(c => p!.valeurs[c.id] !== undefined).map(c => [c.id, String(+(p!.valeurs[c.id] / uniteSaisie(c.unite, ECHELLES[unite]).facteur).toFixed(6)).replace('.', t(',', '.'))])),
});

/** Lit la saisie. Un champ vide et facultatif reste absent ; un champ requis ou illisible est nommé. */
export function lireProjet(b: Brouillon): { projet: Projet | null; erreur?: Texte; champs?: string[] } {
  const type = typeProjet(b.type);
  if (!type) return { projet: null };
  const valeurs: Record<string, number> = {}, fautifs: typeof type.champs = [];
  for (const c of type.champs) {
    const s = (b.textes[c.id] ?? '').trim(), n = s ? lireSaisi(s) : null;
    if (n !== null && n >= 0 && !(n === 0 && c.requis && c.unite !== 'pct')) valeurs[c.id] = n * uniteSaisie(c.unite, ECHELLES[b.unite]).facteur;
    else if (s || c.requis) fautifs.push(c);
  }
  if (fautifs.length) return { projet: null, champs: fautifs.map(c => c.id), erreur: { fr: `Projet incomplet. À remplir avec un nombre positif : ${fautifs.map(c => c.libelle.toLowerCase()).join(', ')}.`, en: `Incomplete project. Enter a positive number for: ${fautifs.map(c => (c.libelle_en ?? c.libelle).toLowerCase()).join(', ')}.` } };
  return { projet: { type: b.type, objet: b.objet.trim(), valeurs } };
}

/** Champs d'un projet. Le type choisi décide des questions posées ; le métier, s'il est connu, des types proposés. */
export function SaisieProjet({ b, changer, metier, fautifs = [], prefixe = 'projet' }: { b: Brouillon; changer: (b: Brouillon) => void; metier?: string; fautifs?: string[]; prefixe?: string }) {
  const type = typeProjet(b.type), types = metier ? typesPour(metier) : PROJETS, e = ECHELLES[b.unite];
  return <div className="saisie-projet">
    <label>{t('Type de projet', 'Type of project')}<select value={b.type} onChange={x => changer({ ...b, type: x.target.value })}>
      <option value="">{t('Choisir…', 'Choose…')}</option>{types.map(p => <option key={p.id} value={p.id}>{champ(p, 'libelle')}</option>)}</select></label>
    {type && <>
      <p className="note">{champ(type, 'resume')}{!metier && type.metiers.length < 3 && ` ${t('Réservé aux', 'Only for')} ${METIERS.filter(m => type.metiers.includes(m.id)).map(m => champ(m, 'libelle').toLowerCase()).join(', ')}.`}</p>
      <div className="rang unite-projet"><label className="objet">{t('Objet (facultatif)', 'Purpose (optional)')}<input value={b.objet} maxLength={80} onChange={x => changer({ ...b, objet: x.target.value })} /></label>
        <fieldset className="bascule"><legend>{t('Montants en', 'Amounts in')}</legend>{(['k', 'M'] as const).map(u => <label key={u}><input type="radio" name={`${prefixe}-unite`} checked={b.unite === u} onChange={() => changer({ ...b, unite: u })} /><span>{u === 'k' ? t('k€', '€k') : t('M€', '€m')}</span></label>)}</fieldset></div>
      <div className="champs">{type.champs.map(c => { const id = `${prefixe}-${c.id}`, u = uniteSaisie(c.unite, e).suffixe, aide = champ(c, 'aide'); return <div key={c.id}>
        <label htmlFor={id}>{champ(c, 'libelle')}{u && <span className="note">, {u}</span>}{!c.requis && <span className="note"> {t('(facultatif)', '(optional)')}</span>}</label>
        <input id={id} inputMode="decimal" autoComplete="off" value={b.textes[c.id] ?? ''} aria-required={c.requis} aria-invalid={fautifs.includes(c.id)} aria-describedby={aide ? `${id}-aide` : undefined} onChange={x => changer({ ...b, textes: { ...b.textes, [c.id]: x.target.value } })} />
        {aide && <small id={`${id}-aide`} className="note">{aide}</small>}</div>; })}</div>
    </>}
  </div>;
}
export const ErreurSaisie = ({ texte }: { texte?: Texte }) => (texte ? <p className="erreur" role="alert">{lire(texte)}</p> : null);
