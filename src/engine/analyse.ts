import grille from '../../config/grille-corporate.json';
import signaux from '../../config/signaux.json';
import postes from '../../config/postes.json';
import reperes from '../../config/reperes.json';
import { analyser, denominateurs, ecrire, evaluer, identifiants, NonSignificatif, type Id, type Noeud } from './formule';
import { echellePour, formater, NON_DISPONIBLE, nombre, type Echelle } from './format';
import { champ, lire as lu, t } from './langue';
import type { Dossier, Montant, Operation, Unite, Valeur } from './types';

export type Corrections = Record<string, number>;
export type Niveau = 'redhibitoire' | 'majeur' | 'vigilance';
/** Lecture d'un axe du profil : elle décrit la société, ce n'est pas une décision de crédit. */
export type NiveauAxe = 'solide' | 'correct' | Niveau | 'non_evalue';
type Seuil = [string, number];

export interface Indicateur { id: string; theme: string; libelle: string; libelle_en?: string; unite: Unite; formule?: string; note?: string; note_en?: string }
export interface Attenuant { mesure: string; seuil: Seuil; fr: string; en: string }
export interface Regle { id: string; libelle: string; mesure: string; unite: Unite; niveaux: Partial<Record<Niveau, Seuil>>; force?: Seuil; alerte: string; atout?: string; question: string; attenuants?: Attenuant[] }
export interface ResultatRegle { regle: Regle; valeur: Valeur; niveau: Niveau | 'conforme' | 'non_evalue'; force: boolean; seuil?: Seuil }
export interface Suivi { regle: Regle; valeur: Valeur; seuil: Seuil; depasse: boolean }
export interface Axe { id: string; libelle: string; cle: Valeur; avant: Valeur; niveau: NiveauAxe; motifs: string[] }
export interface Alerte { niveau: Niveau; texte: string; ref?: string; question: string; lien?: string; date?: string; constat?: string; attenuants: string[] }
export interface Controle { libelle: string; statut: 'ok' | 'ecart' | 'non_applicable'; detail: string; refs?: string[] }

export const GRILLE = grille as unknown as { themes: { id: string; libelle: string }[]; indicateurs: Indicateur[]; releves: Indicateur[]; hypotheses: Record<string, number>; trajectoire: string[]; sections: Record<string, string[]> };
export const REGLES = signaux.regles as unknown as Regle[];
export const REPERES = reperes as unknown as {
  sp: { source: string; url: string; classes: { fr: string; en: string }[]; mesures: { id: string; sens: 'bas' | 'haut'; bornes: number[] }[] };
  bce: { source: string; url: string; mesure: string; levier: number; exceptionnel: number };
};
const INDICATEURS = new Map([...GRILLE.indicateurs, ...GRILLE.releves].map(i => [i.id, i]));
const POSTES = new Map(postes.postes.map(p => [p.id, p]));
const UNITES: Record<string, Unite> = { pct: 'pct', fois: 'fois', annees: 'annees' };
export const NIVEAUX: Niveau[] = ['redhibitoire', 'majeur', 'vigilance'];
export const niveauLibelle = (n: Niveau) => ({ redhibitoire: t('Critique', 'Critical'), majeur: t('Majeur', 'Major'), vigilance: t('Vigilance', 'Watch') })[n];
export const axeLibelle = (n: NiveauAxe) => (n === 'solide' ? t('Solide', 'Strong') : n === 'correct' ? t('Correct', 'Adequate') : n === 'non_evalue' ? t('Non évalué', 'Not assessed') : n === 'vigilance' ? t('À surveiller', 'Watch') : n === 'majeur' ? t('Fragile', 'Weak') : t('Critique', 'Critical'));

export class Analyse {
  readonly exercices: number[];
  readonly echelle: Echelle;
  private readonly montants = new Map<string, Montant>();
  private readonly cache = new Map<string, Valeur>();
  /** Indicateurs propres à la société : ses secteurs d'activité, leur poids et leur marge. */
  private readonly propres = new Map<string, Indicateur>();

  constructor(readonly dossier: Dossier, readonly corrections: Corrections = {}, readonly operation: Operation | null = null) {
    this.exercices = dossier.clotures.map(c => Number(c.slice(0, 4)));
    for (const m of dossier.montants) this.montants.set(m.id, m);
    this.declarer();
    this.echelle = echellePour(this.valeur('ca', this.dernier).valeur);
  }

  /** Ajoute les indicateurs de secteurs, les hypothèses de la grille et l'opération saisie : tout passe ensuite par les mêmes formules. */
  private declarer() {
    const seg = this.dossier.annexes?.segments;
    if (seg?.liste.length) {
      const pct = this.montants.get(`seg_${seg.liste[0].id}_${this.dernier}`)?.unite === 'pct', mesure = lu(seg.mesure);
      const poser = (id: string, libelle: string, unite: Unite, formule?: string, note?: string) => this.propres.set(id, { id, theme: 'segments', libelle, unite, formule, note });
      const ca = t("Chiffre d'affaires", 'Revenue');
      for (const s of seg.liste) {
        poser(`seg_${s.id}`, `${pct ? t("Part du chiffre d'affaires", 'Share of revenue') : ca} · ${lu(s)}`, pct ? 'pct' : 'montant');
        poser(`segr_${s.id}`, `${mesure} · ${lu(s)}`, 'montant');
        poser(`part_seg_${s.id}`, `${t("Part du chiffre d'affaires", 'Share of revenue')} · ${lu(s)}`, 'pct', pct ? `seg_${s.id}` : `seg_${s.id} / seg_total`);
        poser(`marge_seg_${s.id}`, `${t('Marge', 'Margin')} · ${lu(s)}`, 'pct', `segr_${s.id} / seg_${s.id}`, `${mesure} / ${ca.toLowerCase()}`);
      }
      poser('seg_total', t("Chiffre d'affaires, total des secteurs", 'Revenue, segment total'), pct ? 'pct' : 'montant', seg.liste.map(s => `seg_${s.id}`).join(' + '));
    }
    const synthetique = (id: string, valeur: number, type: 'hypothese' | 'saisie') => this.montants.set(`${id}_${this.dernier}`, {
      id: `${id}_${this.dernier}`, poste: id, exercice: this.dernier, cloture: this.dossier.clotures.at(-1)!, valeur, unite: 'EUR', perimetre: '', statut: 'ok', source: { type, document: '' }, lignes: [],
    });
    for (const [id, v] of Object.entries(GRILLE.hypotheses)) synthetique(id, v, 'hypothese');
    synthetique('seuil_levier', regle('levier').niveaux.majeur![1], 'hypothese');
    const op = this.operation;
    if (op) for (const [id, v] of [['op_montant', op.montant], ['op_duree', op.duree], ['op_taux', op.taux], ['op_refinance', op.refinance]] as const) synthetique(id, v, 'saisie');
  }

  /** Toutes les données de base : montants du dossier, hypothèses de la grille, saisie de l'opération. */
  donnees(): Montant[] { return [...this.montants.values()]; }

  private indicateur(id: string) { return this.propres.get(id) ?? INDICATEURS.get(id); }
  private note(ind?: Indicateur) { return ind && champ(ind, 'note') || undefined; }

  get dernier() { return this.exercices[this.exercices.length - 1]; }

  libelle(id: string): string { const x = this.indicateur(id) ?? POSTES.get(id); return x ? champ(x, 'libelle') : id; }

  /** Référence texte « ebe_2025 » ou « evol_ebe_2025 » (évolution sur un an) vers une valeur. */
  resoudre(ref: string): Valeur | null {
    const m = /^(evol_)?([a-z_]+)_(\d{4})$/.exec(ref);
    if (!m || !(this.indicateur(m[2]) || POSTES.has(m[2])) || !this.exercices.includes(Number(m[3]))) return null;
    return m[1] ? this.variation(m[2], Number(m[3])) : this.valeur(m[2], Number(m[3]));
  }

  variation(id: string, ex: number): Valeur {
    return this.calculer(`${id} / ${id}[-1] - 1`, ex, `evol_${id}`, `${t('Évolution sur un an', 'Year-on-year change')} · ${this.libelle(id)}`, 'pct');
  }

  valeur(id: string, ex: number): Valeur {
    const ref = `${id}_${ex}`, connu = this.cache.get(ref);
    if (connu) return connu;
    const ind = this.indicateur(id), montant = this.montants.get(ref);
    let v: Valeur;
    if (montant && (montant.valeur !== null || montant.source.type === 'structure' || !ind?.formule || this.corrections[ref] !== undefined)) {
      const corrige = this.corrections[ref];
      const modifie = corrige !== undefined;
      v = {
        ref, id, exercice: ex, libelle: this.libelle(id), unite: ind?.unite ?? UNITES[montant.unite] ?? 'montant', montant, note: this.note(ind), modifie,
        valeur: modifie ? corrige : montant.valeur, origine: modifie ? montant.valeur : undefined,
        statut: modifie ? 'ok' : montant.statut === 'indisponible' ? 'indisponible' : montant.statut, raison: modifie ? undefined : lu(montant.raison) || undefined,
      };
    } else if (ind?.formule) {
      v = this.calculer(ind.formule, ex, id, this.libelle(id), ind.unite, this.note(ind));
    } else {
      const raison = this.exercices.includes(ex) ? t('Donnée absente de la source utilisée.', 'Not provided by the source used.') : t(`Exercice ${ex} hors de la période collectée.`, `Year ${ex} is outside the period collected.`);
      v = { ref, id, exercice: ex, libelle: this.libelle(id), unite: ind?.unite ?? 'montant', statut: 'indisponible', valeur: null, raison, modifie: false };
    }
    this.cache.set(ref, v);
    return v;
  }

  calculer(formule: string, ex: number, id: string, libelle: string, unite: Unite, note?: string): Valeur {
    const arbre = analyser(formule);
    const composante = (n: Id) => this.valeur(n.id, ex - n.decalage);
    const ids = identifiants(arbre);
    const presentes = ids.map(n => ({ n, v: composante(n) }));
    const nomme = (n: Id) => composante(n).libelle + (n.decalage ? ` (${ex - n.decalage})` : '');
    const base = {
      ref: `${id}_${ex}`, id, exercice: ex, libelle, unite, note, formule: ecrire(arbre, nomme),
      composantes: [...new Set(presentes.map(p => p.v.ref))], modifie: presentes.some(p => p.v.modifie),
    };
    const manque = presentes.find(p => p.v.valeur === null && !(p.n.facultatif && p.v.statut === 'indisponible'));
    if (manque) {
      const statut = manque.v.statut === 'non_significatif' ? 'non_significatif' as const : 'indisponible' as const;
      return { ...base, statut, valeur: null, raison: manque.v.exercice < this.exercices[0] ? t(`L'exercice ${manque.v.exercice} n'est pas collecté.`, `Year ${manque.v.exercice} is not collected.`) : `${t('Il manque :', 'Missing:')} ${nomme(manque.n)}. ${manque.v.raison ?? ''}`.trim() };
    }
    const lire = (n: Id) => composante(n).valeur ?? 0;
    const texte = (n: Id) => {
      const v = composante(n);
      const s = v.valeur === null ? '0' : formater(v.valeur, v.unite, this.echelle);
      return s.startsWith('−') ? `(${s})` : s;
    };
    const pose = ecrire(arbre, texte);
    try {
      const valeur = evaluer(arbre, lire);
      const statut = presentes.some(p => p.v.statut === 'a_revoir') ? 'a_revoir' as const : 'ok' as const;
      return { ...base, statut, valeur, pose: `${pose} = ${formater(valeur, unite, this.echelle, true)}`, raison: statut === 'a_revoir' ? t('Une composante est à revoir.', 'One component needs review.') : undefined };
    } catch (e) {
      if (!(e instanceof NonSignificatif)) throw e;
      const den = ecrire(e.denominateur, nomme);
      return { ...base, statut: 'non_significatif', valeur: null, pose, raison: t(`Le dénominateur (${den}) est ${e.valeur === 0 ? 'nul' : 'négatif'} : le ratio donnerait un nombre trompeur.`, `The denominator (${den}) is ${e.valeur === 0 ? 'zero' : 'negative'}: the ratio would be misleading.`) };
    }
  }

  // ---------------------------------------------------------------- signaux et profil

  /** Mesure d'une règle : un indicateur, ou une formule écrite dans la configuration. */
  private mesurer(mesure: string, id: string, libelle: string, unite: Unite): Valeur {
    return /^[a-z_]+$/.test(mesure) ? this.valeur(mesure, this.dernier) : this.calculer(mesure, this.dernier, id, libelle, unite);
  }

  regles(): ResultatRegle[] {
    return REGLES.map(regle => {
      const valeur = this.mesurer(regle.mesure, `regle_${regle.id}`, champ(regle, 'libelle'), regle.unite);
      if (valeur.valeur === null) return { regle, valeur, niveau: 'non_evalue' as const, force: false };
      const niveau = NIVEAUX.find(n => atteint(valeur.valeur!, regle.niveaux[n]));
      return { regle, valeur, niveau: niveau ?? 'conforme' as const, force: !niveau && atteint(valeur.valeur, regle.force), seuil: niveau ? regle.niveaux[niveau] : undefined };
    });
  }

  /** Facteurs d'atténuation d'une règle dont la condition est vérifiée. {{levier}} vise le dernier exercice, {{levier@-1}} le précédent. */
  private attenuants(r: Regle): string[] {
    return (r.attenuants ?? []).filter(x => { const v = this.mesurer(x.mesure, 'attenuant', '', 'montant').valeur; return v !== null && atteint(v, x.seuil); })
      .map(x => lu(x).replace(/\{\{([a-z_]+)(?:@-(\d))?\}\}/g, (_, id, d) => `{{${id}_${this.dernier - Number(d ?? 0)}}}`));
  }

  alertes(): Alerte[] {
    const res: (Alerte & { id: string })[] = [];
    const ajouter = (r: Regle, niveau: Niveau, ref: string) => res.push({ id: r.id, niveau, texte: champ(r, 'alerte'), ref, question: champ(r, 'question'), attenuants: this.attenuants(r) });
    for (const r of this.regles()) if (r.niveau !== 'conforme' && r.niveau !== 'non_evalue') ajouter(r.regle, r.niveau, this.refDe(r));
    const remboursement = this.valeur('dette_caf', this.dernier);
    if (remboursement.montant?.statut === 'non_significatif') ajouter(regle('caf_positive'), 'majeur', remboursement.ref);
    // Un même fait ne compte qu'une fois : deux pertes contiennent celle de l'exercice, des capitaux propres négatifs contiennent une autonomie faible.
    const contenu: Record<string, string> = { resultat: 'pertes', autonomie: 'fonds_propres' };
    const filtrees: Alerte[] = res.filter(a => !res.some(x => x.id === contenu[a.id]));
    const signaler = (c: { niveau: string }, plus: Partial<Alerte>) => filtrees.push({ niveau: c.niveau as Niveau, texte: champ(c, 'alerte'), question: champ(c, 'question'), attenuants: [], ...plus });
    if (this.dossier.annexes?.continuite) signaler(signaux.continuite, { constat: this.dossier.annexes.continuite });
    const pc = signaux.procedure_collective;
    const limite = new Date(this.dossier.collecte); limite.setMonth(limite.getMonth() - pc.mois);
    const recente = this.dossier.procedures.find(p => new Date(p.date) >= limite);
    if (recente) signaler(pc, { lien: recente.url, date: recente.date });
    return filtrees.sort((a, b) => NIVEAUX.indexOf(a.niveau) - NIVEAUX.indexOf(b.niveau));
  }

  private refDe(r: ResultatRegle): string {
    return r.regle.mesure.startsWith('ebe /') ? `evol_ebe_${this.dernier}` : r.regle.id === 'pertes' ? `res_net_${this.dernier}` : r.valeur.ref;
  }

  forces(): { texte: string; ref: string }[] {
    return this.regles().filter(r => r.force && r.regle.atout).map(r => ({ texte: champ(r.regle, 'atout'), ref: r.valeur.ref }));
  }

  /** Suivi proposé : pour chaque indicateur, le prochain seuil de la grille au-delà du niveau constaté. */
  suivi(): Suivi[] {
    return signaux.suivi.flatMap(id => {
      const r = this.regles().find(x => x.regle.id === id)!, n = r.regle.niveaux;
      if (r.valeur.valeur === null) return [];
      const seuils = [n.vigilance, n.majeur, n.redhibitoire].filter(Boolean) as Seuil[];
      const suivant = seuils.find(s => !atteint(r.valeur.valeur!, s));
      return [{ regle: r.regle, valeur: r.valeur, seuil: suivant ?? seuils.at(-1)!, depasse: !suivant }];
    });
  }

  /** Classe du barème public pour un ratio : 0 = la plus solide. null si la mesure manque. */
  classe(id: string): number | null {
    const m = REPERES.sp.mesures.find(x => x.id === id)!, v = this.valeur(id, this.dernier), dn = this.valeur('dette_nette', this.dernier).valeur;
    // Trésorerie nette : le ratio sur dette n'a pas de sens, la situation est la plus solide.
    if (dn !== null && dn <= 0 && id !== 'couv_interets') return 0;
    if (v.statut === 'non_significatif') return id === 'couv_interets' ? null : m.bornes.length;
    if (v.valeur === null) return null;
    const rang = m.bornes.findIndex(b => (m.sens === 'bas' ? v.valeur! < b : v.valeur! >= b));
    return rang < 0 ? m.bornes.length : rang;
  }

  /** Données dont l'absence, ou l'âge, limite la lecture du dossier. Liste vide = lecture complète. */
  lacunes(): string[] {
    const res = signaux.indispensables.filter(id => this.valeur(id, this.dernier).valeur === null).map(id => `${this.libelle(id)}${t(' : ', ': ')}${NON_DISPONIBLE()}`);
    const limite = new Date(this.dossier.collecte); limite.setMonth(limite.getMonth() - signaux.anciennete_max_mois);
    if (new Date(this.dossier.clotures.at(-1)!) < limite) res.push(t('Comptes trop anciens', 'Accounts too old'));
    return res;
  }

  /** Profil de crédit : cinq axes, chacun au niveau le plus grave de ses règles. */
  profil(): Axe[] {
    const regles = this.regles(), graves: NiveauAxe[] = NIVEAUX;
    return signaux.axes.map(x => {
      const miennes = regles.filter(r => x.regles.includes(r.regle.id)), evaluees = miennes.filter(r => r.niveau !== 'non_evalue');
      const cle = this.valeur(x.cle, this.dernier), atteintes = evaluees.filter(r => r.niveau !== 'conforme');
      const pire = graves.find(n => atteintes.some(r => r.niveau === n));
      const niveau: NiveauAxe = pire ?? (evaluees.some(r => r.regle.id === x.force && r.force) ? 'solide' : evaluees.some(r => r.regle.id === x.force) ? 'correct' : 'non_evalue');
      return { id: x.id, libelle: champ(x, 'libelle'), cle, avant: this.valeur(x.cle, this.dernier - 1), niveau, motifs: atteintes.sort((a, b) => NIVEAUX.indexOf(a.niveau as Niveau) - NIVEAUX.indexOf(b.niveau as Niveau)).map(r => champ(r.regle, 'alerte')) };
    });
  }

  /** Niveau d'une règle pour une autre mesure : sert à dire si une opération franchit un seuil. */
  niveauDe(id: string, valeur: number | null): Niveau | 'conforme' | null {
    return valeur === null ? null : NIVEAUX.find(n => atteint(valeur, regle(id).niveaux[n])) ?? 'conforme';
  }

  // ---------------------------------------------------------------- contrôles

  controles(): Controle[] {
    const res: Controle[] = [];
    const brut = (poste: string, ex: number) => this.montants.get(`${poste}_${ex}`)?.valeur ?? null;
    const m = (v: number) => formater(v, 'montant', this.echelle, true);
    // Tolérance : deux fois la dernière décimale affichée par le document (dixième de million, million ou millier selon la société).
    const pas = Math.max(1, ...this.dossier.montants.flatMap(x => x.lignes.map(l => 10 ** ((l.echelle ?? 0) - (/[.,](\d{1,2})$/.exec(l.texte ?? '')?.[1].length ?? 0)))));
    const proche = (a: number, b: number) => Math.abs(a - b) <= 2 * pas;
    for (const ex of this.exercices) {
      const a = brut('total_actif', ex), p = brut('total_passif', ex);
      if (a !== null && p !== null) res.push({ libelle: t(`Total actif = total passif, ${ex}`, `Total assets = total liabilities and equity, ${ex}`), statut: a === p ? 'ok' : 'ecart', detail: a === p ? m(a) : `${t('Écart de', 'Difference of')} ${m(a - p)}`, refs: [`total_actif_${ex}`, `total_passif_${ex}`] });
      const nc = brut('actif_nc', ex), c = brut('actif_c', ex);
      if (a !== null && nc !== null && c !== null) {
        const ecart = a - nc - c;
        const ok = proche(nc + c, a);
        res.push({ libelle: t(`Actif courant + non courant = total actif, ${ex}`, `Current + non-current assets = total assets, ${ex}`), statut: ok ? 'ok' : 'ecart', detail: ok ? m(a) : t(`${m(ecart)} hors de ces deux sous-totaux, en général des actifs destinés à être cédés`, `${m(ecart)} outside these two subtotals, usually assets held for sale`), refs: [`actif_nc_${ex}`, `actif_c_${ex}`] });
      }
    }
    const recoupes = this.dossier.montants.filter(x => x.publie_avant && x.valeur !== null);
    if (recoupes.length) {
      const retraites = recoupes.filter(x => !proche(x.publie_avant!.valeur, x.valeur!));
      res.push({
        libelle: t(`Exercice ${recoupes[0].exercice} : même montant dans les deux documents`, `Year ${recoupes[0].exercice}: same amount in both documents`), statut: retraites.length ? 'ecart' : 'ok',
        detail: retraites.length ? `${t(`${retraites.length} poste(s) retraité(s) dans le document le plus récent, qui fait foi :`, `${retraites.length} item(s) restated in the most recent document, which prevails:`)} ${retraites.map(x => `${this.libelle(x.poste).toLowerCase()} (${m(x.publie_avant!.valeur)} → ${m(x.valeur!)})`).join(', ')}` : t(`${recoupes.length} postes identiques`, `${recoupes.length} identical items`),
        refs: retraites.map(x => x.id),
      });
    }
    if (!this.dossier.direct) for (const [an, f] of Object.entries(this.dossier.identite.finances)) {
      const ex = Number(an);
      for (const [cle, poste, nom] of [['ca', 'ca', this.libelle('ca')], ['resultat_net', 'res_net', this.libelle('res_net')]] as const) {
        const reg = f[cle], ici = brut(poste, ex), avant = this.montants.get(`${poste}_${ex}`)?.publie_avant?.valeur;
        if (reg === undefined || ici === null) continue;
        const ok = proche(ici, reg) || (avant !== undefined && proche(avant, reg));
        res.push({ libelle: t(`${nom} ${ex} = montant du registre des entreprises`, `${nom} ${ex} = amount in the French business registry`), statut: ok ? 'ok' : 'ecart', detail: ok ? `${m(reg)}${t(', source indépendante', ', independent source')}` : t(`Registre : ${m(reg)} ; document : ${m(ici)}`, `Registry: ${m(reg)}; document: ${m(ici)}`), refs: [`${poste}_${ex}`] });
      }
    }
    const n = this.dernier, comparer = (gauche: string, droite: string, libelle: string, siEcart: string, tolerance: number) => {
      const g = this.valeur(gauche, n).valeur, d = this.valeur(droite, n).valeur;
      if (g === null || d === null || this.valeur(gauche, n).unite !== 'montant') return;
      const ok = Math.abs(g - d) <= Math.max(2 * pas, tolerance * Math.abs(d));
      res.push({ libelle, statut: ok ? 'ok' : 'ecart', detail: ok ? m(g) : `${m(g)} / ${m(d)}. ${siEcart}`, refs: [`${gauche}_${n}`, `${droite}_${n}`] });
    };
    comparer('seg_total', 'ca', t(`Total des secteurs = chiffre d'affaires, ${n}`, `Segment total = revenue, ${n}`), t("Le périmètre de la présentation par secteur diffère de celui du compte de résultat.", 'The segment presentation has a different scope from the income statement.'), 0.001);
    comparer('ech_total', 'dette_fin', t(`Échéancier = dette du bilan, ${n}`, `Maturity schedule = balance sheet debt, ${n}`), lu(this.dossier.annexes?.echeancier), 0.01);
    const connus = this.dossier.montants.filter(x => x.valeur !== null && x.lignes.length), vus = connus.filter(x => x.statut === 'ok');
    if (connus.length) res.push({ libelle: t('Montants retrouvés et relus dans le document', 'Amounts found and re-read in the document'), statut: vus.length === connus.length ? 'ok' : 'ecart', detail: t(`${vus.length} sur ${connus.length}`, `${vus.length} of ${connus.length}`) });
    return res;
  }

  // ---------------------------------------------------------------- Excel

  /** Formule Excel d'un indicateur, développée jusqu'aux cellules de la feuille Données. */
  formuleExcel(id: string, ex: number, cellule: (ref: string) => string | null): string | null {
    const developper = (n: Noeud, annee: number): Noeud | null => {
      if (n.t === 'id') {
        const an = annee - n.decalage, ref = `${n.id}_${an}`;
        const v = this.exercices.includes(an) ? this.valeur(n.id, an) : null;
        if (v?.montant && v.valeur !== null) return { t: 'id', id: ref, decalage: 0, facultatif: false };
        const f = this.indicateur(n.id)?.formule;
        if (f) return developper(analyser(f), an);
        return n.facultatif ? { t: 'nb', v: 0 } : null;
      }
      if (n.t === 'nb') return n;
      if (n.t === 'neg') { const x = developper(n.x, annee); return x && { t: 'neg', x }; }
      if (n.t === 'fn') { const args = n.args.map(a => developper(a, annee)); return args.every(Boolean) ? { ...n, args: args as Noeud[] } : null; }
      const g = developper(n.g, annee), d = developper(n.d, annee);
      return g && d && { ...n, g, d };
    };
    const arbre = developper({ t: 'id', id, decalage: 0, facultatif: false }, ex);
    if (!arbre) return null;
    const rendre = (n: Noeud) => ecrire(n, x => cellule(x.id) ?? '0', 'excel');
    const dens = denominateurs(arbre).map(rendre);
    return dens.length ? `IF(MIN(${dens.join(',')})<=0,"${t('non significatif', 'not meaningful')}",${rendre(arbre)})` : rendre(arbre);
  }
}

const atteint = (v: number, s?: Seuil) => !!s && (s[0] === '<' ? v < s[1] : v > s[1]);
export const regle = (id: string) => REGLES.find(r => r.id === id)!;
export const seuilTexte = (s: Seuil, unite: Unite) => {
  const n = unite === 'montant' ? nombre(s[1], 0) : unite === 'pct' ? nombre(s[1] * 100, 0) + t('\u00a0%', '%') : unite === 'annees' ? nombre(s[1], 0) + t('\u00a0ans', '\u00a0years') : nombre(s[1], 1) + 'x';
  return `${s[0] === '<' ? t('inférieur à', 'below') : t('supérieur à', 'above')} ${n}`;
};
/** Rapports de sensibilité : une ligne par scénario, écrite à partir des hypothèses de la grille. */
export const chocTexte = (id: string) => `−${nombre(GRILLE.hypotheses[id] * 100, 0)}${t('\u00a0%', '%')}`;
