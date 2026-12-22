import { useState } from 'react';
import { lire, t, type Texte } from '../engine/langue';
import type { Identite } from '../engine/types';
import { chercher, lireSaisie } from '../live/direct';
import { aller } from './App';
import { secteur } from './composants';
import { EXEMPLE, lancer, messageDe } from './etat';

export function Lancement() {
  const [texte, setTexte] = useState(''), [erreur, setErreur] = useState<Texte>(''), [resultats, setResultats] = useState<Identite[] | null>(null), [attente, setAttente] = useState(false);
  const partir = (d: { siren: string; nom?: string }[]) => { void lancer(d); aller('suivi'); };
  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault(); setErreur(''); setResultats(null);
    if (!texte.trim()) return setErreur({ fr: 'Saisissez un SIREN ou un nom de société.', en: 'Enter a SIREN or a company name.' });
    const s = lireSaisie(texte);
    if (s) {
      if (s.invalides.length) return setErreur({ fr: `SIREN non valide : ${s.invalides.join(', ')}. Un SIREN compte neuf chiffres, dont une clé de contrôle.`, en: `Invalid SIREN: ${s.invalides.join(', ')}. A SIREN has nine digits, including a check digit.` });
      if (!s.sirens.length) return setErreur({ fr: 'Aucun SIREN reconnu. Un SIREN compte neuf chiffres.', en: 'No SIREN recognised. A SIREN has nine digits.' });
      if (s.sirens.length > 10) return setErreur({ fr: `${s.sirens.length} SIREN saisis, le maximum est de 10 par lancement.`, en: `${s.sirens.length} SIRENs entered, the maximum is 10 per run.` });
      return partir(s.sirens.map(siren => ({ siren })));
    }
    setAttente(true);
    try { const r = await chercher(texte.trim()); setResultats(r); if (!r.length) setErreur({ fr: 'Aucune société trouvée à ce nom.', en: 'No company found with this name.' }); } catch (x) { setErreur(messageDe(x)); }
    setAttente(false);
  };
  return <div className="lancement">
    <h1>{t('Une analyse crédit dont chaque chiffre mène à sa source', 'Credit analysis where every figure leads to its source')}</h1>
    <p className="chapeau">{t("Saisissez une société française non financière. Vous obtenez un mémo de crédit en dix parties, en français ou en anglais, avec une proposition d'avis à valider.", 'Enter a French non-financial company. You get a ten-section credit memo, in French or English, with a proposed opinion to validate.')}</p>
    <form onSubmit={soumettre}>
      <label htmlFor="saisie">{t('SIREN ou nom de société', 'SIREN (French company number) or company name')}</label>
      <textarea id="saisie" rows={3} value={texte} onChange={e => setTexte(e.target.value)} aria-describedby="aide" aria-invalid={!!erreur} spellCheck={false}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form!.requestSubmit(); } }} />
      <p id="aide" className="note">{t("Jusqu'à 10 SIREN collés ensemble, séparés par un espace, une virgule ou un retour à la ligne.", 'Up to 10 SIRENs pasted together, separated by a space, a comma or a line break.')}</p>
      {erreur && <p className="erreur" role="alert">{lire(erreur)}</p>}
      <div className="rang"><button className="bouton principal" type="submit" disabled={attente}>{attente ? t('Recherche…', 'Searching…') : t("Lancer l'analyse", 'Start analysis')}</button>
        <button className="bouton" type="button" onClick={() => partir(EXEMPLE)}>{t("Ouvrir le portefeuille d'exemple", 'Open sample portfolio')}</button></div>
    </form>
    {resultats && resultats.length > 0 && <section aria-label={t('Sociétés trouvées', 'Companies found')}><h2>{t('Choisissez la société', 'Choose the company')}</h2><ul className="resultats">{resultats.map(r => <li key={r.siren}><button type="button" onClick={() => partir([{ siren: r.siren, nom: r.denomination }])}><strong>{r.denomination}</strong><span>{r.siren} · {secteur(r.naf) || t('secteur inconnu', 'unknown sector')}{r.active ? '' : t(' · société cessée', ' · ceased')}</span></button></li>)}</ul></section>}
    <section><h2>{t('Exemples prêts à lire', 'Ready-to-read examples')}</h2><ul className="exemples">{EXEMPLE.map(e => <li key={e.slug}><a href={`#/fiche/${e.slug}`}>{e.nom}</a></li>)}</ul></section>
    <section className="deux"><div><h2>{t("Portefeuille d'exemple", 'Sample portfolio')}</h2><p>{t("Dix groupes cotés, trois exercices chacun. Montants, échéances de la dette, covenants et faits marquants viennent des documents officiels déposés auprès de l'AMF : un clic affiche la page avec le passage surligné.", 'Ten listed groups, three years each. Amounts, debt maturities, covenants and key facts come from official AMF filings: one click shows the page with the passage highlighted.')}</p></div>
      <div><h2>{t('Autre SIREN', 'Any other SIREN')}</h2><p>{t("L'analyse utilise les ratios publics issus des comptes déposés. Un clic affiche le champ et les codes de liasse. Le bilan détaillé n'y figure pas : le levier est alors « non disponible ».", 'The analysis uses public ratios from filed accounts. One click shows the field and tax return codes. The detailed balance sheet is not included, so leverage is shown as "not available".')}</p></div></section>
  </div>;
}
