import { useState } from 'react';
import type { Identite } from '../engine/types';
import { chercher, lireSaisie } from '../live/direct';
import { aller } from './App';
import { secteur } from './composants';
import { EXEMPLE, lancer } from './etat';

export function Lancement() {
  const [texte, setTexte] = useState(''), [erreur, setErreur] = useState(''), [resultats, setResultats] = useState<Identite[] | null>(null), [attente, setAttente] = useState(false);
  const partir = (d: { siren: string; nom?: string }[]) => { void lancer(d); aller('suivi'); };
  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault(); setErreur(''); setResultats(null);
    if (!texte.trim()) return setErreur('Saisissez un SIREN ou un nom de société.');
    const s = lireSaisie(texte);
    if (s) {
      if (s.invalides.length) return setErreur(`SIREN non valide : ${s.invalides.join(', ')}. Un SIREN compte neuf chiffres, dont une clé de contrôle.`);
      if (!s.sirens.length) return setErreur('Aucun SIREN reconnu. Un SIREN compte neuf chiffres.');
      if (s.sirens.length > 10) return setErreur(`${s.sirens.length} SIREN saisis, le maximum est de 10 par lancement.`);
      return partir(s.sirens.map(siren => ({ siren })));
    }
    setAttente(true);
    try { const r = await chercher(texte.trim()); setResultats(r); if (!r.length) setErreur('Aucune société trouvée à ce nom.'); } catch (x) { setErreur(x instanceof Error ? x.message : String(x)); }
    setAttente(false);
  };
  return <div className="lancement">
    <h1>Une analyse crédit dont chaque chiffre mène à sa source</h1>
    <p className="chapeau">Saisissez une société française non financière. Vous obtenez un mémo de crédit en neuf parties, avec une proposition d'avis à valider.</p>
    <form onSubmit={soumettre}>
      <label htmlFor="saisie">SIREN ou nom de société</label>
      <textarea id="saisie" rows={3} value={texte} onChange={e => setTexte(e.target.value)} aria-describedby="aide" aria-invalid={!!erreur} spellCheck={false}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form!.requestSubmit(); } }} />
      <p id="aide" className="note">Jusqu'à 10 SIREN collés ensemble, séparés par un espace, une virgule ou un retour à la ligne.</p>
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      <div className="rang"><button className="bouton principal" type="submit" disabled={attente}>{attente ? 'Recherche…' : "Lancer l'analyse"}</button>
        <button className="bouton" type="button" onClick={() => partir(EXEMPLE)}>Ouvrir le portefeuille d'exemple</button></div>
    </form>
    {resultats && resultats.length > 0 && <section aria-label="Sociétés trouvées"><h2>Choisissez la société</h2><ul className="resultats">{resultats.map(r => <li key={r.siren}><button type="button" onClick={() => partir([{ siren: r.siren, nom: r.denomination }])}><strong>{r.denomination}</strong><span>{r.siren} · {secteur(r.naf) || 'secteur inconnu'}{r.active ? '' : ' · société cessée'}</span></button></li>)}</ul></section>}
    <section className="deux"><div><h2>Portefeuille d'exemple</h2><p>Dix groupes cotés, trois exercices chacun. Les montants sont lus dans les documents officiels déposés auprès de l'AMF : un clic affiche la page avec le chiffre surligné.</p></div>
      <div><h2>Autre SIREN</h2><p>L'analyse utilise les ratios publics issus des comptes déposés. Un clic affiche le champ et les codes de liasse. Le bilan détaillé n'y figure pas : le levier est alors « non disponible ».</p></div></section>
  </div>;
}
