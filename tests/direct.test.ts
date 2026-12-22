import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { Analyse } from '../src/engine/analyse';
import { rediger } from '../src/engine/redaction';
import type { Dossier } from '../src/engine/types';
import { verifier } from '../src/engine/verificateur';
import { choisirLignes, lireSaisie, sirenValide, versMontants } from '../src/live/direct';

// Réponses réelles de data.economie.gouv.fr, enregistrées le 22/12/2026.
const danone = JSON.parse(readFileSync('tests/fixtures/ratios-danone.json', 'utf8')).results;
const simplifies = JSON.parse(readFileSync('tests/fixtures/ratios-simplifies.json', 'utf8')).results;
const dossier = (lignes: any[]): Dossier => ({
  version: 2, slug: 'x', nom: 'Société test', siren: '000000000', referentiel: '', perimetre: 'social', collecte: '2026-12-22', clotures: lignes.map(l => l.date_cloture_exercice), procedures: [], documents: [], direct: true, montants: versMontants(lignes),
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
