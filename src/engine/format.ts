import { langue, t } from './langue';
import type { Unite, Valeur } from './types';

const INSECABLE = '\u00a0';
export type Echelle = { diviseur: number; prefixe: 'k' | 'M'; decimales: number };

export function echellePour(ca: number | null): Echelle {
  return ca !== null && Math.abs(ca) < 50e6 ? { diviseur: 1e3, prefixe: 'k', decimales: 0 } : { diviseur: 1e6, prefixe: 'M', decimales: ca !== null && Math.abs(ca) >= 1e10 ? 0 : 1 };
}
/** « M€ » en français, « €m » en anglais. */
export const symbole = (e: Echelle) => t(`${e.prefixe}€`, `€${e.prefixe.toLowerCase()}`);

export function nombre(v: number, decimales: number): string {
  // Évite un « −0,0 » trompeur.
  const arrondi = Number(v.toFixed(decimales)) + 0;
  const [entier, dec] = Math.abs(arrondi).toFixed(decimales).split('.');
  const milliers = entier.replace(/\B(?=(\d{3})+$)/g, t(INSECABLE, ','));
  return (arrondi < 0 ? '−' : '') + milliers + (dec ? t(',', '.') + dec : '');
}

/** complet = true ajoute le symbole aux montants (dans le texte) ; dans un tableau, il est dans l'en-tête. */
export function formater(v: number, unite: Unite, e: Echelle, complet = false): string {
  switch (unite) {
    case 'montant': {
      const n = nombre(v / e.diviseur, e.decimales);
      if (!complet) return n;
      return langue() === 'en' ? n.replace(/^−?/, s => `${s}€`) + e.prefixe.toLowerCase() : n + INSECABLE + symbole(e);
    }
    case 'pct': return nombre(v * 100, 1) + t(INSECABLE + '%', '%');
    case 'fois': return nombre(v, 1) + 'x';
    case 'annees': return nombre(v, 1) + INSECABLE + t('ans', 'years');
    case 'jours': return nombre(v, 0) + INSECABLE + t('j', 'days');
    case 'pb': return nombre(v * 1e4, 0) + INSECABLE + t('pb', 'bps');
    case 'nombre': return nombre(v, Number.isInteger(v) ? 0 : 1);
  }
}

export const NON_SIGNIFICATIF = () => t('non significatif', 'not meaningful');
export const NON_DISPONIBLE = () => t('non disponible', 'not available');

export function afficher(v: Valeur, e: Echelle, complet = false): string {
  if (v.valeur !== null && (v.statut === 'ok' || v.statut === 'a_revoir')) {
    const texte = formater(v.valeur, v.unite, e, complet);
    // Une hypothèse ou une saisie est exacte : « 20 % », pas « 20,0 % ».
    return v.montant && ['hypothese', 'saisie'].includes(v.montant.source.type) ? texte.replace(/[.,]0(?!\d)/, '') : texte;
  }
  return v.statut === 'non_significatif' ? NON_SIGNIFICATIF() : NON_DISPONIBLE();
}

const MOIS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const dateLue = (iso: string) => { const [a, m, j] = iso.split('-'); return langue() === 'en' ? `${Number(j)} ${MOIS[Number(m) - 1]} ${a}` : `${j}/${m}/${a}`; };

/** Titre d'un document, tel qu'enregistré en français avec une date ISO, dans la langue de lecture. */
export const lisible = (titre: string) => {
  const s = titre.replace(/\d{4}-\d{2}-\d{2}/, dateLue);
  return langue() === 'en' ? s.replace("Document d'enregistrement universel", 'Universal registration document').replace('Ratios INPI-BCE', 'INPI-BCE ratios').replace('exercice clos le', 'year ended') : s;
};
