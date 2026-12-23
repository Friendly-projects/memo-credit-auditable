# Métiers

Un dossier par type de société. Le code NAF de la société choisit le dossier (`metierPourNaf` dans `src/engine/metiers.ts`). L'analyste peut en choisir un autre dans la fiche d'un SIREN (`changerMetier` dans `src/ui/etat.ts`).

| Fichier | Rôle |
| --- | --- |
| `METIER.md` | Ce qu'on regarde dans ce métier. À lire en premier. |
| `metier.json` | Nom, codes NAF, parties du mémo et leurs tableaux, montants à saisir, chocs de sensibilité |
| `postes.json` | Montants lus dans les comptes et leurs balises |
| `grille.json` | Ratios, écrits en formules lisibles |
| `signaux.json` | Axes du profil et règles de vigilance |
| `redaction.ts` | Phrases du mémo, avec des références et jamais de chiffre |

Les règles communes à tous les métiers sont dans `commun/signaux.json`.

## Ajouter un métier

1. Copier le dossier le plus proche et changer `id`, les libellés et les codes NAF.
2. Adapter les postes, la grille, les signaux, puis la rédaction. Protéger chaque référence par `connu(...)` : une donnée peut manquer.
3. Ajouter l'identifiant aux `metiers` des projets qui conviennent, dans `projets/*/projet.json`.
4. Ajouter une société dans `societes/`, lancer `python -m pipeline.construire <slug>`, puis `npm test`.

Le chargement est automatique : aucun fichier de `src/` n'est à modifier.
