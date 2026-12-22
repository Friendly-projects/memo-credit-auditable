/** Langue de lecture. Le français et l'anglais sont écrits côte à côte, à l'endroit où le texte sert. */
export type Langue = 'fr' | 'en';
/** Texte conservé dans les données : une chaîne (français seul, ou nom propre) ou les deux langues. */
export type Texte = string | { fr: string; en: string };

let courante: Langue = 'fr';
export const langue = () => courante;
export function fixerLangue(l: Langue) { courante = l; }

/** Typographie française : pas de retour à la ligne avant « : ; ? ! » ni à l'intérieur des guillemets. */
const typo = (s: string) => (/ [:;?!»]|« /.test(s) ? s.replace(/ (?=[:;?!»])/g, '\u00a0').replace(/« /g, '«\u00a0') : s);
export const t = (fr: string, en: string) => (courante === 'en' ? en : typo(fr));
export const lire = (x: Texte | null | undefined): string => (x == null ? '' : typeof x === 'string' ? x : t(x.fr, x.en));
/** Champ bilingue d'un fichier de configuration : « libelle » et « libelle_en ». */
export const champ = (x: object, nom: string): string => {
  const o = x as Record<string, string | undefined>;
  return t(o[nom] ?? '', o[`${nom}_en`] ?? o[nom] ?? '');
};
/** Erreur dont le message existe dans les deux langues : elle est relue au moment de l'affichage. */
export class Erreur extends Error { constructor(readonly texte: Texte) { super(typeof texte === 'string' ? texte : texte.fr); } }
