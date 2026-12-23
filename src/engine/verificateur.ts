import type { Analyse } from './analyse';
import { t as deux } from './langue';

export type Morceau = { t: 'texte'; s: string } | { t: 'ref'; ref: string };

export function decouper(paragraphe: string): Morceau[] {
  return paragraphe.split(/(\{\{[^}]*\}\})/).filter(Boolean).map(s => (s.startsWith('{{') ? { t: 'ref' as const, ref: s.slice(2, -2) } : { t: 'texte' as const, s }));
}

/** Seuls nombres admis hors référence : ils font partie d'un nom, pas d'une mesure. */
const NOMS = /IFRS \d+|CET1/g;

/** Vérifie qu'aucun nombre n'est écrit sans provenance et que chaque référence existe. Liste vide = texte valide. */
export function verifier(paragraphes: string[], a: Analyse): string[] {
  const erreurs: string[] = [];
  for (const p of paragraphes) for (const m of decouper(p)) {
    if (m.t === 'texte') {
      const nb = m.s.replace(NOMS, '').match(/\d[\d\s.,]*/);
      if (nb) erreurs.push(`${deux('Nombre sans provenance', 'Number without a source')} « ${nb[0].trim()} » : ${p.slice(0, 80)}…`);
      if (/\b(undefined|null|NaN)\b/.test(m.s)) erreurs.push(`${deux('Texte incomplet', 'Incomplete text')} : ${p.slice(0, 80)}…`);
    } else if (!m.ref.startsWith('exercice_')) {
      const v = a.resoudre(m.ref);
      if (!v) erreurs.push(`${deux('Référence inconnue', 'Unknown reference')} {{${m.ref}}}`);
      else if (v.valeur === null) erreurs.push(`${deux('Référence sans valeur', 'Reference without a value')} {{${m.ref}}} (${v.raison})`);
    }
  }
  return erreurs;
}
