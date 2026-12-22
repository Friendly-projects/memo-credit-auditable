# Règles du projet

## Règles absolues
1. Aucun chiffre sans provenance. À l'écran, un chiffre passe par `<Chiffre>`. Dans un texte, c'est une référence `{{poste_année}}`.
2. Les ratios sont calculés par `src/engine`, jamais par un modèle ni à la main.
3. Aucune donnée inventée. Une donnée absente vaut `null` avec une `raison`. Les données de test synthétiques sont nommées comme telles.
4. Dénominateur nul ou négatif : « non significatif », avec l'explication.
5. L'avis est une « Proposition d'avis, à valider par l'analyste ».
6. Aucune donnée confidentielle, aucun secret dans le dépôt : le site est public.

## Où trouver quoi
- `config/` : postes et balises, sociétés, grille et formules, règles d'avis, périmètre. Modifier la grille ne demande pas de code.
- `pipeline/` : collecte, extraction iXBRL, repérage dans la page. Écrit `public/data`.
- `src/engine/` : formules, analyse, rédaction, vérificateur, Excel. Sans dépendance à l'interface.
- `src/live/` : analyse d'un SIREN en direct, avec les garde-fous sur la source.
- `src/ui/` : écrans.

## Avant de livrer
`npm test`, `npm run build`, `python -m pytest tests`, puis un parcours dans le navigateur : clic sur un montant, sur un ratio, édition, exports, mobile.
Demander avant d'ajouter une dépendance lourde ou un service payant. Noter tout écart au plan dans `DECISIONS.md`.

## Pièges connus
- Un préfixe de référence ne doit pas pouvoir commencer un nom de poste : l'évolution s'écrit `evol_`, car `var_bfr` est un poste.
- `src/live/direct.ts` : ne jamais retirer un garde-fou sans vérifier la source sur plusieurs sociétés.
- La clé React de l'éditeur ne change qu'au retour au texte généré, sinon la frappe est perdue.
