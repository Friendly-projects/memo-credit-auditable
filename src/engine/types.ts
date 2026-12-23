import type { Texte } from './langue';

export type Unite = 'montant' | 'pct' | 'fois' | 'annees' | 'jours' | 'nombre' | 'pb';
export type StatutMontant = 'ok' | 'a_revoir' | 'non_significatif' | 'indisponible';

export interface Ligne {
  concept: string; signe: 1 | -1; valeur: number; libelle: string | null; texte?: string;
  page?: string; rect?: [number, number, number, number]; balise?: string; echelle?: number;
}
export interface Montant {
  id: string; poste: string; exercice: number; cloture: string; valeur: number | null; unite: string; perimetre: string;
  statut: StatutMontant; raison?: Texte;
  /** ixbrl : balise des états financiers. annexe : passage relu dans le document. structure : données ouvertes. hypothese, saisie : voir la grille et l'analyste. */
  source: { type: 'ixbrl' | 'annexe' | 'structure' | 'hypothese' | 'saisie'; document: string; /** Calcul inverse d'un ratio de la source, quand elle ne donne pas le montant. */ reconstitue?: Texte; champ?: string; formule_liasse?: string; brut?: string };
  lignes: Ligne[];
  publie_avant?: { document: string; valeur: number };
}
export interface Extrait { page: string; rects: [number, number, number, number][]; texte: string }
export interface Constat { id: string; theme: 'performance' | 'dette' | 'liquidite' | 'risque' | 'evenement' | 'continuite'; sens: '+' | '-' | '='; texte: Texte; extraits: Extrait[] }
/** Ce que le document dit hors des états financiers balisés, relevé et relu par le pipeline. */
export interface Annexes {
  activite: Texte; echeancier?: Texte; continuite?: string; constats: Constat[];
  segments: { axe: Texte; mesure?: Texte; liste: { id: string; fr: string; en: string }[] };
}
/** Projet à financer, saisi par le chargé d'affaires. « type » est un dossier de `projets/`. Montants en euros, taux en fraction. */
export interface Projet { type: string; objet: string; valeurs: Record<string, number> }
export interface Page { id: string; rang: number | null; total: number | null; largeur: number; hauteur: number }
export interface Document { id: string; titre: string; cloture: string; fichier: string; url: string; empreinte?: string; pages: Page[] }
export interface Identite {
  siren: string; denomination: string; naf: string | null; categorie: string | null; creation: string | null; active: boolean;
  adresse: string | null; dirigeants: { nom: string; qualite: string | null }[];
  finances: Record<string, { ca?: number; resultat_net?: number }>; source: string;
}
export interface Procedure { id: string; date: string; nature: string; tribunal: string | null; url: string;
  /** true quand l'annonce vise une autre société et ne fait que citer celle-ci, par exemple comme créancière. */
  citee?: boolean;
}
export interface Dossier {
  version: number; slug: string;
  /** Dossier de `metiers/` qui donne la grille ; entreprise par défaut. */
  metier?: string;
  /** true quand l'analyste a remplacé la grille que le code NAF désignait. */
  metier_choisi?: boolean;
  nom: string; siren: string; lei?: string; referentiel: string; perimetre: string; collecte: string;
  clotures: string[]; note?: string | null; note_en?: string | null; identite: Identite; procedures: Procedure[]; documents: Document[]; montants: Montant[]; annexes?: Annexes;
  /** true quand le dossier vient de l'analyse en direct (données ouvertes, sans document). */
  direct?: boolean;
  /** true quand aucun compte public n'existe : la fiche attend les chiffres du chargé d'affaires. */
  vide?: boolean;
  /** true quand le BODACC n'a pas répondu : l'absence d'annonce ne prouve alors rien. */
  procedures_indisponibles?: boolean;
}

/** Une valeur affichable, quelle que soit son origine. Aucun chiffre n'est affiché sans l'un de ces objets. */
export interface Valeur {
  ref: string; id: string; exercice: number; libelle: string; unite: Unite;
  statut: 'ok' | 'a_revoir' | 'non_significatif' | 'indisponible';
  valeur: number | null; raison?: string; note?: string;
  montant?: Montant; formule?: string; composantes?: string[]; pose?: string;
  modifie: boolean; origine?: number | null;
}
