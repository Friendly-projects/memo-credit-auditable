import { t } from './langue';
import { metier } from './metiers';
import type { Dossier } from './types';

/**
 * Analyse sectorielle : des points courts, écrits à partir d'études publiques. Chaque nombre d'un point figure dans le
 * fragment cité en preuve, relu dans l'étude par `pipeline/secteurs.py`. Aucun de ces nombres n'entre dans un ratio.
 */
export type ThemeSecteur = 'marche' | 'concurrence' | 'couts' | 'risque' | 'perspectives';
export interface Etude { id: string; editeur: string; titre: string; date: string; langue: string; url: string }
export interface Preuve { etude: string; page: number | null; extrait: string }
export interface PointSecteur { theme: ThemeSecteur; fr: string; en: string; preuves: Preuve[] }
export interface CroissanceMarche extends Preuve { annee: number; valeur: number; perimetre: { fr: string; en: string } }
export interface Secteur {
  id: string; nom: { fr: string; en: string }; societes: string[]; naf: string[]; etudes: Etude[]; points: PointSecteur[];
  credit: { fr: string; en: string }; croissance?: CroissanceMarche;
}

export const SECTEURS: Secteur[] = Object.values(import.meta.glob<Secteur>('../../secteurs/*.json', { eager: true, import: 'default' }));
/**
 * Société d'exemple : secteur choisi en configuration. Autre SIREN : d'après son code NAF, s'il en existe un.
 * Quand l'analyste a changé la grille, le code NAF est réputé trompeur : l'étude suit le métier choisi.
 */
export const secteurDe = (d: Dossier): Secteur | null => SECTEURS.find(s => s.societes.includes(d.slug) || (d.direct && s.naf.some(n => (d.metier_choisi ? metier(d.metier).naf.some(m => n.startsWith(m)) : d.identite.naf?.startsWith(n))))) ?? null;
export const themeLibelle = (x: ThemeSecteur) => ({
  marche: t('Marché', 'Market'), concurrence: t('Concurrence', 'Competition'), couts: t('Coûts et réglementation', 'Costs and regulation'),
  risque: t('Risques', 'Risks'), perspectives: t('Perspectives', 'Outlook'),
})[x];
