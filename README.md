# Mémo crédit auditable

Prototype d'analyse crédit corporate. À partir d'un SIREN, il produit un mémo de crédit en onze parties, en français ou en anglais. Il décrit la société ; il ne propose pas de décision. Chaque chiffre affiché s'ouvre, à côté du texte, sur sa source ou sur son calcul.

## Ce que fait le prototype

- **Portefeuille d'exemple** : dix groupes cotés français, trois exercices chacun. Un clic sur un montant ouvre un panneau à droite avec la page du document officiel et le chiffre surligné ; la ligne lue ne bouge pas.
- **Dette, covenants, secteurs et faits marquants** relevés dans les annexes, avec l'extrait surligné.
- **Profil de crédit** sur cinq axes : rentabilité, endettement, couverture et flux, liquidité, solidité du bilan.
- **Analyse sectorielle** en cinq points (marché, concurrence, coûts, risques, perspectives), écrite à partir d'études publiques. Un clic montre le fragment cité, l'étude, sa date et sa page.
- **Mémo** : forces et risques, passage de l'EBE au flux libre, échéances face à la liquidité, lecture sur le barème public de S&P et les repères de la BCE, sensibilité, effet d'une opération envisagée, atténuants et seuils de suivi.
- **Français ou anglais** : interface, mémo, PDF et Excel. Le lien `?lang=en` ouvre la version anglaise.
- **Autre SIREN**, jusqu'à dix à la fois : analyse en direct dans le navigateur à partir des données ouvertes INPI-BCE. Un clic affiche le champ de la source et les codes de liasse.
- **Ratios** calculés par le code. Dénominateur nul ou négatif : « non significatif ». Donnée absente : « non disponible », avec la raison.
- **Édition** du mémo avec chiffres verrouillés, correction d'une valeur avec conservation de l'originale, export PDF (impression) et Excel (formules vivantes).

## Limites

- **Aucun modèle de langage** : les commentaires viennent de règles écrites dans le code.
- **Comptes consolidés en direct** : le jeu de données ouvert ne donne pas d'EBE fiable. Le champ est écarté et la lecture est annoncée comme partielle.
- Le levier n'est disponible que pour le portefeuille d'exemple. Dans les annexes, seuls des passages choisis à l'avance (`config/annexes.json`) sont lus : engagements hors bilan, litiges et garanties ne le sont pas.
- Les ratios approchent les définitions de S&P et des contrats de crédit, sans leurs ajustements.
- **Les études sectorielles vieillissent** : leur date est affichée, rien ne les met à jour automatiquement. Elles décrivent surtout la France et l'Europe, alors que plusieurs groupes sont mondiaux.
- **Les seuils des signaux sont des valeurs de démonstration**, identiques pour tous les secteurs. Le profil est automatique : ni notation, ni conseil en investissement.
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

Relire les fragments cités dans les études sectorielles (demande `pymupdf` ; télécharge les études dans le dossier indiqué, hors du dépôt) :

```
python -m pipeline.secteurs <dossier>
```

## Sources

| Donnée | Source |
| --- | --- |
| Documents d'enregistrement universel balisés | info-financiere.gouv.fr (DILA) |
| Identité, dirigeants | recherche-entreprises.api.gouv.fr |
| Ratios des comptes déposés | data.economie.gouv.fr, `ratios_inpi_bce`, Licence Ouverte 2.0 |
| Procédures collectives | BODACC (DILA) |
| Études sectorielles | Banque de France, Insee, fédérations professionnelles, AIE, Coface et autres, listées dans `config/secteurs.json` |

Les extraits de documents restent la propriété des sociétés émettrices. Les études sectorielles ne sont pas reproduites : seuls de courts fragments sont cités.

Choix techniques : [DECISIONS.md](DECISIONS.md). Règles de développement : [CLAUDE.md](CLAUDE.md).
