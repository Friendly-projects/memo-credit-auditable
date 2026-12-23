import type { Texte } from './langue';
import type { Indicateur, Nomme, Regle } from './metiers';
import type { Projet, Unite } from './types';

/**
 * Un type de projet est un dossier de `projets/` : ce qu'on demande au chargé d'affaires, les calculs, les questions du
 * comité, les pièces, les garanties et les covenants usuels. Les identifiants commencent par `op_`.
 */
export interface ChampProjet extends Nomme { id: string; unite: Unite; requis?: boolean; aide?: string; aide_en?: string }
/** Règle de projet : une question que pose un comité, la phrase chiffrée qui y répond, et ce qu'il reste à demander. */
export interface RegleProjet extends Regle { sujet: string; sujet_en: string; preuve: { fr: string; en: string } }
export interface TypeProjet extends Nomme {
  id: string; ordre: number; resume: string; resume_en: string; metiers: string[]; champs: ChampProjet[]; indicateurs: Indicateur[];
  tableaux: (Nomme & { ids: string[]; forts?: string[] })[]; avant_apres: [string, string, string, string][]; regles: RegleProjet[];
  /** Équilibre des emplois et des ressources : un écart est signalé avant toute lecture. */
  equilibre?: string;
  documenter: { fr: string; en: string; demander: { fr: string; en: string } }[]; pieces: { fr: string; en: string }[]; garanties: { fr: string; en: string }[];
  covenants: { fr: string; en: string; ref?: string }[];
}
export interface ExempleProjet { cle: string; societe: string; titre: Texte; resume: Texte; avertissement: Texte; projet: Projet }

const fichiers = import.meta.glob<any>('../../projets/*/*.json', { eager: true, import: 'default' });
const commun = Object.entries(import.meta.glob<any>('../../projets/commun.json', { eager: true, import: 'default' }))[0][1] as { indicateurs: Indicateur[]; pieces: { fr: string; en: string }[] };
export const PROJETS: TypeProjet[] = Object.entries(fichiers).filter(([f]) => f.endsWith('/projet.json')).map(([, p]) => ({
  // Un calcul du dossier remplace le calcul commun de même identifiant.
  ...p, indicateurs: [...commun.indicateurs.filter(i => !p.indicateurs.some((x: Indicateur) => x.id === i.id)), ...p.indicateurs], pieces: p.pieces_communes === false ? p.pieces : [...p.pieces, ...commun.pieces],
})).sort((a, b) => a.ordre - b.ordre);
export const EXEMPLES_PROJET: ExempleProjet[] = Object.entries(fichiers).filter(([f]) => f.endsWith('/exemple.json')).map(([, x]) => x);
export const typeProjet = (id: string): TypeProjet | undefined => PROJETS.find(p => p.id === id);
export const typesPour = (metier: string) => PROJETS.filter(p => p.metiers.includes(metier));
