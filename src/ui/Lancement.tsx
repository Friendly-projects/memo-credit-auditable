import { useState, type FormEvent } from 'react';
import { champ, lire, t, type Texte } from '../engine/langue';
import { METIERS } from '../engine/metiers';
import { EXEMPLES_PROJET } from '../engine/projets';
import type { Identite, Projet } from '../engine/types';
import { chercher, lireSaisie } from '../live/direct';
import { aller } from './App';
import { secteur } from './composants';
import { EXEMPLE, lancer, messageDe } from './etat';
import { brouillonDe, ErreurSaisie, lireProjet, SaisieProjet } from './SaisieProjet';

/** Première page : une société, un projet facultatif, ou un exemple prêt à lire. */
export function Lancement() {
  const [texte, setTexte] = useState(''), [erreur, setErreur] = useState<Texte>(''), [attente, setAttente] = useState(false), [resultats, setResultats] = useState<Identite[] | null>(null);
  const [avecProjet, setAvecProjet] = useState(false), [b, setB] = useState(() => brouillonDe(null)), [faute, setFaute] = useState<ReturnType<typeof lireProjet> | null>(null);
  const partir = (x: { siren: string; nom?: string }[], projet: Projet | null) => { void lancer(x, projet); aller('suivi'); };
  /** Projet saisi, ou null s'il n'y en a pas. « undefined » : la saisie est à corriger. */
  const projetLu = (): Projet | null | undefined => {
    if (!avecProjet) return null;
    const r = b.type ? lireProjet(b) : { projet: null, erreur: { fr: 'Choisissez un type de projet, ou retirez le projet.', en: 'Choose a type of project, or remove the project.' } };
    setFaute(r.erreur ? r : null);
    return r.erreur ? undefined : r.projet;
  };
  const soumettre = async (e: FormEvent) => {
    e.preventDefault(); setErreur(''); setResultats(null);
    const projet = projetLu();
    if (!texte.trim()) return setErreur({ fr: 'Saisissez un SIREN ou un nom de société.', en: 'Enter a SIREN or a company name.' });
    const s = lireSaisie(texte);
    if (s?.invalides.length) return setErreur({ fr: `SIREN non valide : ${s.invalides.join(', ')}. Un SIREN compte neuf chiffres, dont une clé de contrôle.`, en: `Invalid SIREN: ${s.invalides.join(', ')}. A SIREN has nine digits, including a check digit.` });
    if (s && !s.sirens.length) return setErreur({ fr: 'Aucun SIREN reconnu. Un SIREN compte neuf chiffres.', en: 'No SIREN recognised. A SIREN has nine digits.' });
    if (s && s.sirens.length > 10) return setErreur({ fr: `${s.sirens.length} SIREN saisis, le maximum est de 10 par lancement.`, en: `${s.sirens.length} SIRENs entered, the maximum is 10 per run.` });
    if (s && s.sirens.length > 1 && avecProjet) return setErreur({ fr: 'Un projet concerne une seule société. Gardez un seul SIREN, ou retirez le projet.', en: 'A project concerns a single company. Keep one SIREN, or remove the project.' });
    if (projet === undefined) return;
    if (s) return partir(s.sirens.map(siren => ({ siren })), projet);
    setAttente(true);
    try { const r = await chercher(texte.trim()); setResultats(r); if (!r.length) setErreur({ fr: 'Aucune société trouvée à ce nom.', en: 'No company found with this name.' }); } catch (x) { setErreur(messageDe(x)); }
    setAttente(false);
  };
  const choisir = (r: Identite) => { const p = projetLu(); if (p !== undefined) partir([{ siren: r.siren, nom: r.denomination }], p); };
  return <div className="accueil">
    <div className="ouverture"><div className="ouverture-corps"><h1>{t("L'analyse financière d'une société et de son projet, prête à relire", 'A financial analysis of a company and its project, ready to review')}</h1>
      <p className="chapeau">{t("Saisissez un SIREN, ajoutez si besoin le projet à financer. Vous obtenez une première version de mémo de crédit, modifiable, où chaque chiffre mène à sa source.", 'Enter a SIREN and, if needed, the project to be financed. You get a first draft of a credit memo, editable, where every figure leads to its source.')}</p></div></div>
    <div className="depart">
      <section className="carte" aria-labelledby="t-societe"><h2 id="t-societe">{t('Analyser une société', 'Analyse a company')}</h2>
        <form onSubmit={soumettre} noValidate>
          <label htmlFor="saisie">{t('SIREN ou nom de la société', 'SIREN (French company number) or company name')}</label>
          <input id="saisie" value={texte} onChange={e => setTexte(e.target.value)} autoComplete="off" spellCheck={false} aria-describedby="aide" aria-invalid={!!erreur} placeholder={t('Ex. 339 159 402', 'E.g. 339 159 402')} />
          <p id="aide" className="note">{t('Banque, assurance, immobilier ou autre : la grille suit l\u2019activité.', 'Bank, insurance, property or other: the grid follows the line of business.')}</p>
          <ErreurSaisie texte={erreur || undefined} />
          <div className="bloc-projet"><div className="bloc-projet-tete"><strong>{t('Projet à financer', 'Project to be financed')} <span className="note">{t('(facultatif)', '(optional)')}</span></strong>
            <button type="button" className="lien" aria-expanded={avecProjet} onClick={() => { setAvecProjet(!avecProjet); setFaute(null); }}>{avecProjet ? t('Retirer le projet', 'Remove the project') : t('Ajouter un projet', 'Add a project')}</button></div>
            {avecProjet ? <><SaisieProjet b={b} changer={x => { setB(x); setFaute(null); }} fautifs={faute?.champs} /><ErreurSaisie texte={faute?.erreur} /></>
              : <p className="note">{t("LBO, acquisition, investissement, immobilier, trésorerie… L'analyse se concentre alors sur ce que le comité demandera.", 'LBO, acquisition, investment, property, working capital… The analysis then focuses on what the committee will ask.')}</p>}</div>
          <button className="bouton principal grand-bouton" type="submit" disabled={attente}>{attente ? t('Recherche…', 'Searching…') : t("Lancer l'analyse", 'Start analysis')}</button>
          <p className="note">{t('Le projet et ses montants restent dans votre navigateur. Seul le SIREN ou le nom est envoyé aux registres publics.', 'The project and its amounts stay in your browser. Only the SIREN or name is sent to public registries.')}</p>
        </form>
        {resultats && resultats.length > 0 && <section aria-label={t('Sociétés trouvées', 'Companies found')}><h3>{t('Choisissez la société', 'Choose the company')}</h3><ul className="resultats">{resultats.map(r => <li key={r.siren}><button type="button" onClick={() => choisir(r)}><strong>{r.denomination}</strong><span>{r.siren} · {secteur(r.naf) || t('secteur inconnu', 'unknown sector')}{r.active ? '' : t(' · société cessée', ' · ceased')}</span></button></li>)}</ul></section>}
      </section>
      <section className="carte" aria-labelledby="t-exemples"><h2 id="t-exemples">{t('Ou ouvrir un exemple', 'Or open an example')}</h2>
        {EXEMPLES_PROJET.map(x => <a key={x.cle} className="exemple-projet" href={`#/fiche/${x.cle}`}><span className="etiquette">{t('Avec un projet', 'With a project')}</span><strong>{lire(x.titre)}</strong><span>{lire(x.resume)}. {t('Projet fictif, comptes réels.', 'Fictitious project, real accounts.')}</span></a>)}
        {METIERS.map(m => { const l = EXEMPLE.filter(e => e.metier === m.id); return { m, l }; }).filter(x => x.l.length).sort((x, y) => x.l.length - y.l.length || x.l[0].ordre - y.l[0].ordre).map(({ m, l }) => <div key={m.id} className="exemples-metier"><h3>{champ(m, 'libelle')}</h3><ul>{l.map(e => <li key={e.slug}><a href={`#/fiche/${e.slug}`}><strong>{e.nom}</strong><span>{lire(e.secteur)}</span></a></li>)}</ul></div>)}
        <p className="note">{t('Groupes cotés, trois exercices, documents officiels déposés auprès de l\u2019AMF.', 'Listed groups, three years, official AMF filings.')} <a href="#/portefeuille">{t('Les comparer', 'Compare them')}</a></p>
      </section>
    </div>
    <p className="vers-methode"><a href="#/methode">{t('Comment ça marche', 'How it works')}</a><span>{t("D'où viennent les chiffres, comment ils sont vérifiés, ce que l'outil ne fait pas.", 'Where the figures come from, how they are checked, what the tool does not do.')}</span></p>
  </div>;
}
