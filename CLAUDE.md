# Règles du projet

## Règles absolues
1. Aucun chiffre sans provenance. À l'écran, un chiffre passe par `<Chiffre>`. Dans un texte, c'est une référence `{{poste_année}}`.
2. Les ratios sont calculés par `src/engine`, jamais par un modèle ni à la main.
3. Aucune donnée inventée. Une donnée absente vaut `null` avec une `raison`. Les données de test synthétiques sont nommées comme telles.
4. Dénominateur nul ou négatif : « non significatif », avec l'explication.
5. Pas d'avis favorable ou défavorable : le profil de crédit décrit la société. Un projet saisi montre un avant et un après, sans verdict. L'avis est un champ vide, rempli par le chargé d'affaires.
6. Aucune donnée confidentielle, aucun secret dans le dépôt : le site est public.

## Trouver la bonne structure
Deux questions, deux dossiers. Lire d'abord leur fiche, puis seulement les fichiers utiles.

| Question | Dossier | Fiche à lire |
| --- | --- | --- |
| Quel type de société ? | `metiers/<entreprise, banque, assurance, fonciere, promotion>/` | `METIER.md` |
| Quel projet à financer ? | `projets/<lbo, acquisition, investissement, immobilier, promotion, refinancement, tresorerie, institution>/` | `PROJET.md` |

- `societes/<slug>/` : une société d'exemple. `societe.json` (identité, métier, secteur, documents, règles de lecture) et `annexes.json` (passages relevés).
- `secteurs/<id>.json` : points tirés des études sectorielles.
- `commun/` : règles valables partout (`signaux.json`), repères S&P et BCE (`reperes.json`), activités hors périmètre, libellés NAF.
- `pipeline/` : collecte, extraction iXBRL, annexes (`annexes.py`), repérage dans la page. Écrit `public/data`. `secteurs.py` relit les fragments cités dans les études.
- `src/engine/` : formules, analyse, rédaction, vérificateur, Excel. Sans dépendance à l'interface. `plume.ts` porte les phrases communes aux métiers et aux projets.
- `src/live/` : analyse d'un SIREN en direct, avec les garde-fous sur la source.
- `src/ui/` : écrans.

Ajouter un métier ou un projet : `metiers/LISEZMOI.md`, `projets/LISEZMOI.md`. Changer une grille ne demande pas de code.

## Avant de livrer
`npm test`, `npm run build`, `python -m pytest tests`, puis un parcours dans le navigateur, en français et en anglais : clic sur un montant, sur un ratio, édition, exports, mobile.
Demander avant d'ajouter une dépendance lourde ou un service payant. Noter tout écart au plan dans `DECISIONS.md`.

## Pièges connus
- Une donnée peut toujours manquer : protéger chaque référence d'un texte par `connu(...)`. Le test « données incomplètes » retire des montants au hasard et le contrôle.
- Un exemple de projet est fictif et doit le dire à l'écran, dans le PDF et dans l'Excel.
- Une fiche avec projet d'exemple a sa propre clé, `slug~exemple` : corrections, textes et avis sont rangés par clé.
- Un SIREN dont l'analyste a choisi la grille a aussi sa clé, `siren~metier`, et son propre dossier. Un montant saisi ne passe d'une grille à l'autre que si son libellé est le même (`memeSens`) : changer un libellé de poste change donc ce qui est repris.
- Banques et assurances n'ont pas de `ca` ni d'`ebe` comparables aux autres : ne jamais mettre deux métiers dans un même tableau.
- BODACC : une société peut être seulement citée dans l'annonce d'une autre (`citee`). Elle n'est alors visée par aucune procédure. Une annonce peut aussi mettre fin à une procédure : toujours afficher sa nature.
- Tout texte affiché existe en français et en anglais : `t(fr, en)`, `lire()` ou `champ()` de `src/engine/langue.ts`. Ne pas appeler `t` au chargement d'un module : la langue change ensuite.
- Ouvrir ou fermer le panneau ne doit pas déplacer la ligne lue (`retenir` dans `src/ui/Fiche.tsx`). Vérifier à 1440, 1100, 800 et 390 px.
- Dans `annexes.json`, chaque nombre d'un constat doit figurer dans le passage cité : le pipeline refuse sinon.
- Dans `secteurs.json`, chaque nombre d'un point doit figurer dans une preuve (14 mots au plus), avec son périmètre et son pays. Les études ne sont jamais copiées dans le dépôt.
- Les parties du mémo se désignent par leur nom (`Partie`), jamais par leur numéro.
- Un tiret devant un chiffre se lit comme un signe moins : pas d'icône tiret pour un niveau.
- Un préfixe de référence ne doit pas pouvoir commencer un nom de poste : l'évolution s'écrit `evol_`, car `var_bfr` est un poste.
- `src/live/direct.ts` : ne jamais retirer un garde-fou sans vérifier la source sur plusieurs sociétés.
- La clé React de l'éditeur ne change qu'au retour au texte généré, sinon la frappe est perdue.
