# Confidentialité de l'application Carnet

Carnet ne collecte aucune donnée. L'éditeur n'a pas de serveur, ne reçoit ni vos notes, ni vos clés, ni vos identifiants, et ne mesure pas votre usage de l'application. Elle ne contient ni publicité ni outil de suivi.

Cette page vaut pour Carnet sur iPhone, iPad, Android, Mac, Windows et Linux. Elle est à jour au 29 décembre 2026.

## Ce qui reste sur votre appareil

- **Vos notes** sont des fichiers dans le dossier de l'application ou, sur ordinateur, dans celui que vous avez choisi. Carnet ne les chiffre pas sur l'appareil : elles y sont protégées par le système, comme vos autres fichiers.
- **Le token de votre dépôt et la clé de chiffrement d'un espace**, si vous en donnez, sont rangés dans le coffre du système : Trousseau d'Apple, Keystore d'Android, Gestionnaire d'identification de Windows ou trousseau de votre bureau Linux.
- **La sauvegarde de l'iPhone ou de l'iPad**, si vous l'avez activée, peut contenir vos notes, selon les règles d'Apple. Sur Android, Carnet les exclut de la sauvegarde Google.

## Ce qui part sur le réseau, et vers qui

- **Votre dépôt Git**, seulement si vous en indiquez un. Carnet y envoie vos notes et le token que vous avez donné, par une connexion chiffrée en `https`, ou en `ssh` sur ordinateur. Le service qui héberge ce dépôt, GitHub par exemple, applique ses propres règles de confidentialité.
- **Si vous chiffrez l'espace**, le contenu des notes part illisible. Les noms des fichiers et des dossiers, les dates et la taille approximative des fichiers restent visibles dans le dépôt.
- **Une page partagée**, sur ordinateur, seulement si vous demandez à partager une note : son texte et ses images sont publiés, en clair, dans un gist secret de votre compte GitHub. Toute personne qui a l'adresse peut le lire.
- **La recherche d'une nouvelle version**, sur ordinateur seulement : Carnet interroge GitHub au lancement, sans rien envoyer d'autre que la demande. Cela se désactive dans les réglages.

Sans dépôt distant, Carnet fonctionne sur téléphone sans aucun accès au réseau. Les images qu'une note va chercher sur le web ne sont pas chargées.

## Les autorisations demandées

- **Notifications** : pour rappeler les actions du jour.
- **Photos et fichiers** : Carnet ne voit que les images que vous choisissez d'ajouter à une note.
- **Calendrier**, sur Mac seulement : pour préparer la note de la réunion en cours. Carnet ne fait que le lire, et rien n'en est envoyé à l'éditeur.

## Les magasins d'applications

Si vous installez Carnet depuis l'App Store ou TestFlight, Apple applique ses propres règles. Il peut transmettre à l'éditeur des statistiques d'ensemble et, si vous l'avez accepté dans les réglages de l'appareil, des rapports de plantage. Un avis envoyé par TestFlight arrive à l'éditeur avec ce que vous y joignez.

## Supprimer vos données

Supprimer l'application d'un téléphone efface les notes qui s'y trouvent. Sur ordinateur, les notes restent dans leur dossier. Dans tous les cas, le dépôt distant reste en place : c'est à vous de le supprimer chez son hébergeur.

## Contact

Pour une question, [ouvrez un ticket sur GitHub](https://github.com/cchopin/carnet/issues), sans y écrire d'information personnelle : les tickets sont publics. Pour une faille de sécurité, suivez la [procédure privée](../../SECURITY.md).

Le code de Carnet est public : chacun peut [vérifier ce qui est écrit ici](https://github.com/cchopin/carnet). Ce que fait ce site est décrit dans les [mentions légales](mentions-legales.md).
