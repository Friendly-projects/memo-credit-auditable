import reglesAvis from '../../config/avis.json';
import { GRILLE, NIVEAUX, REGLES, seuilTexte, LIBELLE_NIVEAU } from '../engine/analyse';

export function Methode() {
  return <div className="methode">
    <h1>Comment ça marche</h1>
    <p className="chapeau">Un chiffre n'apparaît dans une fiche que si le code sait dire d'où il vient. S'il manque, la fiche l'écrit et explique pourquoi.</p>
    <h2>Le trajet d'un chiffre</h2>
    <ol className="etapes-methode">
      <li><strong>Collecte.</strong> Pour les sociétés d'exemple, le document d'enregistrement universel est téléchargé depuis info-financiere.gouv.fr, le site officiel. L'identité vient du registre des entreprises, les procédures collectives du BODACC.</li>
      <li><strong>Extraction.</strong> Les sociétés cotées balisent elles-mêmes chaque montant de leurs états financiers. Le code lit ces balises, sans modèle de langage, puis repère la position du chiffre dans la page.</li>
      <li><strong>Contrôles.</strong> Total actif et total passif sont comparés, les montants sont relus dans la page, recoupés avec le document de l'année précédente et, quand il existe, avec le registre.</li>
      <li><strong>Calcul.</strong> Les ratios sont calculés par le code. Si un dénominateur est nul ou négatif, le ratio est « non significatif ».</li>
      <li><strong>Rédaction.</strong> Les commentaires sont composés par des règles écrites à l'avance. Un vérificateur bloque la fiche si un nombre du texte n'est pas relié à une source.</li>
    </ol>
    <h2>Pour les autres SIREN</h2>
    <p>L'analyse se fait en direct dans votre navigateur, à partir des ratios INPI-BCE diffusés par le ministère de l'Économie. Ce jeu de données donne le chiffre d'affaires, l'EBE, les résultats et quelques ratios, mais pas le bilan détaillé. Les comptes confidentiels n'y sont pas.</p>
    <h2>Ce que ce prototype ne fait pas</h2>
    <ul><li>Il n'utilise pas de modèle de langage : les textes sont sobres et ne commentent ni le marché ni la stratégie.</li><li>Il ne lit pas les annexes, les engagements hors bilan ni l'échéancier de la dette.</li><li>Il ne traite pas les banques, les assurances, la promotion immobilière et le transport maritime, qui demandent une autre grille.</li><li>Il n'a pas de comptes utilisateurs. Vos modifications restent dans votre navigateur.</li></ul>
    <h2>D'où vient la proposition d'avis</h2>
    <p>Elle est défavorable avec {reglesAvis.combinaison.defavorable.redhibitoire} signal rédhibitoire ou {reglesAvis.combinaison.defavorable.majeur} majeurs, réservée avec {reglesAvis.combinaison.reserve.majeur} majeur ou {reglesAvis.combinaison.reserve.vigilance} de vigilance, favorable sinon. Ces seuils servent à la démonstration : ils ne tiennent pas compte du secteur et ne remplacent pas une politique de crédit. Ce n'est pas un conseil en investissement.</p>
    <div className="defile" tabIndex={0} role="region" aria-label="Seuils des règles"><table className="montants"><thead><tr><th scope="col">Règle</th>{[...NIVEAUX].reverse().map(n => <th key={n} scope="col">{LIBELLE_NIVEAU[n]}</th>)}</tr></thead><tbody>{REGLES.map(r => <tr key={r.id}><th scope="row">{r.libelle}</th>{[...NIVEAUX].reverse().map(n => <td key={n}>{r.niveaux[n] ? seuilTexte(r.niveaux[n]!, r.unite) : '–'}</td>)}</tr>)}</tbody></table></div>
    <p className="note">S'ajoute une procédure collective publiée au BODACC depuis moins de {reglesAvis.procedure_collective.mois} mois : signal majeur.</p>
    <h2>Sources et licences</h2>
    <ul><li>Documents officiels : info-financiere.gouv.fr (DILA). Les extraits affichés restent la propriété des sociétés émettrices.</li><li>Registre des entreprises : recherche-entreprises.api.gouv.fr.</li><li>Ratios INPI-BCE : data.economie.gouv.fr, Licence Ouverte 2.0.</li><li>Procédures collectives : BODACC (DILA).</li></ul>
    <p className="note">{GRILLE.indicateurs.length} indicateurs, {REGLES.length} règles. Grille, formules et seuils sont dans des fichiers de configuration lisibles.</p>
  </div>;
}
