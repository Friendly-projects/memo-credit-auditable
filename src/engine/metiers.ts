import type { Unite } from './types';

/**
 * Un métier est un dossier de `metiers/` : ses postes, sa grille, ses signaux, le plan de son mémo. Le code lit les
 * dossiers présents. Ajouter un métier ne demande donc aucune modification ici (voir `metiers/LISEZMOI.md`).
 */
export type Niveau = 'redhibitoire' | 'majeur' | 'vigilance';
export type Seuil = [string, number];
export interface Nomme { libelle: string; libelle_en?: string }
export interface Indicateur extends Nomme { id: string; theme: string; unite: Unite; formule?: string; note?: string; note_en?: string }
export interface Attenuant { mesure: string; seuil: Seuil; fr: string; en: string }
export interface Regle extends Nomme { id: string; mesure: string; ref?: string; unite: Unite; niveaux: Partial<Record<Niveau, Seuil>>; force?: Seuil; alerte: string; atout?: string; question: string; attenuants?: Attenuant[] }
export interface AxeGrille extends Nomme { id: string; cle: string; force: string; regles: string[] }
export interface Groupe extends Nomme { ids: string[]; forts?: string[]; detail?: boolean }
type ThemeConstat = import('./types').Constat['theme'];
export interface PartieMetier extends Nomme {
  id: string; traces?: string[]; cascade?: string[]; tableaux: Partial<Groupe>[]; echeancier?: boolean;
  faits?: Groupe; constats?: Nomme & { themes: ThemeConstat[] };
}
export interface SensibiliteMetier extends Nomme { choc: string; choc_en: string; signe: string; points?: boolean; lignes: [string, string][]; seuil?: [string, string]; faits: Groupe }
export interface Poste extends Nomme { id: string; etat: string }
export interface Metier extends Nomme {
  id: string; ordre: number; resume: string; resume_en: string; revenu: { fr: string; en: string }; du_revenu: { fr: string; en: string }; naf: string[]; bareme?: boolean; saisie: string[]; portefeuille: string[];
  parties: PartieMetier[]; sensibilite: SensibiliteMetier;
  postes: Map<string, Poste>; indicateurs: Map<string, Indicateur>;
  grille: { themes: (Nomme & { id: string })[]; indicateurs: Indicateur[]; releves: Indicateur[]; hypotheses: Record<string, number>; seuils?: Record<string, string>; trajectoire: string[]; ratios: string[]; themes_releves?: Record<string, string> };
  signaux: { axes: AxeGrille[]; regles: Regle[]; suivi: string[]; indispensables: string[]; contenu_dans?: Record<string, string> };
}

const fichiers = import.meta.glob<any>('../../metiers/*/*.json', { eager: true, import: 'default' });
export const METIERS: Metier[] = Object.keys(fichiers).filter(f => f.endsWith('/metier.json')).map(f => {
  const lu = (nom: string) => fichiers[f.replace('metier.json', nom)], grille = lu('grille.json') as Metier['grille'];
  return { ...fichiers[f], grille, signaux: lu('signaux.json'), postes: new Map(lu('postes.json').postes.map((p: Poste) => [p.id, p])), indicateurs: new Map([...grille.indicateurs, ...grille.releves].map(i => [i.id, i])) } as Metier;
}).sort((a, b) => a.ordre - b.ordre);

export const metier = (id = 'entreprise'): Metier => { const m = METIERS.find(x => x.id === id); if (!m) throw new Error(`Métier inconnu : ${id}`); return m; };
/** Le code NAF choisit la grille. Une société de tête (64.20Z, 70.10Z) garde la grille entreprise. */
export const metierPourNaf = (naf: string | null): Metier => METIERS.find(m => m.naf.some(n => naf?.startsWith(n))) ?? metier();
/** Société de tête : son code NAF dit qu'elle détient des titres, pas ce que fait le groupe. */
export const societeDeTete = (naf: string | null) => /^(64\.2|70\.10)/.test(naf ?? '');
/** Un même poste peut changer de sens d'un métier à l'autre : « ca » est un chiffre d'affaires, un produit net bancaire ou des loyers. */
export const memeSens = (x: Metier, y: Metier, id: string) => { const nom = (m: Metier) => (m.indicateurs.get(id) ?? m.postes.get(id))?.libelle; return nom(x) !== undefined && nom(x) === nom(y); };
/** Thème d'un ratio affiché : celui de l'indicateur, ou celui donné par la grille à un ratio relevé dans le document. */
export const ratiosDuTheme = (m: Metier, theme: string) => m.grille.ratios.filter(id => (m.grille.themes_releves?.[id] ?? m.indicateurs.get(id)?.theme) === theme);
