# Projets à financer

Un dossier par type de projet. Le projet choisi ajoute sa partie au mémo et ses questions à la synthèse. Il montre un avant et un après, sans verdict.

| Dossier | Projet | Métiers |
| --- | --- | --- |
| `acquisition/` | Acquisition financée par le groupe | entreprise, promotion, fonciere |
| `immobilier/` | Achat d'un immeuble | entreprise, fonciere, promotion |
| `institution/` | Exposition sur une banque ou un assureur | banque, assurance |
| `investissement/` | Investissement : machines, usine, équipement | entreprise, promotion, fonciere |
| `lbo/` | LBO : achat d'une société par une holding | entreprise, promotion, fonciere |
| `promotion/` | Programme immobilier à construire et vendre | promotion, fonciere, entreprise |
| `refinancement/` | Refinancement d'une dette existante | entreprise, fonciere, promotion |
| `tresorerie/` | Ligne de trésorerie ou découvert | entreprise, promotion, fonciere |

| Fichier | Rôle |
| --- | --- |
| `PROJET.md` | Ce qu'on regarde pour ce projet. À lire en premier. |
| `projet.json` | Montants demandés, calculs, tableaux, questions du comité, pièces, garanties et covenants usuels |
| `redaction.ts` | Phrases du mémo |
| `exemple.json` | Projet de démonstration. Il est fictif et le dit. |

`commun.json` porte les calculs partagés. Un calcul du dossier remplace le calcul commun de même identifiant. Tous les identifiants commencent par `op_`.

Sans trésorerie connue, l'effet se lit sur la dette brute (`op_dette_brute`) au lieu de la dette nette.
