import { useSyncExternalStore } from 'react';
import type { JSONContent } from '@tiptap/core';
import societes from '../../config/societes.json';
import { Analyse, type Corrections } from '../engine/analyse';
import { rediger } from '../engine/redaction';
import type { Dossier } from '../engine/types';
import { verifier } from '../engine/verificateur';
import { analyserSiren, HorsPerimetre } from '../live/direct';

export const EXEMPLE = societes.societes.map(s => ({ slug: s.slug, siren: s.siren, nom: s.nom }));

export interface LigneLot { siren: string; nom: string; slug: string; etape: number; statut: 'attente' | 'en_cours' | 'pret' | 'arret'; message?: string; duree?: number }
export interface Lot { debut: number; fin: number | null; lignes: LigneLot[] }
export type Memo = Record<string, JSONContent>;
interface Etat { lot: Lot | null; dossiers: Record<string, Dossier>; corrections: Record<string, Corrections>; memos: Record<string, Memo>; stockage: boolean }

const PREFIXE = 'memo-credit:';
const lire = <T,>(cle: string, defaut: T): T => { try { return JSON.parse(localStorage.getItem(PREFIXE + cle) ?? '') as T; } catch { return defaut; } };
let etat: Etat = { lot: lire<Lot | null>('lot', null), dossiers: lire('directs', {}), corrections: lire('corrections', {}), memos: lire('memos', {}), stockage: true };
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
    if (!r.ok) throw new Error(`Fiche introuvable (code ${r.status}).`);
    etape(1);
    d = await r.json();
  } else if (/^\d{9}$/.test(slug)) d = await analyserSiren(slug, etape);
  else throw new Error("Cette fiche n'existe pas.");
  changer({ dossiers: { ...etat.dossiers, [slug]: d } });
  if (d.direct) ecrire('directs', Object.fromEntries(Object.entries(etat.dossiers).filter(([, x]) => x.direct)));
  return d;
}

/** Contrôles, calculs et rédaction. Une fiche dont un chiffre n'a pas de provenance n'est jamais livrée. */
function valider(d: Dossier, etape: (i: number) => void) {
  const a = new Analyse(d);
  etape(2); a.controles();
  etape(3); a.regles();
  etape(4);
  const erreurs = rediger(a).flatMap(s => verifier(s.paragraphes, a));
  if (erreurs.length) throw new Error(`Mémo bloqué, un chiffre n'a pas de source : ${erreurs[0]}`);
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
      maj(l.slug, { statut: 'arret', nom: identite?.denomination ?? l.nom, duree: Date.now() - debut, message: e instanceof HorsPerimetre ? `Hors périmètre : ${e.secteur}. Cette activité relève d'une autre grille (${e.grille}).` : e instanceof Error ? e.message : String(e) });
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
