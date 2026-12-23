import reperes from '../../commun/reperes.json';

/** Repères publics : classes de S&P, seuils de la BCE. Ils situent un ratio, sans produire de note. */
export const REPERES = reperes as unknown as {
  sp: { source: string; url: string; classes: { fr: string; en: string }[]; mesures: { id: string; sens: 'bas' | 'haut'; bornes: number[] }[] };
  bce: { source: string; url: string; mesure: string; levier: number; exceptionnel: number };
};
