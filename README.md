# Mémo crédit auditable

Prototype d'analyse financière pour chargés d'affaires entreprises. On saisit un SIREN et, si besoin, le projet à financer. L'outil rédige une première version de mémo de crédit, en français ou en anglais. Chaque chiffre s'ouvre, à côté du texte, sur sa source ou sur son calcul. L'outil ne propose pas de décision : l'avis reste au chargé d'affaires.

En ligne : https://friendly-projects.github.io/memo-credit-auditable/

## Ce que fait le prototype

- **Analyse en direct** d'un SIREN, ou de plusieurs, à partir des données ouvertes. Ce qui manque se complète à la main et tout se recalcule.
- **Une grille par métier** : entreprise, banque, assurance, foncière, promotion immobilière.
- **Une analyse par projet** : LBO, acquisition, investissement, immeuble, programme immobilier, refinancement, trésorerie, exposition sur une institution financière. Le mémo montre l'avant et l'après, ce que le comité demandera, les pièces et les garanties à discuter.
- **Des exemples préparés** : groupes cotés, trois exercices chacun, et un LBO fictif monté sur des comptes réels. Un clic sur un montant montre la page du document officiel, le chiffre surligné.
- **Profil de crédit** par axes, forces et risques, dette et échéances, sensibilité, atténuants et seuils de suivi.
- **Analyse sectorielle** écrite à partir d'études publiques, avec le fragment cité, la date et la page.
- **Édition** du mémo avec chiffres verrouillés, correction d'une valeur avec conservation de l'originale, export PDF (impression) et Excel (formules vivantes).

## Limites

- **Aucun modèle de langage** : les commentaires viennent de règles écrites dans le code.
- **Banques et assurances** : aucune source ouverte ne donne leurs ratios réglementaires. Hors des exemples, ils se saisissent.
- **PME** : la source ouverte ne donne pas la trésorerie. La dette est reconstituée quand c'est possible, et le mémo dit ce qui manque. Les comptes simplifiés ou confidentiels donnent une lecture partielle.
- **Comptes consolidés en direct** : le jeu de données ouvert ne donne pas d'EBE fiable. Le champ est écarté.
- **Métier choisi d'après le code NAF** : une société mal codée, souvent une holding, peut recevoir la mauvaise grille. Dans la fiche d'un SIREN, « Changer » à côté de « Grille d'analyse » la remplace. La grille d'un exemple ne change pas.
- Dans les annexes, seuls des passages choisis à l'avance (`societes/*/annexes.json`) sont lus.
- **Les études sectorielles vieillissent** : leur date est affichée, rien ne les met à jour automatiquement. Elles décrivent surtout la France et l'Europe.
- **Les seuils sont des valeurs de démonstration**, à remplacer par la politique de crédit de la banque. Le profil est automatique : ni notation, ni conseil en investissement.
- Site statique public, sans compte ni code d'accès. Le projet et les modifications restent dans le navigateur ; seul le SIREN ou le nom part vers les registres publics.

## Organisation

| Dossier | Contenu |
| --- | --- |
| `metiers/` | Une structure d'analyse par type de société ([mode d'emploi](metiers/LISEZMOI.md)) |
| `projets/` | Une structure d'analyse par type de projet ([mode d'emploi](projets/LISEZMOI.md)) |
| `societes/` | Les sociétés d'exemple |
| `secteurs/` | Les études sectorielles résumées |
| `commun/` | Règles et repères valables partout |
| `pipeline/` | Collecte et lecture des documents officiels (Python) |
| `src/` | Moteur de calcul, analyse en direct, écrans |

## Lancer le projet

```
npm install
npm run dev      # http://localhost:5173
npm test         # moteur, mémos, Excel, analyse en direct
npm run build
```

Préparer de nouveau les exemples (Python 3.13 et Chrome installés) :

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
| Études sectorielles | Listées dans `secteurs/` |

Les extraits de documents restent la propriété des sociétés émettrices. Les études sectorielles ne sont pas reproduites : seuls de courts fragments sont cités.

Choix techniques : [DECISIONS.md](DECISIONS.md). Règles de développement : [CLAUDE.md](CLAUDE.md).
