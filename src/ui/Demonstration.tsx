import { useEffect, useMemo, useState } from 'react';
import { Analyse } from '../engine/analyse';
import { lisible } from '../engine/format';
import { t } from '../engine/langue';
import { Chiffre, FilContexte } from './composants';
import { charger, useEtat } from './etat';
import { Extrait } from './Panneau';

/** Démonstration sur un vrai dossier : trois chiffres du mémo d'Elior, et la page dont ils viennent. */
export function Demonstration() {
  const { dossiers, langue } = useEtat(), d = dossiers.elior, [ref, setRef] = useState('');
  useEffect(() => { charger('elior').catch(() => { /* la page reste utilisable sans l'exemple */ }); }, []);
  const a = useMemo(() => d && new Analyse(d), [d, langue]);
  if (!a) return <div className="demo" aria-hidden="true" />;
  const N = a.dernier, choisi = ref || `ca_${N}`, m = a.resoudre(choisi)!.montant!, doc = d.documents.find(x => x.id === m.source.document)!, page = m.lignes[0].page!, ls = m.lignes.filter(l => l.page === page);
  const c = (id: string) => <Chiffre refe={`${id}_${N}`} complet />;
  return <FilContexte.Provider value={{ a, cle: d.slug, ouvrir: setRef, actif: choisi, renvoi: () => 0 }}><div className="demo">
    <p className="demo-phrase">{t("Elior réalise un chiffre d'affaires de", 'Elior generated revenue of')} {c('ca')} {t('et un résultat net de', 'and net profit of')} {c('res_net')}{t('. Sa trésorerie atteint', '. Its cash stands at')} {c('tresorerie')}.</p>
    <Extrait key={page} doc={doc} page={page} rects={ls.map(l => l.rect!)} decrit={ls.map(l => l.texte).join(' ; ')} dossier={d.slug} />
    <p className="note">{lisible(doc.titre)}. {t('Cliquez sur un des chiffres : la page suit.', 'Click any of the figures: the page follows.')}</p></div></FilContexte.Provider>;
}
