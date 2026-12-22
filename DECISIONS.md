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

**Mémo en dix parties.** Le plan d'origine en prévoyait neuf. La sensibilité et l'opération envisagée ont leur propre partie, comme dans les orientations de l'ABE sur l'octroi de prêts (EBA/GL/2020/06). Les parties 8 et 9 déjà modifiées dans un navigateur sont renumérotées 9 et 10 au premier chargement.

**Repères publics.** Classes de levier, de FFO et de couverture de S&P (Corporate Methodology, table 17, volatilité standard) et repères de la BCE sur les opérations à effet de levier (4x et 6x), dans `config/reperes.json`. Lecture mécanique, sans les ajustements de l'agence : ce n'est pas une notation, et l'avis n'en dépend pas.

**Passages des annexes choisis à la main.** Échéancier, lignes de crédit, covenants, secteurs et faits marquants ne sont pas balisés. Les passages sont dans `config/annexes.json`. Le pipeline retrouve chaque passage dans le document, refuse un nombre absent du passage et surligne l'extrait. Le choix des passages reste un jugement humain, à refaire pour chaque nouveau document.

**Continuité d'exploitation.** Une incertitude significative signalée par les commissaires aux comptes est un signal rédhibitoire.

## Interface

**Panneau à côté du texte.** Le panneau s'ouvre à droite dès 720 px de large, en bas de l'écran en dessous. Il ne recouvre jamais toute la page, et la ligne lue garde sa place à l'ouverture comme à la fermeture.

**Deux langues, une seule analyse.** Les textes sont écrits dans les deux langues par les mêmes règles. Les modifications du mémo sont propres à chaque langue ; les corrections de valeurs sont communes.

## Dépendances

- `hyperformula` reste en 3.x (GPLv3), utilisé seulement dans les tests. La version 4 est propriétaire.
- `exceljs` : `npm audit` signale `unzipper` et `uuid`. Le site ne fait qu'écrire des classeurs et ne lit aucune archive ; ces chemins ne sont pas utilisés. À remplacer si l'on importe un jour des fichiers.
