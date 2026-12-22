import type { Unite, Valeur } from './types';

const INSECABLE = '\u00a0';
export type Echelle = { diviseur: number; symbole: string; decimales: number };

export function echellePour(ca: number | null): Echelle {
  return ca !== null && Math.abs(ca) < 50e6 ? { diviseur: 1e3, symbole: 'k€', decimales: 0 } : { diviseur: 1e6, symbole: 'M€', decimales: 1 };
}

export function nombre(v: number, decimales: number): string {
  // Évite un « −0,0 » trompeur.
  const arrondi = Number(v.toFixed(decimales)) + 0;
  const [entier, dec] = Math.abs(arrondi).toFixed(decimales).split('.');
  const milliers = entier.replace(/\B(?=(\d{3})+$)/g, INSECABLE);
  return (arrondi < 0 ? '−' : '') + milliers + (dec ? ',' + dec : '');
}

/** complet = true ajoute le symbole aux montants (dans le texte) ; dans un tableau, il est dans l'en-tête. */
export function formater(v: number, unite: Unite, e: Echelle, complet = false): string {
  switch (unite) {
    case 'montant': return nombre(v / e.diviseur, e.decimales) + (complet ? INSECABLE + e.symbole : '');
    case 'pct': return nombre(v * 100, 1) + INSECABLE + '%';
    case 'fois': return nombre(v, 1) + 'x';
    case 'annees': return nombre(v, 1) + INSECABLE + 'ans';
    case 'jours': return nombre(v, 0) + INSECABLE + 'j';
  }
}

export function afficher(v: Valeur, e: Echelle, complet = false): string {
  if (v.valeur !== null && (v.statut === 'ok' || v.statut === 'a_revoir')) return formater(v.valeur, v.unite, e, complet);
  return v.statut === 'non_significatif' ? 'non significatif' : 'non disponible';
}

export const dateFr = (iso: string) => iso.split('-').reverse().join('/');
