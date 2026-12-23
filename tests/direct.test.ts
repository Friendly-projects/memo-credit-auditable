import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { Analyse } from '../src/engine/analyse';
import { rediger } from '../src/engine/redaction';
import { champ, fixerLangue } from '../src/engine/langue';
import { memeSens, metier, METIERS, metierPourNaf, societeDeTete } from '../src/engine/metiers';
import { secteurDe } from '../src/engine/secteurs';
import type { Dossier } from '../src/engine/types';
import { verifier } from '../src/engine/verificateur';
import { choisirLignes, citee, dossierVide, lireSaisie, sirenValide, versMontants } from '../src/live/direct';

// Réponses réelles de data.economie.gouv.fr, enregistrées le 22/12/2026.
const danone = JSON.parse(readFileSync('tests/fixtures/ratios-danone.json', 'utf8')).results;
const simplifies = JSON.parse(readFileSync('tests/fixtures/ratios-simplifies.json', 'utf8')).results;
const dossier = (lignes: any[]): Dossier => ({
  version: 3, metier: 'entreprise', slug: 'x', nom: 'Société test', siren: '000000000', referentiel: '', perimetre: 'social', collecte: '2026-12-22', clotures: lignes.map(l => l.date_cloture_exercice), procedures: [], documents: [], direct: true, montants: versMontants(lignes),
  identite: { siren: '000000000', denomination: '', naf: null, categorie: null, creation: null, active: true, adresse: null, dirigeants: [], finances: {}, source: '' },
});

test('saisie : SIREN seuls, collés, erronés, ou nom', () => {
  expect(sirenValide('552032534')).toBe(true); expect(sirenValide('552032535')).toBe(false);
  expect(lireSaisie('552 032 534\n632012100, 421259615')!.sirens).toEqual(['552032534', '632012100', '421259615']);
  expect(lireSaisie('552032534 632012100')!.sirens).toHaveLength(2);
  expect(lireSaisie('123456789')!.invalides).toEqual(['123456789']);
  expect(lireSaisie('Danone')).toBeNull();
});
test('Danone : une seule nature de comptes, exercices distincts', () => {
  const l = choisirLignes(danone);
  expect(new Set(l.map(x => x.type_bilan))).toEqual(new Set(['K']));
  expect(new Set(l.map(x => x.date_cloture_exercice)).size).toBe(l.length);
});
test("comptes consolidés : l'« ebe » de la source est écarté et la lecture est dite partielle", () => {
  const a = new Analyse(dossier(choisirLignes(danone)));
  expect(a.valeur('ebe', a.dernier).raison).toContain('consolidés'); expect(a.valeur('marge_ebe', a.dernier).valeur).toBeNull();
  expect(a.lacunes().length).toBeGreaterThan(0);
  expect(a.profil().find(x => x.id === 'rentabilite')!.niveau).toBe('non_evalue');
});
// Lignes synthétiques reproduisant des défauts observés dans la source.
const ligne = (an: number, x: object = {}) => ({ date_cloture_exercice: `${an}-12-31`, type_bilan: 'C', confidentiality: 'Public', chiffre_d_affaires: 1e6 + an, ebe: 1e5 + an, ebit: 8e4 + an, resultat_net: 5e4 + an, autonomie_financiere: 40, taux_d_endettement: 50, capacite_de_remboursement: 2, ratio_de_liquidite: 150, ...x });
test('une année sautée coupe la série', () => {
  expect(choisirLignes([2019, 2023, 2024].map(a => ligne(a))).map(l => l.date_cloture_exercice.slice(0, 4))).toEqual(['2023', '2024']);
  expect(choisirLignes([2021, 2022, 2023, 2024].map(a => ligne(a)))).toHaveLength(3);
});
test('valeurs douteuses écartées avec leur raison', () => {
  const v = (l: any[]) => new Analyse(dossier(l));
  expect(v([ligne(2025)]).lacunes()).toEqual([]);
  expect(v([ligne(2025, { ebe: 1e6 + 2025 })]).valeur('ebe', 2025).raison).toContain('égal au chiffre');
  expect(v([ligne(2024), ligne(2025, { chiffre_d_affaires: 1e6 + 2024 })]).valeur('ca', 2025).raison).toContain('doublon');
  expect(v([ligne(2025, { resultat_net: 0 })]).valeur('res_net', 2025).valeur).toBeNull();
});
test('CAF négative : ratio non significatif et alerte', () => {
  const a = new Analyse(dossier([ligne(2025, { capacite_de_remboursement: -0.2 })]));
  expect(a.valeur('dette_caf', 2025).statut).toBe('non_significatif'); expect(a.alertes().map(x => x.texte)).toContain('CAF négative');
});
test('comptes trop anciens : la lecture est dite partielle', () => { expect(new Analyse(dossier([ligne(2019)])).lacunes()).toEqual(['Comptes trop anciens']); });
test('un ratio à zéro dans la source est « non disponible », jamais zéro', () => {
  const m = versMontants(choisirLignes(danone)).filter(x => x.source.brut === '0' && x.unite === 'ratio');
  expect(m.length).toBeGreaterThan(0); for (const x of m) { expect(x.valeur).toBeNull(); expect(x.raison).toBeTruthy(); }
});
test("bilan simplifié : l'autonomie financière, mal définie par la source, est écartée et l'axe n'est pas évalué", () => {
  const a = new Analyse(dossier([simplifies[0]]));
  expect(a.valeur('autonomie', a.dernier).valeur).toBeNull(); expect(a.profil().find(x => x.id === 'bilan')!.niveau).toBe('non_evalue');
});
test('mémos en direct sans nombre orphelin', () => {
  for (const l of [choisirLignes(danone), ...simplifies.map((s: any) => [s])]) { const a = new Analyse(dossier(l)); expect(rediger(a).flatMap(s => verifier(s.paragraphes, a))).toEqual([]); }
});
// Ligne synthétique dont la dette, les capitaux propres et les intérêts se vérifient à la main.
test('montants reconstitués à partir des formules publiées', () => {
  const l = ligne(2025, { chiffre_d_affaires: 10e6, ebe: 1e6, caf_sur_ca: 8, capacite_de_remboursement: 2.5, taux_d_endettement: 50, couverture_des_interets: 5 });
  const a = new Analyse(dossier([l])), v = (id: string) => a.valeur(id, 2025).valeur;
  expect(v('caf')).toBe(800000); expect(v('dette_fin')).toBe(2e6); expect(v('capitaux_propres')).toBe(4e6); expect(v('cout_dette')).toBe(50000);
  expect(a.valeur('dette_fin', 2025).montant!.source.reconstitue).toBeTruthy(); expect(v('levier')).toBeNull();
  const sans = (x: object) => versMontants([{ ...l, ...x }]).map(m => m.poste);
  expect(sans({ caf_sur_ca: -3 })).not.toContain('dette_fin'); expect(sans({ taux_d_endettement: 0 })).not.toContain('capitaux_propres'); expect(sans({ capacite_de_remboursement: 0.01 })).not.toContain('dette_fin'); expect(sans({ type_bilan: 'S' })).not.toContain('dette_fin');
});
test('un projet se mesure sur la dette brute quand la trésorerie est inconnue, puis sur la dette nette une fois saisie', () => {
  const l = ligne(2025, { chiffre_d_affaires: 10e6, ebe: 1e6, caf_sur_ca: 8, capacite_de_remboursement: 2.5 }), projet = { type: 'investissement', objet: '', valeurs: { op_cout: 1e6, op_montant: 1e6, op_duree: 5, op_taux: 0.05 } };
  const a = new Analyse(dossier([l]), {}, projet); expect(a.avantApres().map(x => x[1])).toContain('op_levier_brut'); expect(a.valeur('op_levier_brut', 2025).valeur).toBeCloseTo(3, 6);
  const b = new Analyse(dossier([l]), { tresorerie_2025: 5e5 }, projet); expect(b.avantApres().map(x => x[1])).toContain('op_levier'); expect(b.valeur('op_levier', 2025).valeur).toBeCloseTo(2.5, 6);
});
test('une saisie remplace le ratio repris de la source', () => {
  const d = dossier([ligne(2025)]); expect(new Analyse(d).valeur('autonomie', 2025).valeur).toBeCloseTo(0.4, 6);
  expect(new Analyse(d, { capitaux_propres_2025: 3e5, total_actif_2025: 1e6 }).valeur('autonomie', 2025).valeur).toBeCloseTo(0.3, 6);
});
test("BODACC : une société citée dans l'annonce d'une autre n'est pas visée", () => {
  const p = (...s: string[]) => ({ listepersonnes: JSON.stringify({ personne: s.map(x => ({ numeroImmatriculation: { numeroIdentification: x } })) }) });
  expect(citee(p('111 111 111', '222 222 222'), '222222222')).toBe(true); expect(citee(p('222 222 222', '111 111 111'), '222222222')).toBe(false); expect(citee({ listepersonnes: null }, '222222222')).toBe(false);
});
test("sans comptes publics : deux exercices ouverts, et le chiffre d'affaires du registre jamais pris pour un produit net bancaire", () => {
  const id = { siren: '000000000', denomination: '', naf: null, categorie: null, creation: null, active: true, adresse: null, dirigeants: [], finances: { 2025: { ca: 5e6, resultat_net: 1e5 } }, source: '' } as any;
  expect(dossierVide(id, metier('entreprise'), '2026-12-23')).toMatchObject({ clotures: ['2024-12-31', '2025-12-31'], vide: true, montants: [{ poste: 'ca' }, { poste: 'res_net' }] });
  expect(dossierVide(id, metier('banque'), '2026-12-23').montants).toEqual([]);
});
test("une procédure récente s'affiche avec la nature de la dernière annonce", () => {
  const d = dossier([ligne(2025)]); d.procedures = [{ id: 'a', date: '2026-03-25', nature: 'Jugement mettant fin à la procédure', tribunal: null, url: 'https://exemple.test/' }];
  expect(new Analyse(d).alertes().find(x => x.lien)).toMatchObject({ date: '2026-03-25', nature: 'Jugement mettant fin à la procédure' });
  d.procedures[0].citee = true; expect(new Analyse(d).alertes().some(x => x.lien)).toBe(false);
});
test("grille choisie par l'analyste : reprise des montants, étude du métier choisi, choix dit dans le mémo, dans toutes les combinaisons", () => {
  const lignes = [ligne(2024), ligne(2025)];
  for (const l of ['fr', 'en'] as const) {
    fixerLangue(l);
    for (const m of METIERS) for (const vide of [false, true]) for (const naf of ['64.20Z', '68.20B', '46.73A']) {
      if (metierPourNaf(naf) === m) continue;
      const d: Dossier = { ...dossier(lignes), metier: m.id, metier_choisi: true, vide, montants: vide ? [] : versMontants(lignes, m) }; d.identite = { ...d.identite, naf };
      const s = rediger(new Analyse(d)); expect(s.flatMap(x => verifier(x.paragraphes, new Analyse(d))), `${m.id} ${naf} ${l}`).toEqual([]);
      const limites = s.find(x => x.id === 'limites')!.paragraphes[0]; expect(limites).toContain(champ(m, 'libelle')); expect(limites).toContain(champ(metierPourNaf(naf), 'libelle'));
      if (vide && ['banque', 'assurance'].includes(m.id)) expect(s.flatMap(x => x.paragraphes).join()).not.toMatch(/Aucun compte public|No public accounts/);
      expect(s.flatMap(x => x.paragraphes).some(x => /loyers bruts reprennent|Gross rents are taken/.test(x))).toBe(m.id === 'fonciere' && !vide);
      // Le code NAF est réputé trompeur : l'étude sectorielle suit le métier choisi, ou manque.
      expect(secteurDe(d)?.id ?? null).toBe({ entreprise: null, banque: 'banque', assurance: 'assurance', fonciere: 'foncieres', promotion: 'promotion' }[m.id]);
    }
  }
  fixerLangue('fr');
});
test("changement de grille : seul un montant qui garde son sens est repris", () => {
  const sens = (id: string) => memeSens(metier('entreprise'), metier('fonciere'), id);
  expect(['tresorerie', 'capitaux_propres', 'res_net'].every(sens)).toBe(true); expect(['ca', 'dette_ct', 'stocks', 'patrimoine'].some(sens)).toBe(false);
  expect(['64.20Z', '70.10Z'].every(societeDeTete)).toBe(true); expect(societeDeTete('70.22Z') || societeDeTete(null)).toBe(false);
});
