# Mémo crédit auditable

Prototype d'analyse crédit corporate. À partir d'un SIREN, il produit un mémo en neuf parties et une proposition d'avis à valider. Chaque chiffre affiché s'ouvre sur sa source ou sur son calcul.

## Ce que fait la v1

- **Portefeuille d'exemple** : dix groupes cotés français, trois exercices chacun. Un clic sur un montant affiche la page du document officiel avec le chiffre surligné.
- **Autre SIREN**, jusqu'à dix à la fois : analyse en direct dans le navigateur à partir des données ouvertes INPI-BCE. Un clic affiche le champ de la source et les codes de liasse.
- **Ratios** calculés par le code. Dénominateur nul ou négatif : « non significatif ». Donnée absente : « non disponible », avec la raison.
- **Édition** du mémo avec chiffres verrouillés, correction d'une valeur avec conservation de l'originale, export PDF (impression) et Excel (formules vivantes).

## Limites

- **Aucun modèle de langage** : les commentaires viennent de règles écrites dans le code.
- **Comptes consolidés en direct** : le jeu de données ouvert ne donne pas d'EBE fiable. Le champ est écarté et aucun avis n'est proposé.
- Le levier n'est disponible que pour le portefeuille d'exemple. Les annexes et l'échéancier de la dette ne sont pas lus.
- **Les seuils d'avis sont des valeurs de démonstration**, sans ajustement sectoriel. Les avis affichés sont automatiques : ni notation, ni conseil en investissement.
- Site statique public, sans compte ni code d'accès. Les modifications restent dans le navigateur. N'y saisissez aucune donnée confidentielle.

## Lancer le projet

```
npm install
npm run dev      # http://localhost:5173
npm test         # moteur, mémos, Excel, analyse en direct
npm run build
```

Préparer de nouveau le portefeuille d'exemple (Python 3.13 et Chrome installés) :

```
pip install -r pipeline/requirements.txt pytest
python -m pipeline.construire            # ou : python -m pipeline.construire atos
python -m pytest tests
```

## Sources

| Donnée | Source |
| --- | --- |
| Documents d'enregistrement universel balisés | info-financiere.gouv.fr (DILA) |
| Identité, dirigeants | recherche-entreprises.api.gouv.fr |
| Ratios des comptes déposés | data.economie.gouv.fr, `ratios_inpi_bce`, Licence Ouverte 2.0 |
| Procédures collectives | BODACC (DILA) |

Les extraits de documents restent la propriété des sociétés émettrices.

Choix techniques : [DECISIONS.md](DECISIONS.md). Règles de développement : [CLAUDE.md](CLAUDE.md).
