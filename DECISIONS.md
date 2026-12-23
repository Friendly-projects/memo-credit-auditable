# Décisions

Ce qui diffère du plan d'origine, et pourquoi.

## Architecture

**Site statique au lieu de Next.js, FastAPI et PostgreSQL.** Le déploiement demandé est GitHub Pages, qui n'héberge que des fichiers. Le moteur est donc en TypeScript et tourne dans le navigateur. La collecte et l'extraction des documents sont en Python, exécutées hors ligne. Conséquences : pas de comptes utilisateurs, pas de code d'accès réel, modifications gardées dans le navigateur.

**Pas de modèle de langage en v1.** Il faudrait une clé API et un serveur pour la protéger. La rédaction passe par `rediger()`, qui respecte déjà le contrat prévu : du texte et des références `{{ca_2025}}`, jamais un chiffre. Un rédacteur par modèle pourra la remplacer sans toucher au reste, et le vérificateur s'appliquera à lui aussi.

**Un dossier par métier, un dossier par projet.** Décidé le 23/12/2026. `config/` rassemblait tout dans de grands fichiers ; il est remplacé par `metiers/`, `projets/`, `societes/`, `secteurs/` et `commun/`. Chaque dossier se suffit : une fiche qui dit quoi regarder, les formules, les règles, les phrases. Un agent ou un développeur ne lit que le type de société et le type de projet concernés. Le code charge les dossiers tout seul.

**Cinq métiers.** Entreprise, banque, assurance, foncière et promotion immobilière. L'immobilier est coupé en deux, car une foncière se juge sur la valeur de ses immeubles et un promoteur sur ses ventes. Le code NAF choisit le métier. Une holding ou une société mal codée peut tomber dans le mauvais : l'analyste change alors la grille dans la fiche.

**Grille choisie par l'analyste.** Le choix fait partie de l'adresse (`#/fiche/<SIREN>~<métier>`), donc un lien envoyé ouvre la même grille. Il est écrit dans la fiche, le PDF et l'Excel, avec la grille que le code NAF désignait. Le projet, l'avis et les montants saisis suivent, sauf un montant qui change de sens : un chiffre d'affaires n'est pas un produit net bancaire. Les textes modifiés restent avec leur grille, car ils citent ses ratios. L'étude sectorielle suit le métier choisi, puisque le code NAF est réputé trompeur.

## Données

**Documents balisés (iXBRL) au lieu de PDF lus par un modèle.** Les sociétés cotées balisent chaque montant de leurs états financiers. On lit la valeur exacte et sa position dans la page, sans interprétation. Contre-vérification lors de la première construction : environ 5 000 montants comparés à l'extraction indépendante de filings.xbrl.org, sur les dix sociétés de la première version, sans écart.

**Captures de page au lieu de PDF.js.** Le document officiel est du XHTML de plusieurs dizaines de Mo. On garde l'image de la page utile et les coordonnées du chiffre. Certains documents n'ont pas de pagination : on parle alors d'« extrait ».

**Pas de comptes sociaux INPI.** L'API demande un compte. Pour les autres SIREN, on utilise le jeu ouvert `ratios_inpi_bce`.

**Garde-fous sur `ratios_inpi_bce`.** Défauts constatés, tous traités dans `src/live/direct.ts` :
- comptes consolidés : le champ `ebe` contient tantôt le résultat opérationnel courant, tantôt le chiffre d'affaires. Il est écarté et la lecture est dite partielle ;
- bilans simplifiés : l'autonomie financière est documentée comme un ratio de dettes. Elle est écartée ;
- zéro signifie le plus souvent « manquant » ; une valeur identique à celle de l'année précédente est un doublon probable ;
- exercices manquants : seule la suite d'années consécutives est gardée ; comptes de plus de 30 mois : signalés comme trop anciens.

**Montants reconstitués en direct.** Le jeu `ratios_inpi_bce` publie des ratios, pas les dettes. Ses formules sont documentées : on en déduit la CAF, la dette, les capitaux propres et les intérêts, pour les comptes complets seulement et si le ratio est assez grand pour que l'arrondi de la source ne fausse pas le montant. Le panneau dit que le montant est reconstitué et montre le calcul. La trésorerie ne peut pas l'être. Sur 239 sociétés de quatre tranches de chiffre d'affaires, essayées le 23/12/2026, la dette était connue pour 90.

**Banques et assurances sans données ouvertes.** Leurs ratios réglementaires ne figurent dans aucune source ouverte exploitable. La fiche s'ouvre avec les cases à remplir, sans rien estimer.

## Analyse

**Le projet guide l'analyse.** Le type de projet choisit les calculs, les questions du comité, les pièces, les garanties et les covenants usuels. Dans un LBO, la cible doit d'abord rembourser seule ; l'effet sur le groupe vient ensuite. L'outil signale ce qui reste à justifier et ne conclut pas : l'avis est un champ vide pour le chargé d'affaires.

**LBO d'exemple fictif.** Les comptes de Thermador sont réels. La cible, son prix et le financement sont inventés, et chaque page le dit. Aucune cible réelle n'est nommée.

**Effet en dette brute.** Quand la trésorerie manque, cas courant pour une PME, l'effet du projet se lit sur la dette brute au lieu de ne rien afficher. Il passe en dette nette dès que la trésorerie est saisie.

**Seuils des projets.** Ils viennent d'usages de place (couverture du service de la dette, part financée, multiples de prix). Ce sont des valeurs de démonstration, à remplacer par la politique de la banque.

**EBE = résultat opérationnel courant + dotations aux amortissements.** Définition unique pour toutes les sociétés, qui peut différer de l'EBITDA communiqué. **Dettes de location comprises dans la dette**, en cohérence avec un EBE avant loyers.

**CAF** : ligne publiée au tableau des flux, ou somme de lignes (Elior). Les définitions varient selon les groupes, la fiche le signale.

**Pas de proposition d'avis.** Le plan d'origine demandait un avis favorable, réservé ou défavorable. Retiré le 22/12/2026 : une décision de crédit porte sur une opération, avec un montant, un objet et des garanties, et l'exemple n'en avait pas. À la place, un profil décrit la société sur cinq axes. Chaque axe prend le niveau de sa règle la plus sévère ; il est « solide » si son ratio clé dépasse un seuil de force.

**Seuils des signaux** dans `metiers/*/signaux.json` : indicatifs, à remplacer par une vraie politique de crédit.

**Études sectorielles écrites à l'avance.** Les points de `secteurs/` résument des études publiques et gratuites, de 2024 à 2026. Le choix des études et la rédaction sont un travail de préparation ; le code vérifie que chaque nombre figure dans un fragment cité et que le fragment se trouve dans l'étude. Ces chiffres n'entrent dans aucun ratio. L'évolution du marché n'est comparée à celle du chiffre d'affaires que si elle est mesurée en valeur ; le ciment et la restauration collective, mesurés en volume, n'ont donc pas de comparaison. Les études payantes ou qui refusent le téléchargement automatique n'ont pas été utilisées.

**Parties du mémo.** Le plan d'origine en prévoyait neuf. Le secteur a sa partie. La sensibilité a sa propre partie, comme le projet à financer quand il y en a un, comme dans les orientations de l'ABE sur l'octroi de prêts (EBA/GL/2020/06). Les parties sont désignées par leur nom ; les textes déjà modifiés dans un navigateur sont repris au premier chargement.

**Repères publics.** Classes de levier, de FFO et de couverture de S&P (Corporate Methodology, table 17, volatilité standard) et repères de la BCE sur les opérations à effet de levier (4x et 6x), dans `commun/reperes.json`. Lecture mécanique, sans les ajustements de l'agence : ce n'est pas une notation, et le profil n'en dépend pas.

**Passages des annexes choisis à la main.** Échéancier, lignes de crédit, covenants, secteurs et faits marquants ne sont pas balisés. Les passages sont dans `societes/*/annexes.json`. Le pipeline retrouve chaque passage dans le document, refuse un nombre absent du passage et surligne l'extrait. Le choix des passages reste un jugement humain, à refaire pour chaque nouveau document.

**Continuité d'exploitation.** Une incertitude significative signalée par les commissaires aux comptes est un signal critique, affiché avant tout ratio.

## Interface

**L'accueil est la saisie.** Un SIREN, un projet facultatif, un bouton. Les exemples sont à côté, « Comment ça marche » est en bas. Un seul SIREN ouvre directement sa fiche.

**Une page de recherche crédit.** Feuille blanche sur fond gris-bleu, texte à gauche et figure à droite, barres sur trois ans, passage de l'EBE au flux libre. Titres en IBM Plex Serif, texte en IBM Plex Sans. Le jaune est réservé à la provenance : c'est la couleur du surligneur. Chaque niveau a une couleur, une icône et un libellé.

**Panneau à côté du texte.** Le panneau s'ouvre à droite dès 720 px de large, en bas de l'écran en dessous. Il ne recouvre jamais toute la page, et la ligne lue garde sa place à l'ouverture comme à la fermeture.

**Deux langues, une seule analyse.** Les textes sont écrits dans les deux langues par les mêmes règles. Les modifications du mémo sont propres à chaque langue ; les corrections de valeurs sont communes.

## Dépendances

- `hyperformula` reste en 3.x (GPLv3), utilisé seulement dans les tests. La version 4 est propriétaire.
- `exceljs` : `npm audit` signale `unzipper` et `uuid`. Le site ne fait qu'écrire des classeurs et ne lit aucune archive ; ces chemins ne sont pas utilisés. À remplacer si l'on importe un jour des fichiers.
