import perimetre from '../../commun/hors-perimetre.json';
import { Erreur, type Texte } from '../engine/langue';
import { metier, metierPourNaf, type Metier } from '../engine/metiers';
import type { Dossier, Identite, Montant, Procedure } from '../engine/types';

/** Analyse en direct d'un SIREN, dans le navigateur, à partir de sources ouvertes sans clé. */
const REGISTRE = 'https://recherche-entreprises.api.gouv.fr/search';
const REGISTRE_SECOURS = 'https://data.opendatasoft.com/api/explore/v2.1/catalog/datasets/economicref-france-sirene-v3@public/records';
const RATIOS = 'https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/ratios_inpi_bce';
const BODACC = 'https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales';

export const ETAPES: Texte[] = [{ fr: 'Collecte', en: 'Collection' }, 'Extraction', { fr: 'Contrôles', en: 'Checks' }, { fr: 'Calcul', en: 'Calculation' }, { fr: 'Rédaction', en: 'Drafting' }];

export class HorsPerimetre extends Erreur { constructor(readonly identite: Identite, s: { fr: string; en: string }, g: { fr: string; en: string }) { super({ fr: `Hors périmètre : ${s.fr}. Cette activité relève d'une autre grille (${g.fr}).`, en: `Out of scope: ${s.en}. This activity requires a different grid (${g.en}).` }); } }

/** Refus net de la source : inutile d'insister. */
class Refus extends Erreur {}
async function json(url: string): Promise<any> {
  const hote = new URL(url).hostname;
  for (let essai = 0; ; essai++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      if (r.ok) return await r.json();
      if (r.status !== 429 && r.status < 500) throw new Refus({ fr: `La source a répondu ${r.status} (${hote})`, en: `The source returned ${r.status} (${hote})` });
      if (essai >= 2) throw new Erreur({ fr: `Source momentanément indisponible (${hote}, code ${r.status})`, en: `Source temporarily unavailable (${hote}, code ${r.status})` });
    } catch (e) {
      if (essai >= 2 || e instanceof Refus) throw e instanceof DOMException || e instanceof TypeError ? new Erreur({ fr: `Pas de réponse de ${hote}`, en: `No response from ${hote}` }) : e;
    }
    await new Promise(r => setTimeout(r, 900 * (essai + 1)));
  }
}

const titre = (s: string) => s.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, c => c.toUpperCase());

function versIdentite(r: any): Identite {
  return {
    siren: r.siren, denomination: r.nom_raison_sociale ?? r.nom_complet, naf: r.activite_principale ?? null, categorie: r.categorie_entreprise ?? null,
    creation: r.date_creation ?? null, active: r.etat_administratif === 'A', adresse: r.siege?.adresse ?? null,
    dirigeants: (r.dirigeants ?? []).filter((d: any) => /président|directeur général|gérant/i.test(d.qualite ?? '')).slice(0, 5)
      .map((d: any) => ({ nom: titre([d.prenoms?.split(' ')[0], d.nom ?? d.denomination].filter(Boolean).join(' ')), qualite: d.qualite ?? null })),
    finances: r.finances ?? {}, source: `${REGISTRE}?q=${r.siren}`,
  };
}

export async function chercher(texte: string): Promise<Identite[]> {
  const d = await json(`${REGISTRE}?q=${encodeURIComponent(texte)}&per_page=6`);
  return d.results.map(versIdentite);
}

/** Identité d'un SIREN. Si le registre ne répond pas, une copie publique de la base Sirene prend le relais, sans dirigeants ni comptes. */
async function identifier(siren: string): Promise<Identite | undefined> {
  try { return (await chercher(siren)).find(x => x.siren === siren); } catch (panne) {
    const url = `${REGISTRE_SECOURS}?where=${encodeURIComponent(`siren="${siren}" and etablissementsiege="oui"`)}&limit=1`, d = await json(url).catch(() => { throw panne; }), r = d.results[0];
    if (!r) return undefined;
    return {
      siren, denomination: r.denominationunitelegale ?? [r.prenom1unitelegale, r.nomunitelegale].filter(Boolean).join(' '), naf: r.activiteprincipaleunitelegale ?? null, categorie: r.categorieentreprise ?? null, creation: r.datecreationunitelegale ?? null, active: r.etatadministratifunitelegale === 'Active',
      adresse: [r.numerovoieetablissement, r.typevoieetablissement, r.libellevoieetablissement, r.codepostaletablissement, r.libellecommuneetablissement].filter(Boolean).join(' ') || null, dirigeants: [], finances: {}, source: url,
    };
  }
}

/** Clé de Luhn : écarte les fautes de frappe avant tout appel. */
export function sirenValide(s: string): boolean {
  if (!/^\d{9}$/.test(s)) return false;
  let t = 0;
  for (let i = 0; i < 9; i++) { let c = Number(s[i]); if (i % 2 === 1) { c *= 2; if (c > 9) c -= 9; } t += c; }
  return t % 10 === 0;
}

/** Sépare une saisie libre en SIREN (espaces admis dans un SIREN) ; null s'il s'agit d'un nom. */
export function lireSaisie(saisie: string): { sirens: string[]; invalides: string[] } | null {
  if (/[a-zà-ÿ]/i.test(saisie)) return null;
  const blocs = saisie.split(/[\n,;]+/).flatMap(l => { const c = l.replace(/\D/g, ''); return c.length > 9 && c.length % 9 === 0 ? c.match(/\d{9}/g)! : c ? [c] : []; });
  const uniques = [...new Set(blocs)];
  return { sirens: uniques.filter(sirenValide), invalides: uniques.filter(s => !sirenValide(s)) };
}

// Champ source -> poste. « facteur » ramène l'unité de la source (pourcentage) à celle de la grille.
interface Champ { champ: string; poste: string; facteur: number; formule: Record<'complet' | 'simplifie', string | null>; ratio?: boolean }
export const CHAMPS: Champ[] = [
  { champ: 'chiffre_d_affaires', poste: 'ca', facteur: 1, formule: { complet: 'FL', simplifie: '210 + 214 + 218' } },
  { champ: 'ebe', poste: 'ebe', facteur: 1, formule: { complet: 'FL + FM + FN + FO − FS − FT − FU − FV − FW − FX − FY − FZ', simplifie: '210 + 214 + 218 + 222 + 224 + 226 − 234 − 236 − 238 − 240 − 242 − 244 − 250 − 252' } },
  { champ: 'ebit', poste: 'res_op', facteur: 1, formule: { complet: 'GG', simplifie: '270' } },
  { champ: 'resultat_net', poste: 'res_net', facteur: 1, formule: { complet: 'HN (DI)', simplifie: '310' } },
  // Bilan simplifié : la formule documentée par la source rapporte des dettes, et non les capitaux propres, au bilan. Champ écarté.
  { champ: 'autonomie_financiere', poste: 'autonomie', facteur: 0.01, ratio: true, formule: { complet: '(DL + DO) / EE', simplifie: null } },
  { champ: 'taux_d_endettement', poste: 'gearing', facteur: 0.01, ratio: true, formule: { complet: '(DS + DT + DU + DV + YS) / (DL + DO)', simplifie: '(156 + 169) / 142' } },
  { champ: 'capacite_de_remboursement', poste: 'dette_caf', facteur: 1, ratio: true, formule: { complet: '(DS + DT + DU + DV − EH) / CAF', simplifie: '156 / CAF' } },
  { champ: 'ratio_de_liquidite', poste: 'liquidite', facteur: 0.01, ratio: true, formule: { complet: '(CJ − CH − CK + CI) / (DW + DX + DY + DZ + EA + EH)', simplifie: '(096 − 092 − 098 + 094) / (164 + 166 + 172)' } },
  { champ: 'credit_clients_jours', poste: 'delai_clients', facteur: 1, ratio: true, formule: { complet: '(BX + YS) × 360 / (FL + YY)', simplifie: '068 × 360 / CA TTC' } },
  { champ: 'credit_fournisseurs_jours', poste: 'delai_fournisseurs', facteur: 1, ratio: true, formule: { complet: 'DX × 360 / (FS + FU + FW + YZ)', simplifie: '166 × 360 / achats TTC' } },
];

const RANG: Record<string, number> = { K: 0, C: 1, S: 2 };

/** Une ligne par exercice, toutes du même type de bilan : on ne mélange pas comptes sociaux et consolidés. */
export function choisirLignes(lignes: any[]): any[] {
  const parType = new Map<string, Map<string, any>>();
  for (const l of lignes) {
    if (l.confidentiality !== 'Public' || !l.chiffre_d_affaires) continue;
    const t = parType.get(l.type_bilan) ?? new Map();
    if (!t.has(l.date_cloture_exercice)) t.set(l.date_cloture_exercice, l);
    parType.set(l.type_bilan, t);
  }
  const recent = (m: Map<string, any>) => [...m.keys()].sort().at(-1)!;
  const dernier = [...parType.values()].map(recent).sort().at(-1);
  if (!dernier) return [];
  // Types dont les comptes sont à moins de deux ans du plus récent, puis consolidé > complet > simplifié.
  const eligibles = [...parType].filter(([, m]) => Number(dernier.slice(0, 4)) - Number(recent(m).slice(0, 4)) < 2).sort((a, b) => (RANG[a[0]] ?? 9) - (RANG[b[0]] ?? 9));
  const m = eligibles[0][1], parAnnee = new Map<string, any>();
  for (const d of [...m.keys()].sort()) parAnnee.set(d.slice(0, 4), m.get(d));
  // Exercices consécutifs seulement : une année sautée fausserait toutes les évolutions.
  const suite = [...parAnnee.values()], an = (l: any) => Number(l.date_cloture_exercice.slice(0, 4));
  let debut = suite.length - 1;
  while (debut > 0 && suite.length - debut < 3 && an(suite[debut]) - an(suite[debut - 1]) === 1) debut--;
  return suite.slice(debut);
}

/** Défauts constatés dans la source. Un champ douteux est écarté avec sa raison, jamais repris tel quel. */
function defaut(c: Champ, l: any, avant: any): Texte | null {
  const brut = l[c.champ];
  if (brut == null) return { fr: 'Champ vide dans la source.', en: 'Empty field in the source.' };
  if (brut === 0) return { fr: 'La source indique 0, valeur qui y signale le plus souvent un poste manquant.', en: 'The source shows 0, which there usually means the item is missing.' };
  if (c.poste === 'ebe' && l.type_bilan === 'K') return { fr: "Champ écarté : pour des comptes consolidés, la source range sous « ebe » un autre solde, tantôt le résultat opérationnel courant, tantôt le chiffre d'affaires.", en: 'Field discarded: for consolidated accounts, the source stores another figure under "ebe", either recurring operating profit or revenue.' };
  if (c.poste === 'ebe' && brut === l.chiffre_d_affaires) return { fr: "Champ écarté : l'EBE donné par la source est égal au chiffre d'affaires, signe que les charges n'ont pas été reprises.", en: 'Field discarded: the EBITDA given by the source equals revenue, a sign that costs were not captured.' };
  if (!c.ratio && avant && brut === avant[c.champ]) return { fr: "Champ écarté : valeur identique à l'euro près à celle de l'exercice précédent, doublon probable dans la source.", en: "Field discarded: identical to the previous year's value to the euro, probably a duplicate in the source." };
  return null;
}

/**
 * La source donne des ratios, pas la dette ni les capitaux propres. Ses formules étant publiées, on les remonte :
 * CAF = CAF/CA × CA, dette = années de remboursement × CAF, capitaux propres = dette / taux d'endettement, intérêts = part de l'EBE × EBE.
 * Comptes complets seulement ; un ratio à zéro ou une CAF négative ne permettent pas de conclure, et rien n'est alors écrit.
 * La source arrondit à deux décimales : un ratio trop petit donnerait un montant trop imprécis, il est écarté aussi.
 */
function reconstituer(l: any, ebeDouteux: boolean): { poste: string; valeur: number; champ: string; reconstitue: Texte }[] {
  if (l.type_bilan !== 'C') return [];
  const n = (c: string): number | null => (typeof l[c] === 'number' && l[c] !== 0 ? l[c] : null), res: { poste: string; valeur: number; champ: string; reconstitue: Texte }[] = [];
  const caCaf = n('caf_sur_ca'), caf = caCaf === null ? null : (caCaf / 100) * l.chiffre_d_affaires, annees = n('capacite_de_remboursement'), taux = n('taux_d_endettement'), part = n('couverture_des_interets');
  if (caf !== null) res.push({ poste: 'caf', valeur: caf, champ: 'caf_sur_ca', reconstitue: { fr: "CAF rapportée au chiffre d'affaires × chiffre d'affaires", en: 'Cash flow as a share of revenue × revenue' } });
  if (caf !== null && caCaf! >= 0.5 && annees !== null && annees >= 0.2) {
    const dette = annees * caf;
    res.push({ poste: 'dette_fin', valeur: dette, champ: 'capacite_de_remboursement', reconstitue: { fr: 'Années de remboursement × CAF. Découverts bancaires exclus par la source', en: 'Years of repayment × cash flow. Bank overdrafts are excluded by the source' } });
    if (taux !== null && taux >= 1) res.push({ poste: 'capitaux_propres', valeur: dette / (taux / 100), champ: 'taux_d_endettement', reconstitue: { fr: "Dette reconstituée / taux d'endettement. Montant sous-estimé si la société a des découverts bancaires", en: 'Reconstructed debt / debt-to-equity ratio. Understated if the company has bank overdrafts' } });
  }
  if (part !== null && part >= 0.2 && !ebeDouteux && l.ebe > 0) res.push({ poste: 'cout_dette', valeur: (part / 100) * l.ebe, champ: 'couverture_des_interets', reconstitue: { fr: "Part de l'EBE absorbée par les intérêts × EBE", en: 'Share of EBITDA absorbed by interest × EBITDA' } });
  return res;
}

const connuDe = (m: Metier, poste: string) => m.postes.has(poste) || m.indicateurs.has(poste);

export function versMontants(lignes: any[], m: Metier = metierPourNaf(null)): Montant[] {
  return lignes.flatMap((l, i) => [...CHAMPS.filter(c => connuDe(m, c.poste)).map((c): Montant => {
    const cloture = l.date_cloture_exercice, exercice = Number(cloture.slice(0, 4)), brut = l[c.champ];
    const formule = c.formule[l.type_bilan === 'S' ? 'simplifie' : 'complet'];
    const base = { id: `${c.poste}_${exercice}`, poste: c.poste, exercice, cloture, unite: c.ratio ? 'ratio' : 'EUR', perimetre: l.type_bilan === 'K' ? 'consolidé' : 'social', lignes: [] };
    const source = { type: 'structure' as const, document: `ratios-${cloture}`, champ: c.champ, formule_liasse: formule ?? undefined, brut: brut == null ? undefined : String(brut) };
    if (formule === null) return { ...base, source, valeur: null, statut: 'indisponible', raison: { fr: 'Champ écarté : pour un bilan simplifié, la formule documentée par la source ne mesure pas les capitaux propres.', en: 'Field discarded: for simplified accounts, the formula documented by the source does not measure equity.' } };
    const raison = defaut(c, l, lignes[i - 1]);
    if (raison) return { ...base, source, valeur: null, statut: 'indisponible', raison };
    if (brut < 0 && (c.poste === 'dette_caf' || c.poste === 'gearing')) return { ...base, source, valeur: null, statut: 'non_significatif', raison: { fr: `La source donne une valeur négative : ${c.poste === 'dette_caf' ? "la capacité d'autofinancement est négative" : 'les capitaux propres sont négatifs'}, le ratio donnerait un nombre trompeur.`, en: `The source gives a negative value: ${c.poste === 'dette_caf' ? 'cash flow' : 'equity'} is negative, so the ratio would be misleading.` } };
    return { ...base, source, valeur: brut * c.facteur, statut: 'ok' };
  }), ...reconstituer(l, !!defaut(CHAMPS.find(c => c.poste === 'ebe')!, l, lignes[i - 1])).filter(x => connuDe(m, x.poste)).map((x): Montant => {
    const cloture = l.date_cloture_exercice, exercice = Number(cloture.slice(0, 4));
    return { id: `${x.poste}_${exercice}`, poste: x.poste, exercice, cloture, unite: 'EUR', perimetre: 'social', lignes: [], valeur: Math.round(x.valeur), statut: 'ok', source: { type: 'structure', document: `ratios-${cloture}`, champ: x.champ, brut: String(l[x.champ]), reconstitue: x.reconstitue } };
  })]);
}

/** Une annonce porte aussi le SIREN des créanciers. La société visée est la première personne nommée. */
export function citee(annonce: any, siren: string): boolean {
  let l: any = annonce.listepersonnes;
  try { if (typeof l === 'string') l = JSON.parse(l); } catch { return false; }
  const p = l?.personne;
  return Array.isArray(p) && p.length > 1 && (p[0].numeroImmatriculation?.numeroIdentification ?? '').replace(/\s/g, '') !== siren;
}

/** Sans comptes publics, deux exercices sont ouverts à la saisie, supposés clos au 31 décembre. Le registre donne parfois le chiffre d'affaires et le résultat. */
export function dossierVide(id: Identite, m: Metier, aujourdhui: string): Pick<Dossier, 'clotures' | 'montants' | 'documents' | 'perimetre' | 'referentiel' | 'vide'> {
  const an = Number(aujourdhui.slice(0, 4)) - 1, exercices = [an - 1, an], montants: Montant[] = [];
  // Pour une banque ou un assureur, le chiffre d'affaires du registre n'est pas le produit net bancaire ni les primes.
  if (m.id !== 'banque' && m.id !== 'assurance') for (const ex of exercices) for (const [cle, poste] of [['ca', 'ca'], ['resultat_net', 'res_net']] as const) {
    const v = id.finances[ex]?.[cle];
    if (v) montants.push({ id: `${poste}_${ex}`, poste, exercice: ex, cloture: `${ex}-12-31`, valeur: v, unite: 'EUR', perimetre: '', statut: 'ok', lignes: [], source: { type: 'structure', document: 'registre', champ: cle, brut: String(v) } });
  }
  return {
    clotures: exercices.map(x => `${x}-12-31`), montants, perimetre: 'social', referentiel: '', vide: true,
    documents: montants.length ? [{ id: 'registre', titre: 'Registre des entreprises', cloture: `${an}-12-31`, fichier: 'recherche-entreprises.api.gouv.fr', url: id.source, pages: [] }] : [],
  };
}

/** « choisi » : grille demandée par l'analyste, à la place de celle du code NAF. Elle décide aussi des montants repris de la source. */
export async function analyserSiren(siren: string, etape: (i: number) => void, choisi?: string): Promise<Dossier> {
  etape(0);
  const id = await identifier(siren);
  if (!id) throw new Erreur({ fr: 'SIREN inconnu du registre des entreprises.', en: 'SIREN not found in the business registry.' });
  const exclu = perimetre.hors_perimetre.find(h => h.naf.some(n => id.naf?.startsWith(n)));
  if (exclu) throw new HorsPerimetre(id, exclu.secteur, exclu.grille);
  const requete = `${RATIOS}/records?where=${encodeURIComponent(`siren="${siren}"`)}&order_by=${encodeURIComponent('date_cloture_exercice desc')}&limit=40`;
  const m = choisi ? metier(choisi) : metierPourNaf(id.naf), financier = m.id === 'banque' || m.id === 'assurance';
  const [ratios, annonces] = await Promise.all([
    // Les ratios publics sont ceux d'une entreprise : ils n'ont pas de sens pour une banque ou un assureur.
    financier ? { results: [] } : json(requete),
    // Une panne du BODACC ne bloque pas l'analyse, mais elle est dite dans la fiche.
    json(`${BODACC}/records?where=${encodeURIComponent(`registre="${siren}" and familleavis="collective"`)}&order_by=${encodeURIComponent('dateparution desc')}&limit=10`).catch(() => null),
  ]);
  etape(1);
  const lignes = choisirLignes(ratios.results);
  const procedures: Procedure[] = (annonces?.results ?? []).map((r: any) => {
    let j: any = {};
    try { j = typeof r.jugement === 'string' ? JSON.parse(r.jugement) : r.jugement ?? {}; } catch { /* annonce sans détail exploitable */ }
    return { id: r.id, date: r.dateparution, nature: j.nature ?? r.familleavis_lib, tribunal: r.tribunal ?? null, url: `https://www.bodacc.fr/pages/annonces-commerciales-detail/?q.id=id:${r.id}`, ...(citee(r, siren) ? { citee: true } : {}) };
  });
  const collecte = new Date().toISOString().slice(0, 10), commun = { version: 3, slug: choisi ? `${siren}~${choisi}` : siren, metier: m.id, ...(m === metierPourNaf(id.naf) ? {} : { metier_choisi: true }), nom: id.denomination, siren, collecte, identite: id, procedures, procedures_indisponibles: annonces === null, direct: true };
  if (!lignes.length) return { ...commun, ...dossierVide(id, m, collecte) };
  const consolide = lignes[0].type_bilan === 'K';
  return {
    ...commun, referentiel: consolide ? 'Comptes consolidés déposés' : 'Plan comptable général', perimetre: consolide ? 'consolidé' : 'social',
    clotures: lignes.map(l => l.date_cloture_exercice),
    documents: lignes.map(l => ({ id: `ratios-${l.date_cloture_exercice}`, titre: `Ratios INPI-BCE, exercice clos le ${l.date_cloture_exercice}`, cloture: l.date_cloture_exercice, fichier: 'data.economie.gouv.fr', url: requete, pages: [] })),
    montants: versMontants(lignes, m),
  };
}
