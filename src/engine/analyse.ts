import grille from '../../config/grille-corporate.json';
import reglesAvis from '../../config/avis.json';
import postes from '../../config/postes.json';
import { analyser, denominateurs, ecrire, evaluer, identifiants, NonSignificatif, type Id, type Noeud } from './formule';
import { echellePour, formater, nombre, type Echelle } from './format';
import type { Dossier, Montant, Unite, Valeur } from './types';

export type Corrections = Record<string, number>;
export type Niveau = 'redhibitoire' | 'majeur' | 'vigilance';
export type Avis = 'favorable' | 'reserve' | 'defavorable' | 'non_propose';
type Seuil = [string, number];

export interface Indicateur { id: string; theme: string; libelle: string; unite: Unite; formule?: string; note?: string }
export interface Regle { id: string; libelle: string; mesure: string; unite: Unite; niveaux: Partial<Record<Niveau, Seuil>>; force?: Seuil; alerte: string; atout?: string; question: string }
export interface ResultatRegle { regle: Regle; valeur: Valeur; niveau: Niveau | 'conforme' | 'non_evalue'; force: boolean; seuil?: Seuil }
export interface Alerte { niveau: Niveau; texte: string; ref?: string; question: string; lien?: string }
export interface Controle { libelle: string; statut: 'ok' | 'ecart' | 'non_applicable'; detail: string; refs?: string[] }

export const GRILLE = grille as unknown as { themes: { id: string; libelle: string }[]; indicateurs: Indicateur[]; chiffres_cles: string[]; sections: Record<string, string[]> };
export const REGLES = reglesAvis.regles as unknown as Regle[];
const INDICATEURS = new Map(GRILLE.indicateurs.map(i => [i.id, i]));
const POSTES = new Map(postes.postes.map(p => [p.id, p]));
export const NIVEAUX: Niveau[] = ['redhibitoire', 'majeur', 'vigilance'];
export const AVIS_LIBELLE: Record<Avis, string> = { favorable: 'Favorable', reserve: 'Réservé', defavorable: 'Défavorable', non_propose: 'Non proposé' };
export const LIBELLE_NIVEAU: Record<Niveau, string> = { redhibitoire: 'Rédhibitoire', majeur: 'Majeur', vigilance: 'Vigilance' };

export class Analyse {
  readonly exercices: number[];
  readonly echelle: Echelle;
  private readonly montants = new Map<string, Montant>();
  private readonly cache = new Map<string, Valeur>();

  constructor(readonly dossier: Dossier, readonly corrections: Corrections = {}) {
    this.exercices = dossier.clotures.map(c => Number(c.slice(0, 4)));
    for (const m of dossier.montants) this.montants.set(m.id, m);
    this.echelle = echellePour(this.valeur('ca', this.dernier).valeur);
  }

  get dernier() { return this.exercices[this.exercices.length - 1]; }

  libelle(id: string): string { return INDICATEURS.get(id)?.libelle ?? POSTES.get(id)?.libelle ?? id; }

  /** Référence texte « ebe_2025 » ou « evol_ebe_2025 » (évolution sur un an) vers une valeur. */
  resoudre(ref: string): Valeur | null {
    const m = /^(evol_)?([a-z_]+)_(\d{4})$/.exec(ref);
    if (!m || !(INDICATEURS.has(m[2]) || POSTES.has(m[2])) || !this.exercices.includes(Number(m[3]))) return null;
    return m[1] ? this.variation(m[2], Number(m[3])) : this.valeur(m[2], Number(m[3]));
  }

  variation(id: string, ex: number): Valeur {
    return this.calculer(`${id} / ${id}[-1] - 1`, ex, `evol_${id}`, `Évolution sur un an : ${this.libelle(id)}`, 'pct');
  }

  valeur(id: string, ex: number): Valeur {
    const ref = `${id}_${ex}`, connu = this.cache.get(ref);
    if (connu) return connu;
    const ind = INDICATEURS.get(id), montant = this.montants.get(ref);
    let v: Valeur;
    if (montant && (montant.valeur !== null || montant.source.type === 'structure' || !ind?.formule || this.corrections[ref] !== undefined)) {
      const corrige = this.corrections[ref];
      const modifie = corrige !== undefined;
      v = {
        ref, id, exercice: ex, libelle: this.libelle(id), unite: ind?.unite ?? 'montant', montant, note: ind?.note, modifie,
        valeur: modifie ? corrige : montant.valeur, origine: modifie ? montant.valeur : undefined,
        statut: modifie ? 'ok' : montant.statut === 'indisponible' ? 'indisponible' : montant.statut, raison: modifie ? undefined : montant.raison,
      };
    } else if (ind?.formule) {
      v = this.calculer(ind.formule, ex, id, ind.libelle, ind.unite, ind.note);
    } else {
      const raison = this.exercices.includes(ex) ? 'Donnée absente de la source utilisée.' : `Exercice ${ex} hors de la période collectée.`;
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
      return { ...base, statut, valeur: null, raison: manque.v.exercice < this.exercices[0] ? `L'exercice ${manque.v.exercice} n'est pas collecté.` : `Il manque : ${nomme(manque.n)}. ${manque.v.raison ?? ''}`.trim() };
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
      return { ...base, statut, valeur, pose: `${pose} = ${formater(valeur, unite, this.echelle, true)}`, raison: statut === 'a_revoir' ? 'Une composante est à revoir.' : undefined };
    } catch (e) {
      if (!(e instanceof NonSignificatif)) throw e;
      const den = ecrire(e.denominateur, nomme);
      return { ...base, statut: 'non_significatif', valeur: null, pose, raison: `Le dénominateur (${den}) est ${e.valeur === 0 ? 'nul' : 'négatif'} : le ratio donnerait un nombre trompeur.` };
    }
  }

  // ---------------------------------------------------------------- avis

  regles(): ResultatRegle[] {
    const ex = this.dernier;
    return REGLES.map(regle => {
      const simple = /^[a-z_]+$/.test(regle.mesure);
      const valeur = simple ? this.valeur(regle.mesure, ex) : this.calculer(regle.mesure, ex, `regle_${regle.id}`, regle.libelle, regle.unite);
      if (valeur.valeur === null) return { regle, valeur, niveau: 'non_evalue' as const, force: false };
      const atteint = (s?: Seuil) => !!s && (s[0] === '<' ? valeur.valeur! < s[1] : valeur.valeur! > s[1]);
      const niveau = NIVEAUX.find(n => atteint(regle.niveaux[n]));
      return { regle, valeur, niveau: niveau ?? 'conforme' as const, force: !niveau && atteint(regle.force), seuil: niveau ? regle.niveaux[niveau] : undefined };
    });
  }

  alertes(): Alerte[] {
    const res: Alerte[] = [];
    for (const r of this.regles()) {
      if (r.niveau === 'conforme' || r.niveau === 'non_evalue') continue;
      res.push({ niveau: r.niveau, texte: r.regle.alerte, ref: this.refDe(r), question: r.regle.question });
    }
    const remboursement = this.valeur('dette_caf', this.dernier);
    if (remboursement.montant?.statut === 'non_significatif') res.push({ niveau: 'majeur', texte: regle('caf_positive').alerte, ref: remboursement.ref, question: regle('caf_positive').question });
    // Une perte sur deux exercices contient déjà la perte de l'exercice.
    const filtrees = res.some(a => a.texte === regle('pertes').alerte) ? res.filter(a => a.texte !== regle('resultat').alerte) : res;
    const pc = reglesAvis.procedure_collective;
    const limite = new Date(this.dossier.collecte); limite.setMonth(limite.getMonth() - pc.mois);
    const recente = this.dossier.procedures.find(p => new Date(p.date) >= limite);
    if (recente) filtrees.push({ niveau: pc.niveau as Niveau, texte: pc.alerte, question: pc.question, lien: recente.url });
    return filtrees.sort((a, b) => NIVEAUX.indexOf(a.niveau) - NIVEAUX.indexOf(b.niveau));
  }

  private refDe(r: ResultatRegle): string {
    return r.regle.mesure.startsWith('ebe /') ? `evol_ebe_${this.dernier}` : r.regle.id === 'pertes' ? `res_net_${this.dernier}` : r.valeur.ref;
  }

  forces(): { texte: string; ref: string }[] {
    return this.regles().filter(r => r.force && r.regle.atout).map(r => ({ texte: r.regle.atout!, ref: r.valeur.ref }));
  }

  /** Raisons de ne pas proposer d'avis. Liste vide = avis possible. */
  motifsSansAvis(): string[] {
    const res = reglesAvis.indispensables.filter(id => this.valeur(id, this.dernier).valeur === null).map(id => `${this.libelle(id)} : donnée non disponible`);
    const limite = new Date(this.dossier.collecte); limite.setMonth(limite.getMonth() - reglesAvis.anciennete_max_mois);
    if (new Date(this.dossier.clotures.at(-1)!) < limite) res.push('Comptes trop anciens');
    return res;
  }

  avis(): Avis {
    if (this.motifsSansAvis().length) return 'non_propose';
    const n: Record<string, number> = { redhibitoire: 0, majeur: 0, vigilance: 0 };
    for (const a of this.alertes()) n[a.niveau]++;
    const atteint = (seuils: Record<string, number>) => Object.entries(seuils).some(([k, v]) => n[k] >= v);
    return atteint(reglesAvis.combinaison.defavorable) ? 'defavorable' : atteint(reglesAvis.combinaison.reserve) ? 'reserve' : 'favorable';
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
      if (a !== null && p !== null) res.push({ libelle: `Total actif = total passif, ${ex}`, statut: a === p ? 'ok' : 'ecart', detail: a === p ? m(a) : `Écart de ${m(a - p)}`, refs: [`total_actif_${ex}`, `total_passif_${ex}`] });
      const nc = brut('actif_nc', ex), c = brut('actif_c', ex);
      if (a !== null && nc !== null && c !== null) {
        const ecart = a - nc - c;
        const ok = proche(nc + c, a);
        res.push({ libelle: `Actif courant + non courant = total actif, ${ex}`, statut: ok ? 'ok' : 'ecart', detail: ok ? m(a) : `${m(ecart)} hors de ces deux sous-totaux, en général des actifs destinés à être cédés`, refs: [`actif_nc_${ex}`, `actif_c_${ex}`] });
      }
    }
    const recoupes = this.dossier.montants.filter(x => x.publie_avant && x.valeur !== null);
    if (recoupes.length) {
      const retraites = recoupes.filter(x => !proche(x.publie_avant!.valeur, x.valeur!));
      res.push({
        libelle: `Exercice ${recoupes[0].exercice} : même montant dans les deux documents`, statut: retraites.length ? 'ecart' : 'ok',
        detail: retraites.length ? `${retraites.length} poste(s) retraité(s) dans le document le plus récent, qui fait foi : ${retraites.map(x => `${this.libelle(x.poste).toLowerCase()} (${m(x.publie_avant!.valeur)} → ${m(x.valeur!)})`).join(', ')}` : `${recoupes.length} postes identiques`,
        refs: retraites.map(x => x.id),
      });
    }
    if (!this.dossier.direct) for (const [an, f] of Object.entries(this.dossier.identite.finances)) {
      const ex = Number(an);
      for (const [cle, poste, nom] of [['ca', 'ca', "Chiffre d'affaires"], ['resultat_net', 'res_net', 'Résultat net']] as const) {
        const reg = f[cle], ici = brut(poste, ex), avant = this.montants.get(`${poste}_${ex}`)?.publie_avant?.valeur;
        if (reg === undefined || ici === null) continue;
        const ok = proche(ici, reg) || (avant !== undefined && proche(avant, reg));
        res.push({ libelle: `${nom} ${ex} = montant du registre des entreprises`, statut: ok ? 'ok' : 'ecart', detail: ok ? `${m(reg)}, source indépendante` : `Registre : ${m(reg)} ; document : ${m(ici)}`, refs: [`${poste}_${ex}`] });
      }
    }
    const connus = this.dossier.montants.filter(x => x.valeur !== null && x.lignes.length), vus = connus.filter(x => x.statut === 'ok');
    if (connus.length) res.push({ libelle: 'Montants retrouvés et relus dans le document', statut: vus.length === connus.length ? 'ok' : 'ecart', detail: `${vus.length} sur ${connus.length}` });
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
        const f = INDICATEURS.get(n.id)?.formule;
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
    return dens.length ? `IF(MIN(${dens.join(',')})<=0,"non significatif",${rendre(arbre)})` : rendre(arbre);
  }
}

export const regle = (id: string) => REGLES.find(r => r.id === id)!;
export const seuilTexte = (s: Seuil, unite: Unite) =>
  `${s[0] === '<' ? 'inférieur à' : 'supérieur à'} ${unite === 'montant' ? nombre(s[1], 0) : unite === 'pct' ? nombre(s[1] * 100, 0) + '\u00a0%' : unite === 'annees' ? nombre(s[1], 0) + '\u00a0ans' : nombre(s[1], 1) + 'x'}`;
