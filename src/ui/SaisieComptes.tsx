import { useState } from 'react';
import { nombre, symbole } from '../engine/format';
import { t } from '../engine/langue';
import { useFil } from './composants';
import { ajouterExercice, corriger, useEtat } from './etat';
import { lireSaisi, uniteSaisie } from './Panneau';

/** Complète les comptes que les données ouvertes ne donnent pas. Un champ laissé vide garde la valeur de la source. */
export function SaisieComptes({ fermer }: { fermer: () => void }) {
  const { a, cle } = useFil(), { corrections, ajouts } = useEtat(), siennes = corrections[cle] ?? {};
  const exercices = a.exercices.slice(-2), ids = a.metier.saisie, [erreur, setErreur] = useState<string[]>([]);
  const unite = (id: string) => uniteSaisie(a.valeur(id, a.dernier).unite, a.echelle);
  const ecrit = (id: string, v: number) => String(+(v / unite(id).facteur).toFixed(4)).replace('.', t(',', '.'));
  const [textes, setTextes] = useState<Record<string, string>>(() => Object.fromEntries(ids.flatMap(id => a.exercices.map(ex => `${id}_${ex}`).filter(r => siennes[r] !== undefined).map(r => [r, ecrit(id, siennes[r])]))));
  const plus = ajouts[cle] ?? 0, suivant = a.dernier + 1;
  const envoyer = (e: React.FormEvent) => {
    e.preventDefault();
    const valeurs: Record<string, number | null> = {}, fautes: string[] = [];
    for (const id of ids) for (const ex of exercices) {
      const ref = `${id}_${ex}`, s = (textes[ref] ?? '').trim();
      if (!s) { if (siennes[ref] !== undefined) valeurs[ref] = null; continue; }
      const n = lireSaisi(s);
      if (n === null) fautes.push(ref); else if (textes[ref] !== undefined && !(siennes[ref] !== undefined && ecrit(id, siennes[ref]) === s)) valeurs[ref] = n * unite(id).facteur;
    }
    if (fautes.length) return setErreur(fautes);
    corriger(cle, valeurs); fermer();
  };
  return <form className="operation comptes" onSubmit={envoyer}>
    <h3>{t('Compléter les comptes', 'Complete the accounts')}</h3>
    <p className="note">{t("Recopiez les montants de la liasse fiscale. Les ratios se calculent à mesure ; une ligne laissée vide reste « non disponible ». La saisie ne quitte pas ce navigateur.", 'Copy the amounts from the tax accounts. Ratios are calculated as data allows; a row left empty stays "not available". Your input does not leave this browser.')}</p>
    <div className="defile"><table className="montants"><thead><tr><th scope="col">{t('Montants en', 'Amounts in')} {symbole(a.echelle)}</th>{exercices.map(ex => <th key={ex} scope="col">{ex}</th>)}</tr></thead>
      <tbody>{ids.map(id => { const u = a.valeur(id, a.dernier).unite; return <tr key={id}><th scope="row">{a.libelle(id)}{u !== 'montant' && unite(id).suffixe && <span className="note">, {unite(id).suffixe}</span>}</th>{exercices.map(ex => {
        const ref = `${id}_${ex}`, v = a.valeur(id, ex), source = siennes[ref] === undefined ? v.valeur : v.origine ?? null;
        return <td key={ex}><input inputMode="decimal" autoComplete="off" aria-label={`${a.libelle(id)}, ${ex}`} aria-invalid={erreur.includes(ref)} value={textes[ref] ?? ''} placeholder={source == null ? '' : nombre(source / unite(id).facteur, u === 'montant' ? a.echelle.decimales : 1)} onChange={x => setTextes({ ...textes, [ref]: x.target.value })} /></td>; })}</tr>; })}</tbody></table></div>
    {erreur.length > 0 && <p className="erreur" role="alert">{t('Certaines cases ne contiennent pas un nombre lisible, par exemple 1 234,5.', 'Some cells do not contain a readable number, for example 1,234.5.')}</p>}
    <div className="rang"><button type="submit" className="bouton principal">{t('Recalculer la fiche', 'Recalculate the memo')}</button><button type="button" className="lien" onClick={fermer}>{t('Annuler', 'Cancel')}</button>
      {suivant <= new Date().getFullYear() && <button type="button" className="lien" onClick={() => ajouterExercice(cle, plus + 1)}>{t(`Ajouter l'exercice ${suivant}`, `Add year ${suivant}`)}</button>}
      {plus > 0 && <button type="button" className="lien" onClick={() => ajouterExercice(cle, plus - 1)}>{t(`Retirer l'exercice ${a.dernier}`, `Remove year ${a.dernier}`)}</button>}</div>
  </form>;
}
