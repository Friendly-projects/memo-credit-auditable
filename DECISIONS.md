# Décisions

Ce qui diffère du plan d'origine, et pourquoi.

## Architecture

**Site statique au lieu de Next.js, FastAPI et PostgreSQL.** Le déploiement demandé est GitHub Pages, qui n'héberge que des fichiers. Le moteur est donc en TypeScript et tourne dans le navigateur. La collecte et l'extraction des documents sont en Python, exécutées hors ligne. Conséquences : pas de comptes utilisateurs, pas de code d'accès réel, modifications gardées dans le navigateur.

**Pas de modèle de langage en v1.** Il faudrait une clé API et un serveur pour la protéger. La rédaction passe par `rediger()`, qui respecte déjà le contrat prévu : du texte et des références `{{ca_2025}}`, jamais un chiffre. Un rédacteur par modèle pourra la remplacer sans toucher au reste, et le vérificateur s'appliquera à lui aussi.

## Données

**Documents balisés (iXBRL) au lieu de PDF lus par un modèle.** Les sociétés cotées balisent chaque montant de leurs états financiers. On lit la valeur exacte et sa position dans la page, sans interprétation. Contre-vérification lors de la construction : environ 5 000 montants comparés à l'extraction indépendante de filings.xbrl.org, sur les dix sociétés, sans écart.

**Captures de page au lieu de PDF.js.** Le document officiel est du XHTML de plusieurs dizaines de Mo. On garde l'image de la page utile et les coordonnées du chiffre. Certains documents n'ont pas de pagination : on parle alors d'« extrait ».

**Pas de comptes sociaux INPI.** L'API demande un compte. Pour les autres SIREN, on utilise le jeu ouvert `ratios_inpi_bce`.

**Garde-fous sur `ratios_inpi_bce`.** Défauts constatés, tous traités dans `src/live/direct.ts` :
- comptes consolidés : le champ `ebe` contient tantôt le résultat opérationnel courant, tantôt le chiffre d'affaires. Il est écarté et aucun avis n'est proposé ;
- bilans simplifiés : l'autonomie financière est documentée comme un ratio de dettes. Elle est écartée ;
- zéro signifie le plus souvent « manquant » ; une valeur identique à celle de l'année précédente est un doublon probable ;
- exercices manquants : seule la suite d'années consécutives est gardée ; comptes de plus de 30 mois : pas d'avis.

## Analyse

**EBE = résultat opérationnel courant + dotations aux amortissements.** Définition unique pour toutes les sociétés, qui peut différer de l'EBITDA communiqué. **Dettes de location comprises dans la dette**, en cohérence avec un EBE avant loyers.

**CAF** : ligne publiée au tableau des flux, ou somme de lignes (Legrand, Elior). Les définitions varient selon les groupes, la fiche le signale.

**Seuils d'avis** dans `config/avis.json` : indicatifs, à remplacer par une vraie politique de crédit.

## Dépendances

- `hyperformula` reste en 3.x (GPLv3), utilisé seulement dans les tests. La version 4 est propriétaire.
- `exceljs` : `npm audit` signale `unzipper` et `uuid`. Le site ne fait qu'écrire des classeurs et ne lit aucune archive ; ces chemins ne sont pas utilisés. À remplacer si l'on importe un jour des fichiers.
