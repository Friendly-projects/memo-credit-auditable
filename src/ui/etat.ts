import { useSyncExternalStore } from 'react';
import type { JSONContent } from '@tiptap/core';
import { Analyse, type Corrections } from '../engine/analyse';
import { Erreur, fixerLangue, langue, type Langue, type Texte } from '../engine/langue';
import { memeSens, metier, METIERS, metierPourNaf } from '../engine/metiers';
import { EXEMPLES_PROJET } from '../engine/projets';
import { rediger, type Partie } from '../engine/redaction';
import type { Dossier, Projet } from '../engine/types';
import { verifier } from '../engine/verificateur';
import { analyserSiren } from '../live/direct';

interface Societe { ordre: number; metier: string; slug: string; siren: string; nom: string; secteur: { fr: string; en: string } }
/** Une société d'exemple est un dossier de `societes/`. */
export const EXEMPLE: Societe[] = Object.values(import.meta.glob<Societe>('../../societes/*/societe.json', { eager: true, import: 'default' })).sort((a, b) => a.ordre - b.ordre);
/** Clé d'une fiche : la société, suivie de « ~nom » pour un projet d'exemple, ou de « ~métier » pour un SIREN dont l'analyste a choisi la grille. Corrections, textes et projet sont rangés par clé. */
export const societeDe = (cle: string) => cle.split('~')[0];
/** Un SIREN a un dossier par grille : les montants repris de la source en dépendent. */
const direct = (cle: string) => /^\d{9}(~|$)/.test(cle);
export const dossierDe = (e: Etat, cle: string): Dossier | undefined => e.dossiers[direct(cle) ? cle : societeDe(cle)];
export const exempleProjet = (cle: string) => EXEMPLES_PROJET.find(x => x.cle === cle);

export interface LigneLot { siren: string; nom: string; slug: string; etape: number; statut: 'attente' | 'en_cours' | 'pret' | 'arret'; message?: Texte; duree?: number }
export interface Lot { debut: number; fin: number | null; lignes: LigneLot[] }
export type Memo = Record<string, JSONContent>;
interface Etat { lot: Lot | null; dossiers: Record<string, Dossier>; corrections: Record<string, Corrections>; memos: Record<string, Memo>; projets: Record<string, Projet>; avis: Record<string, string>; ajouts: Record<string, number>; /** Grille choisie par l'analyste, par SIREN. */ metiers: Record<string, string>; langue: Langue; stockage: boolean }

/** Texte d'une erreur, dans la langue de lecture au moment de l'affichage. */
export const messageDe = (e: unknown): Texte => (e instanceof Erreur ? e.texte : e instanceof Error ? e.message : String(e));

const PREFIXE = 'memo-credit:';
const lire = <T,>(cle: string, defaut: T): T => { try { return JSON.parse(localStorage.getItem(PREFIXE + cle) ?? '') as T; } catch { return defaut; } };
let etat: Etat = { lot: lire<Lot | null>('lot', null), dossiers: lire('directs', {}), corrections: lire('corrections', {}), memos: lire('memos', {}), projets: lire('projets', {}), avis: lire('avis', {}), ajouts: lire('ajouts', {}), metiers: lire('metiers', {}), langue: 'fr', stockage: true };

// Un lien peut imposer la langue (?lang=en) ; sinon, le dernier choix, sinon le français.
const demandee = /[?&]lang=(fr|en)\b/.exec(location.hash)?.[1] ?? lire<string>('langue', 'fr');
etat.langue = demandee === 'en' ? 'en' : 'fr'; fixerLangue(etat.langue); document.documentElement.lang = etat.langue;
// Les textes modifiés étaient rangés par numéro de partie. Ils le sont par nom : une partie ajoutée ne les déplace plus.
if (lire('version', 1) < 3) {
  const noms: string[] = ['synthese', 'contrepartie', 'ratios', 'rentabilite', 'structure', 'flux', 'liquidite', ...(lire('version', 1) < 2 ? [] : ['sensibilite']), 'risques', 'limites'];
  for (const [slug, m] of Object.entries(etat.memos)) etat.memos[slug] = Object.fromEntries(Object.entries(m).map(([n, x]) => [n.replace(/\d+$/, d => noms[Number(d) - 1] ?? d), x]));
  try { localStorage.setItem(PREFIXE + 'memos', JSON.stringify(etat.memos)); localStorage.setItem(PREFIXE + 'version', '3'); } catch { /* stockage refusé : signalé à la première écriture */ }
}
// L'ancienne « opération » laisse la place au projet, dont les champs diffèrent.
if (lire('version', 1) < 4) try { localStorage.removeItem(PREFIXE + 'operations'); localStorage.setItem(PREFIXE + 'version', '4'); } catch { /* stockage refusé */ }
// Les dossiers en direct d'une version précédente sont relancés à l'ouverture : ils ne disaient pas le métier.
etat.dossiers = Object.fromEntries(Object.entries(etat.dossiers).filter(([, d]) => d.version >= 3));
// Un lot interrompu par une fermeture de page ne reprend pas tout seul.
if (etat.lot && etat.lot.fin === null) etat.lot = null;

const abonnes = new Set<() => void>();
function changer(p: Partial<Etat>) { etat = { ...etat, ...p }; abonnes.forEach(f => f()); }
function ecrire(cle: string, valeur: unknown) {
  try { localStorage.setItem(PREFIXE + cle, JSON.stringify(valeur)); if (!etat.stockage) changer({ stockage: true }); } catch { changer({ stockage: false }); }
}
export const useEtat = () => useSyncExternalStore(f => { abonnes.add(f); return () => abonnes.delete(f); }, () => etat);

export async function charger(cle: string, etape: (i: number) => void = () => {}): Promise<Dossier> {
  const slug = societeDe(cle), suffixe = cle.slice(slug.length + 1);
  if (cle !== slug && !(direct(cle) ? METIERS.some(m => m.id === suffixe) : exempleProjet(cle))) throw new Erreur({ fr: "Cette fiche n'existe pas.", en: 'This memo does not exist.' });
  const connu = dossierDe(etat, cle);
  if (connu) return connu;
  let d: Dossier;
  if (EXEMPLE.some(e => e.slug === slug)) {
    etape(0);
    const r = await fetch(`${import.meta.env.BASE_URL}data/${slug}.json`);
    if (!r.ok) throw new Erreur({ fr: `Fiche introuvable (code ${r.status}).`, en: `Memo not found (code ${r.status}).` });
    etape(1);
    d = await r.json();
  } else if (direct(cle)) d = await analyserSiren(slug, etape, suffixe || undefined);
  else throw new Erreur({ fr: "Cette fiche n'existe pas.", en: 'This memo does not exist.' });
  changer({ dossiers: { ...etat.dossiers, [direct(cle) ? cle : slug]: d } });
  if (d.direct) ecrire('directs', Object.fromEntries(Object.entries(etat.dossiers).filter(([, x]) => x.direct)));
  return d;
}

/** Projet d'une fiche : celui que l'utilisateur a saisi, sinon celui de l'exemple. */
export const projetDe = (e: Etat, cle: string): Projet | null => e.projets[cle] ?? exempleProjet(cle)?.projet ?? null;
/** Analyse d'une fiche, avec ses corrections, son projet et les exercices ajoutés à la main. */
export function analyseDe(e: Etat, cle: string): Analyse | null {
  const d = dossierDe(e, cle);
  if (!d) return null;
  const plus = Array.from({ length: e.ajouts[cle] ?? 0 }, (_, i) => `${Number(d.clotures.at(-1)!.slice(0, 4)) + i + 1}${d.clotures.at(-1)!.slice(4)}`);
  return new Analyse(plus.length ? { ...d, clotures: [...d.clotures, ...plus].slice(-3) } : d, e.corrections[cle], projetDe(e, cle));
}

/** Contrôles, calculs et rédaction. Une fiche dont un chiffre n'a pas de provenance n'est jamais livrée. */
function valider(cle: string, etape: (i: number) => void) {
  const lue = langue();
  try {
    for (const l of ['fr', 'en'] as const) {
      fixerLangue(l);
      const a = analyseDe(etat, cle)!;
      etape(2); a.controles();
      etape(3); a.regles();
      etape(4);
      const erreurs = rediger(a).flatMap(s => verifier(s.paragraphes, a));
      if (erreurs.length) throw new Erreur({ fr: `Mémo bloqué, un chiffre n'a pas de source : ${erreurs[0]}`, en: `Memo blocked, a figure has no source: ${erreurs[0]}` });
    }
  } finally { fixerLangue(lue); }
}

export async function lancer(demandes: { siren: string; nom?: string }[], projet: Projet | null = null) {
  const debut = Date.now();
  const lignes: LigneLot[] = demandes.map(d => {
    const e = EXEMPLE.find(x => x.siren === d.siren);
    return { siren: d.siren, nom: e?.nom ?? d.nom ?? '', slug: e?.slug ?? (etat.metiers[d.siren] ? `${d.siren}~${etat.metiers[d.siren]}` : d.siren), etape: 0, statut: 'en_cours' };
  });
  const lot: Lot = { debut, fin: null, lignes };
  // Une analyse en direct est relancée à chaque demande : les sources ont pu changer.
  const sirens = lignes.map(l => l.siren), dossiers = Object.fromEntries(Object.entries(etat.dossiers).filter(([, d]) => !d.direct || !sirens.includes(d.siren)));
  changer({ lot, dossiers });
  if (projet && lignes.length === 1) saisirProjet(lignes[0].slug, projet);
  const maj = (slug: string, p: Partial<LigneLot>) => { if (etat.lot?.debut === debut) changer({ lot: { ...etat.lot, lignes: etat.lot.lignes.map(l => (l.slug === slug ? { ...l, ...p } : l)) } }); };
  await Promise.all(lignes.map(async l => {
    const etape = (i: number) => maj(l.slug, { etape: i });
    try {
      const d = await charger(l.slug, etape);
      maj(l.slug, { nom: d.nom });
      valider(l.slug, etape);
      maj(l.slug, { statut: 'pret', etape: 5, duree: Date.now() - debut });
    } catch (e) {
      const identite = (e as { identite?: { denomination: string } }).identite;
      maj(l.slug, { statut: 'arret', nom: identite?.denomination ?? l.nom, duree: Date.now() - debut, message: messageDe(e) });
    }
  }));
  if (etat.lot?.debut === debut) { changer({ lot: { ...etat.lot, fin: Date.now() } }); ecrire('lot', etat.lot); }
  // Une seule société : la fiche s'ouvre dès qu'elle est prête.
  if (etat.lot?.debut === debut && lignes.length === 1 && etat.lot.lignes[0].statut === 'pret' && location.hash.startsWith('#/suivi')) location.replace(`#/fiche/${lignes[0].slug}`);
}

/**
 * Change la grille d'un SIREN et rend la clé de sa nouvelle fiche. Le projet, l'avis et les montants qui gardent leur sens suivent.
 * Les textes modifiés restent avec l'ancienne grille : ils citent ses ratios. Si la source ne répond pas, rien ne change.
 */
export async function changerMetier(cle: string, id: string): Promise<string> {
  const d = dossierDe(etat, cle)!, naf = metierPourNaf(d.identite.naf).id, vers = id === naf ? d.siren : `${d.siren}~${id}`;
  if (vers === cle) return cle;
  await charger(vers);
  valider(vers, () => {});
  const commun = (ref: string) => memeSens(metier(d.metier), metier(id), ref.replace(/_\d{4}$/, ''));
  const garder = (c: Corrections | undefined, f: (ref: string) => boolean) => Object.fromEntries(Object.entries(c ?? {}).filter(([ref]) => f(ref)));
  const porter = <T,>(r: Record<string, T>): Record<string, T> => { const o = { ...r }; if (cle in o) o[vers] = o[cle]; else delete o[vers]; return o; };
  const metiers = { ...etat.metiers }; if (id === naf) delete metiers[d.siren]; else metiers[d.siren] = id;
  changer({
    corrections: { ...etat.corrections, [vers]: { ...garder(etat.corrections[vers], x => !commun(x)), ...garder(etat.corrections[cle], commun) } },
    projets: porter(etat.projets), avis: porter(etat.avis), ajouts: porter(etat.ajouts), metiers,
    lot: etat.lot && { ...etat.lot, lignes: etat.lot.lignes.map(l => (l.slug === cle ? { ...l, slug: vers } : l)) },
  });
  for (const k of ['corrections', 'projets', 'avis', 'ajouts', 'metiers', 'lot'] as const) ecrire(k, etat[k]);
  return vers;
}

export function corriger(slug: string, valeurs: Record<string, number | null>) {
  const c = { ...etat.corrections[slug] };
  for (const [ref, v] of Object.entries(valeurs)) if (v === null) delete c[ref]; else c[ref] = v;
  changer({ corrections: { ...etat.corrections, [slug]: c } }); ecrire('corrections', etat.corrections);
}

export function enregistrerMemo(slug: string, section: string, contenu: JSONContent | null) {
  const m = { ...etat.memos[slug] };
  if (contenu === null) delete m[section]; else m[section] = contenu;
  changer({ memos: { ...etat.memos, [slug]: m } }); ecrire('memos', etat.memos);
}

export function choisirLangue(l: Langue) {
  fixerLangue(l); document.documentElement.lang = l;
  changer({ langue: l }); ecrire('langue', l);
}

export function saisirProjet(cle: string, p: Projet | null) {
  const o = { ...etat.projets };
  if (p) o[cle] = p; else delete o[cle];
  changer({ projets: o }); ecrire('projets', o);
}
export function saisirAvis(cle: string, texte: string) {
  const o = { ...etat.avis };
  if (texte.trim()) o[cle] = texte; else delete o[cle];
  changer({ avis: o }); ecrire('avis', o);
}
/** Ouvre à la saisie l'exercice qui suit le dernier exercice public. */
export function ajouterExercice(cle: string, n: number) {
  const o = { ...etat.ajouts, [cle]: n };
  if (!n) delete o[cle];
  changer({ ajouts: o }); ecrire('ajouts', o);
}
/** Chaque langue a son texte : « flux » en français, « en:flux » en anglais. */
export const cleMemo = (section: Partie, l: Langue = langue()) => (l === 'en' ? `en:${section}` : section);
