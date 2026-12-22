import { useEffect, useMemo, useState } from 'react';
import { Analyse } from '../engine/analyse';
import { lisible } from '../engine/format';
import { lire, t, type Texte } from '../engine/langue';
import type { Identite } from '../engine/types';
import { chercher, lireSaisie } from '../live/direct';
import { aller } from './App';
import { Chiffre, FilContexte, secteur } from './composants';
import { charger, EXEMPLE, lancer, messageDe, useEtat } from './etat';
import { Extrait } from './Panneau';

/** Démonstration sur un vrai dossier : trois chiffres du mémo d'Elior, et la page dont ils viennent. */
function Demonstration() {
  const { dossiers, langue } = useEtat(), d = dossiers.elior, [ref, setRef] = useState('');
  useEffect(() => { charger('elior').catch(() => { /* la page d'accueil reste utilisable sans l'exemple */ }); }, []);
  const a = useMemo(() => d && new Analyse(d), [d, langue]);
  if (!a) return <div className="demo" aria-hidden="true" />;
  const N = a.dernier, choisi = ref || `ca_${N}`, m = a.resoudre(choisi)!.montant!, doc = d.documents.find(x => x.id === m.source.document)!, page = m.lignes[0].page!, ls = m.lignes.filter(l => l.page === page);
  const c = (id: string) => <Chiffre refe={`${id}_${N}`} complet />;
  return <FilContexte.Provider value={{ a, ouvrir: setRef, actif: choisi, renvoi: () => 0 }}><div className="demo">
    <p className="demo-phrase">{t("Elior réalise un chiffre d'affaires de", 'Elior generated revenue of')} {c('ca')} {t('et un résultat net de', 'and net profit of')} {c('res_net')}{t('. Sa trésorerie atteint', '. Its cash stands at')} {c('tresorerie')}.</p>
    <Extrait key={page} doc={doc} page={page} rects={ls.map(l => l.rect!)} decrit={ls.map(l => l.texte).join(' ; ')} dossier={d.slug} />
    <p className="note">{lisible(doc.titre)}. {t('Cliquez sur un des chiffres : la page suit.', 'Click any of the figures: the page follows.')}</p></div></FilContexte.Provider>;
}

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
  return <div className="accueil">
    <div className="ouverture"><div className="ouverture-corps"><div>
      <h1>{t('Une analyse crédit dont chaque chiffre mène à sa source', 'Credit analysis where every figure leads to its source')}</h1>
      <p className="chapeau">{t("Comptes, ratios, secteur, dette et sensibilité d'une société française non financière, en français ou en anglais.", 'Accounts, ratios, industry, debt and sensitivity of a French non-financial company, in French or English.')}</p>
      <form onSubmit={soumettre}>
        <label htmlFor="saisie">{t('SIREN ou nom de société', 'SIREN (French company number) or company name')}</label>
        <textarea id="saisie" rows={2} value={texte} onChange={e => setTexte(e.target.value)} aria-describedby="aide" aria-invalid={!!erreur} spellCheck={false}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form!.requestSubmit(); } }} />
        <p id="aide" className="note">{t("Jusqu'à 10 SIREN collés ensemble.", 'Up to 10 SIRENs pasted together.')}</p>
        {erreur && <p className="erreur" role="alert">{lire(erreur)}</p>}
        <div className="rang"><button className="bouton accent" type="submit" disabled={attente}>{attente ? t('Recherche…', 'Searching…') : t("Lancer l'analyse", 'Start analysis')}</button>
          <button className="bouton clair" type="button" onClick={() => partir(EXEMPLE)}>{t("Ouvrir le portefeuille d'exemple", 'Open sample portfolio')}</button></div>
      </form>
      {resultats && resultats.length > 0 && <section aria-label={t('Sociétés trouvées', 'Companies found')}><h2>{t('Choisissez la société', 'Choose the company')}</h2><ul className="resultats">{resultats.map(r => <li key={r.siren}><button type="button" onClick={() => partir([{ siren: r.siren, nom: r.denomination }])}><strong>{r.denomination}</strong><span>{r.siren} · {secteur(r.naf) || t('secteur inconnu', 'unknown sector')}{r.active ? '' : t(' · société cessée', ' · ceased')}</span></button></li>)}</ul></section>}
    </div><Demonstration /></div></div>
    <div className="accueil-suite">
      <section><h2>{t('Dix sociétés prêtes à lire', 'Ten companies ready to read')}</h2><ul className="exemples">{EXEMPLE.map(e => <li key={e.slug}><a href={`#/fiche/${e.slug}`}><strong>{e.nom}</strong><span>{lire(e.secteur)}</span></a></li>)}</ul></section>
      <section className="deux"><div><h2>{t("Ce que contient l'exemple", 'What the sample contains')}</h2><p>{t("Dix groupes cotés, trois exercices chacun. Montants, échéances de la dette, covenants et faits marquants viennent des documents officiels déposés auprès de l'AMF. L'analyse sectorielle vient d'études publiques, citées et datées.", 'Ten listed groups, three years each. Amounts, debt maturities, covenants and key facts come from official AMF filings. The industry analysis comes from public studies, cited and dated.')}</p></div>
        <div><h2>{t('Pour un autre SIREN', 'For any other SIREN')}</h2><p>{t("L'analyse utilise les ratios publics issus des comptes déposés. Le bilan détaillé n'y figure pas : le levier est alors « non disponible ».", 'The analysis uses public ratios from filed accounts. The detailed balance sheet is not included, so leverage is shown as "not available".')}</p></div></section>
    </div></div>;
}
