---
type: procédure
base: ATLAS
serveur: srv-atlas-02
fichier:
---
# Procédures

Cette note est elle-même une procédure. Son en-tête déclare trois valeurs, `base`, `serveur` et `fichier` : elles se remplissent dans les champs ci-dessus, et prennent leur place partout où la note écrit leur nom entre deux paires d'accolades.

Le bouton « Dérouler », en haut à droite, en fait une copie datée et présente ses étapes une à une. L'heure de chaque étape s'écrit toute seule. Cette note, elle, ne change pas.

## Avant de commencer

- [ ] Prévenir l'équipe que {{base}} sera arrêtée

## Étapes

1. Arrêter l'application sur {{serveur}}

   ```bash
   ssh {{serveur}} sudo systemctl stop atlas
   ```

2. Restaurer la sauvegarde

   ```bash
   pg_restore --clean --dbname={{base}} "{{fichier}}"
   ```

3. Redémarrer l'application

   ```bash
   ssh {{serveur}} sudo systemctl start atlas
   ```

## Vérifications

- [ ] Se connecter et ouvrir une fiche

## Retour arrière

1. Restaurer la sauvegarde de la veille

Ces étapes de secours ne sont pas comptées dans le déroulement. Voir aussi [[Incident - sauvegarde en échec]].

Suite : [[Tableaux]].
