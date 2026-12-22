import { useSyncExternalStore } from 'react';
import type { JSONContent } from '@tiptap/core';
import societes from '../../config/societes.json';
import { Analyse, type Corrections } from '../engine/analyse';
import { Erreur, fixerLangue, langue, type Langue, type Texte } from '../engine/langue';
import { rediger, type Partie } from '../engine/redaction';
import type { Dossier, Operation } from '../engine/types';
import { verifier } from '../engine/verificateur';
import { analyserSiren } from '../live/direct';

export const EXEMPLE = societes.societes.map(s => ({ slug: s.slug, siren: s.siren, nom: s.nom, secteur: s.secteur }));

export interface LigneLot { siren: string; nom: string; slug: string; etape: number; statut: 'attente' | 'en_cours' | 'pret' | 'arret'; message?: Texte; duree?: number }
export interface Lot { debut: number; fin: number | null; lignes: LigneLot[] }
export type Memo = Record<string, JSONContent>;
interface Etat { lot: Lot | null; dossiers: Record<string, Dossier>; corrections: Record<string, Corrections>; memos: Record<string, Memo>; operations: Record<string, Operation>; langue: Langue; stockage: boolean }

/** Texte d'une erreur, dans la langue de lecture au moment de l'affichage. */
export const messageDe = (e: unknown): Texte => (e instanceof Erreur ? e.texte : e instanceof Error ? e.message : String(e));

const PREFIXE = 'memo-credit:';
const lire = <T,>(cle: string, defaut: T): T => { try { return JSON.parse(localStorage.getItem(PREFIXE + cle) ?? '') as T; } catch { return defaut; } };
let etat: Etat = { lot: lire<Lot | null>('lot', null), dossiers: lire('directs', {}), corrections: lire('corrections', {}), memos: lire('memos', {}), operations: lire('operations', {}), langue: 'fr', stockage: true };

// Un lien peut imposer la langue (?lang=en) ; sinon, le dernier choix, sinon le français.
const demandee = /[?&]lang=(fr|en)\b/.exec(location.hash)?.[1] ?? lire<string>('langue', 'fr');
etat.langue = demandee === 'en' ? 'en' : 'fr'; fixerLangue(etat.langue); document.documentElement.lang = etat.langue;
// Les textes modifiés étaient rangés par numéro de partie. Ils le sont par nom : une partie ajoutée ne les déplace plus.
if (lire('version', 1) < 3) {
  const noms: Partie[] = ['synthese', 'contrepartie', 'ratios', 'rentabilite', 'structure', 'flux', 'liquidite', ...(lire('version', 1) < 2 ? [] : ['sensibilite' as const]), 'risques', 'limites'];
  for (const [slug, m] of Object.entries(etat.memos)) etat.memos[slug] = Object.fromEntries(Object.entries(m).map(([n, x]) => [n.replace(/\d+$/, d => noms[Number(d) - 1] ?? d), x]));
  try { localStorage.setItem(PREFIXE + 'memos', JSON.stringify(etat.memos)); localStorage.setItem(PREFIXE + 'version', '3'); } catch { /* stockage refusé : signalé à la première écriture */ }
}
// Les dossiers en direct d'une version précédente sont relancés à l'ouverture : leurs textes n'existaient qu'en français.
etat.dossiers = Object.fromEntries(Object.entries(etat.dossiers).filter(([, d]) => d.version >= 2));
// Un lot interrompu par une fermeture de page ne reprend pas tout seul.
if (etat.lot && etat.lot.fin === null) etat.lot = null;

const abonnes = new Set<() => void>();
function changer(p: Partial<Etat>) { etat = { ...etat, ...p }; abonnes.forEach(f => f()); }
function ecrire(cle: string, valeur: unknown) {
  try { localStorage.setItem(PREFIXE + cle, JSON.stringify(valeur)); if (!etat.stockage) changer({ stockage: true }); } catch { changer({ stockage: false }); }
}
export const useEtat = () => useSyncExternalStore(f => { abonnes.add(f); return () => abonnes.delete(f); }, () => etat);

export async function charger(slug: string, etape: (i: number) => void = () => {}): Promise<Dossier> {
  const connu = etat.dossiers[slug];
  if (connu) return connu;
  let d: Dossier;
  if (EXEMPLE.some(e => e.slug === slug)) {
    etape(0);
    const r = await fetch(`${import.meta.env.BASE_URL}data/${slug}.json`);
    if (!r.ok) throw new Erreur({ fr: `Fiche introuvable (code ${r.status}).`, en: `Memo not found (code ${r.status}).` });
    etape(1);
    d = await r.json();
  } else if (/^\d{9}$/.test(slug)) d = await analyserSiren(slug, etape);
  else throw new Erreur({ fr: "Cette fiche n'existe pas.", en: 'This memo does not exist.' });
  changer({ dossiers: { ...etat.dossiers, [slug]: d } });
  if (d.direct) ecrire('directs', Object.fromEntries(Object.entries(etat.dossiers).filter(([, x]) => x.direct)));
  return d;
}

/** Contrôles, calculs et rédaction. Une fiche dont un chiffre n'a pas de provenance n'est jamais livrée. */
function valider(d: Dossier, etape: (i: number) => void) {
  const lue = langue();
  try {
    for (const l of ['fr', 'en'] as const) {
      fixerLangue(l);
      const a = new Analyse(d);
      etape(2); a.controles();
      etape(3); a.regles();
      etape(4);
      const erreurs = rediger(a).flatMap(s => verifier(s.paragraphes, a));
      if (erreurs.length) throw new Erreur({ fr: `Mémo bloqué, un chiffre n'a pas de source : ${erreurs[0]}`, en: `Memo blocked, a figure has no source: ${erreurs[0]}` });
    }
  } finally { fixerLangue(lue); }
}

export async function lancer(demandes: { siren: string; nom?: string }[]) {
  const debut = Date.now();
  const lignes: LigneLot[] = demandes.map(d => {
    const e = EXEMPLE.find(x => x.siren === d.siren);
    return { siren: d.siren, nom: e?.nom ?? d.nom ?? '', slug: e?.slug ?? d.siren, etape: 0, statut: 'en_cours' };
  });
  const lot: Lot = { debut, fin: null, lignes };
  // Une analyse en direct est relancée à chaque demande : les sources ont pu changer.
  const dossiers = { ...etat.dossiers };
  for (const l of lignes) if (dossiers[l.slug]?.direct) delete dossiers[l.slug];
  changer({ lot, dossiers });
  const maj = (slug: string, p: Partial<LigneLot>) => { if (etat.lot?.debut === debut) changer({ lot: { ...etat.lot, lignes: etat.lot.lignes.map(l => (l.slug === slug ? { ...l, ...p } : l)) } }); };
  await Promise.all(lignes.map(async l => {
    const etape = (i: number) => maj(l.slug, { etape: i });
    try {
      const d = await charger(l.slug, etape);
      maj(l.slug, { nom: d.nom });
      valider(d, etape);
      maj(l.slug, { statut: 'pret', etape: 5, duree: Date.now() - debut });
    } catch (e) {
      const identite = (e as { identite?: { denomination: string } }).identite;
      maj(l.slug, { statut: 'arret', nom: identite?.denomination ?? l.nom, duree: Date.now() - debut, message: messageDe(e) });
    }
  }));
  if (etat.lot?.debut === debut) { changer({ lot: { ...etat.lot, fin: Date.now() } }); ecrire('lot', etat.lot); }
}

export function corriger(slug: string, ref: string, valeur: number | null) {
  const c = { ...etat.corrections[slug] };
  if (valeur === null) delete c[ref]; else c[ref] = valeur;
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

export function saisirOperation(slug: string, op: Operation | null) {
  const o = { ...etat.operations };
  if (op) o[slug] = op; else delete o[slug];
  changer({ operations: o }); ecrire('operations', o);
}
/** Chaque langue a son texte : « flux » en français, « en:flux » en anglais. */
export const cleMemo = (section: Partie, l: Langue = langue()) => (l === 'en' ? `en:${section}` : section);
