import type { Analyse } from './analyse';

export type Morceau = { t: 'texte'; s: string } | { t: 'ref'; ref: string };

export function decouper(paragraphe: string): Morceau[] {
  return paragraphe.split(/(\{\{[^}]*\}\})/).filter(Boolean).map(s => (s.startsWith('{{') ? { t: 'ref' as const, ref: s.slice(2, -2) } : { t: 'texte' as const, s }));
}

/** Seuls nombres admis hors référence : ils font partie d'un nom, pas d'une mesure. */
const NOMS = /IFRS \d+/g;

/** Vérifie qu'aucun nombre n'est écrit sans provenance et que chaque référence existe. Liste vide = texte valide. */
export function verifier(paragraphes: string[], a: Analyse): string[] {
  const erreurs: string[] = [];
  for (const p of paragraphes) for (const m of decouper(p)) {
    if (m.t === 'texte') {
      const nb = m.s.replace(NOMS, '').match(/\d[\d\s.,]*/);
      if (nb) erreurs.push(`Nombre sans provenance « ${nb[0].trim()} » dans : ${p.slice(0, 80)}…`);
      if (/\b(undefined|null|NaN)\b/.test(m.s)) erreurs.push(`Texte incomplet : ${p.slice(0, 80)}…`);
    } else if (!m.ref.startsWith('exercice_')) {
      const v = a.resoudre(m.ref);
      if (!v) erreurs.push(`Référence inconnue {{${m.ref}}}`);
      else if (v.valeur === null) erreurs.push(`Référence sans valeur {{${m.ref}}} (${v.raison})`);
    }
  }
  return erreurs;
}
