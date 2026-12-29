# Synchroniser Carnet sur plusieurs appareils

**Français** | [English](synchronisation.en.md)

Chaque espace de Carnet est un dépôt Git. Pour retrouver vos notes ailleurs, il suffit que vos appareils partagent le même dépôt distant, sur GitHub par exemple. Vous pouvez mélanger Mac, Windows, Linux et téléphone.

Ce guide part de zéro : un ordinateur qui a déjà des notes, puis un second ordinateur ou un téléphone.

- [Étape 1 : créer un dépôt privé](#étape-1--créer-un-dépôt-privé-par-espace)
- [Étape 2 : relier le premier ordinateur](#étape-2--relier-le-premier-ordinateur)
- [Étape 3 : ajouter un autre ordinateur](#étape-3--ajouter-un-autre-ordinateur)
- [Étape 4 : ajouter un téléphone ou une tablette](#étape-4--ajouter-un-téléphone-ou-une-tablette)

## Ce qu'il faut

- Carnet installé sur chaque appareil (voir le [README](../README.md#installer)).
- Un compte GitHub.
- De quoi s'identifier auprès de GitHub :

| Appareil | Git | Clé SSH | Token GitHub |
| --- | --- | --- | --- |
| Mac | celui du système | Oui | Oui |
| Windows | [Git pour Windows](https://git-scm.com/download/win), à installer | Oui | Oui |
| Linux | paquet `git`, à installer | Oui | Oui |
| Android, iPhone, iPad | compris dans Carnet | Non | Oui, obligatoire |

Sur un ordinateur, la clé SSH et le token se valent : prenez la clé SSH si vous en avez déjà une, le token sinon. Vos appareils n'ont pas besoin d'utiliser le même moyen.

L'application pour iPhone et iPad n'est pas encore sur l'App Store ; celle pour Android est une version d'essai.

### Avec une clé SSH (ordinateur)

Dans un terminal (PowerShell sous Windows) :

```sh
ssh -T git@github.com
```

Si la réponse commence par « Hi » suivi de votre identifiant, cet ordinateur est prêt. Sinon, créez une clé :

```sh
ssh-keygen -t ed25519
```

Puis copiez sa partie publique :

| Système | Commande |
| --- | --- |
| Mac | `pbcopy < ~/.ssh/id_ed25519.pub` |
| Windows (PowerShell) | `Get-Content ~/.ssh/id_ed25519.pub \| Set-Clipboard` |
| Linux | `cat ~/.ssh/id_ed25519.pub`, puis copiez la ligne affichée |

Collez-la dans GitHub > Settings > SSH and GPG keys > New SSH key. Faites-le une fois par ordinateur : chacun garde sa propre clé.

Sous Windows, la clé doit aussi être chargée dans l'agent SSH : démarrez le service « OpenSSH Authentication Agent », puis lancez `ssh-add`.

### Avec un token GitHub (téléphone ou ordinateur)

Un token est un mot de passe limité à ce que vous choisissez. Il se crée sur GitHub, depuis un ordinateur ou le navigateur du téléphone :

1. Ouvrez GitHub > Settings > Developer settings > Personal access tokens > [Fine-grained tokens](https://github.com/settings/personal-access-tokens/new).
2. Donnez-lui un nom (« Carnet téléphone », par exemple) et une date d'expiration.
3. Dans « Repository access », choisissez « Only select repositories », puis seulement vos dépôts de notes.
4. Dans les permissions du dépôt, donnez à « Contents » le droit « Read and write ». Rien d'autre n'est nécessaire.
5. Créez le token et copiez-le tout de suite : GitHub ne le montre qu'une fois.

L'adresse du dépôt est alors celle en `https`, de la forme `https://github.com/votre-compte/carnet-pro.git`.

Un token par appareil est plus sûr : si vous perdez votre téléphone, vous supprimez le sien sans toucher aux autres. Carnet range le token dans le coffre du système (Trousseau sur Mac, iPhone et iPad, Gestionnaire d'identification sous Windows, trousseau du bureau sous Linux, Keystore sous Android) et ne l'écrit en clair dans aucun fichier.

## Étape 1 : créer un dépôt privé par espace

Sur GitHub, créez un dépôt **privé** et **vide** (sans README, sans licence, sans `.gitignore`) pour chaque espace, par exemple `carnet-pro` et `carnet-perso`. Notez son adresse : `git@github.com:votre-compte/carnet-pro.git` avec une clé SSH, `https://github.com/votre-compte/carnet-pro.git` avec un token.

Avec l'outil `gh`, cela se fait en une ligne :

```sh
gh repo create carnet-pro --private
```

Un espace sans dépôt distant reste sur son appareil.

## Étape 2 : relier le premier ordinateur

C'est celui qui a les notes. Pour chaque espace à synchroniser :

1. Affichez l'espace.
2. **S'il doit être chiffré, faites-le maintenant, avant de donner l'adresse du dépôt** : Fichier > « Chiffrement de l'espace... ». Une fois des notes parties en clair, elles restent lisibles dans l'historique du dépôt.
3. Si vous avez chiffré, **sauvegardez la clé tout de suite** depuis le même dialogue (copie ou export dans un fichier), dans votre gestionnaire de mots de passe. Sans elle, aucun autre appareil ne pourra lire l'espace, et la copie sur GitHub est illisible.
4. Ouvrez le sélecteur d'espace > « Dépôt distant... » (ou le menu Fichier). Collez l'adresse du dépôt, et le token si l'adresse est en `https`.
5. Validez par « Enregistrer et synchroniser ». L'indicateur en haut à droite passe à « À jour ».

Vous commencez sur un téléphone, sans ordinateur ? C'est possible : « Commencer sans dépôt », puis « Dépôt distant... » dans le menu de l'espace. Seul le chiffrement s'active depuis un ordinateur.

## Étape 3 : ajouter un autre ordinateur

1. Installez Carnet et préparez la clé SSH ou le token de cet ordinateur (voir plus haut).
2. Au premier lancement, ou par le sélecteur d'espace > « Ajouter un espace... », donnez :
   - le **même nom** que sur le premier ordinateur (`pro`, par exemple) ;
   - un dossier vide, par exemple `~/Carnet/pro` ;
   - l'adresse du dépôt dans le champ « Dépôt distant ».
3. Carnet clone le dépôt : vos notes apparaissent.
4. Si l'espace est chiffré, Carnet l'affiche comme « Espace verrouillé » et demande la clé. Collez-la, ou donnez le fichier exporté.

Recommencez pour chaque espace.

Gardez les mêmes noms d'espace partout : les liens d'un espace à l'autre (`[[perso:Lectures]]`) s'appuient sur ce nom.

## Étape 4 : ajouter un téléphone ou une tablette

1. Créez un [token GitHub](#avec-un-token-github-téléphone-ou-ordinateur) pour cet appareil. Les clés SSH ne sont pas prises en charge sur téléphone.
2. Au premier lancement, touchez « Récupérer mes notes ». Plus tard, touchez le nom de l'espace en haut de la liste, puis « Ajouter un espace... ».
3. Donnez le **même nom** d'espace que sur l'ordinateur, l'adresse du dépôt en `https://`, puis collez le token dans le champ qui apparaît.
4. Vos notes arrivent. La première fois peut prendre un moment si le dépôt contient beaucoup d'images.

**Si l'espace est chiffré**, le téléphone l'affiche comme « Espace verrouillé » :

1. Sur l'ordinateur, ouvrez Fichier > « Chiffrement de l'espace... », puis « Copier la clé ».
2. Faites-la passer par votre gestionnaire de mots de passe, plutôt que par un mail ou une messagerie.
3. Sur le téléphone, touchez l'indicateur de synchronisation, collez la clé et touchez « Déverrouiller ».

Le téléphone synchronise l'espace affiché quand vous ouvrez Carnet et quand vous le quittez. Un toucher sur l'indicateur synchronise tout de suite.

## Au quotidien

Sur un ordinateur, Carnet synchronise sans que vous ayez à y penser :

- **au lancement**, il récupère ce qui a changé sur le dépôt ;
- **après 5 minutes sans frappe** (réglable dans les réglages), il enregistre et envoie ;
- **à la fermeture**, il enregistre et envoie aussi.

Une seule habitude à prendre quand vous passez d'un appareil à l'autre :

- sur celui que vous quittez, vérifiez que l'indicateur dit « À jour » ;
- sur l'ordinateur où vous arrivez, si Carnet était déjà ouvert, lancez Fichier > « Synchroniser maintenant » (Cmd+Maj+S sur Mac, Ctrl+Maj+S sous Windows et Linux). Carnet ne va pas chercher les nouveautés tout seul en cours de session : il le fait au lancement et à chaque envoi.

## Si la même note a changé des deux côtés

Rien n'est écrasé. Si les modifications portent sur des passages différents, elles sont fusionnées automatiquement. Sinon, Carnet affiche les deux versions et vous choisissez : celle de cet appareil, celle du dépôt, ou les deux (la version de cet appareil est alors gardée dans une copie). « Annuler la synchronisation » revient à l'état d'avant.

## Ce qui est synchronisé, et ce qui ne l'est pas

| Suit l'espace sur tous les appareils | Reste propre à chaque appareil |
| --- | --- |
| Les notes, images et pièces jointes | La liste des espaces et leur dossier (sauf les espaces d'un même dépôt, que le dépôt déclare) |
| L'historique des versions | Les réglages (délai, raccourci de réunion, lancement à l'ouverture de session) |
| Les favoris et les modèles (dossier `.carnet/`) | Les onglets ouverts et les notes récentes |
| Les secrets que vous avez choisi d'ignorer (leur empreinte seulement) | Le token et la clé de chiffrement, rangés dans le coffre du système |

## Un seul dépôt pour tout, ou un par espace ?

Les étapes ci-dessus donnent un dépôt à chaque espace. Il y a trois façons de s'organiser :

- **Un seul espace, un seul dépôt** : le plus simple. Un espace unique (par exemple `carnet`, dans `~/Carnet`) où vos domaines sont des dossiers : `pro/`, `perso/`.
- **Un dépôt par espace** : utile si une partie seulement doit être chiffrée, partagée avec un autre compte, ou absente de certains appareils.
- **Plusieurs espaces dans un même dépôt** : le dépôt est cloné dans `~/Carnet`, et chaque espace est un de ses dossiers (`~/Carnet/pro`, `~/Carnet/perso`). Vous gardez la bascule entre espaces, avec une seule synchronisation et une seule clé de chiffrement. Carnet reconnaît son dépôt au dossier `.carnet` placé à sa racine ; il ne touche jamais au dépôt d'un autre projet. Chaque synchronisation envoie les notes de tous les espaces du dépôt.

Pour cette dernière façon, sur le premier ordinateur : clonez le dépôt (`git clone git@github.com:vous/carnet.git ~/Carnet`), créez `~/Carnet/.carnet` s'il n'existe pas, puis ajoutez dans Carnet un espace par dossier, sans indiquer de dépôt distant. Carnet note la liste de ces espaces dans le dépôt (`.carnet/espaces.json` à sa racine).

Sur les autres ordinateurs, un seul geste suffit : ajoutez un espace, de n'importe quel nom, dans un dossier vide (par exemple `~/Carnet`) avec l'adresse du dépôt. Après le clonage, Carnet lit la liste et remplace cet espace par ceux du dépôt, avec leurs noms. Par la suite, un espace ajouté, renommé ou retiré sur un ordinateur l'est sur les autres à leur synchronisation suivante ; retirer un espace ne supprime jamais ses fichiers.

Pour ajouter un espace à ce dépôt, « Ajouter un espace... » suffit : Carnet propose un dossier dans le dépôt, et il n'y a pas d'adresse à donner. Un espace créé dans un dossier hors du dépôt (le dialogue le signale) reste sur cet ordinateur tant qu'il n'a pas son propre dépôt distant.

## En cas de souci

- **« Accès refusé » avec un token** : le token a expiré, ne couvre pas ce dépôt, ou n'a pas « Contents » en lecture et écriture. L'adresse peut aussi être mal tapée : GitHub répond de la même façon. Créez un nouveau token si besoin, puis collez-le dans « Dépôt distant... », avec la même adresse.
- **« Accès refusé » avec une clé SSH** : refaites `ssh -T git@github.com` sur cet ordinateur. Si le terminal y arrive mais pas Carnet, votre agent SSH n'est déclaré que dans la configuration du shell ; déclarez-le par `IdentityAgent` dans `~/.ssh/config`. Sous Windows, vérifiez que la clé est dans l'agent (`ssh-add -l`).
- **« Espace verrouillé »** : la clé de chiffrement manque sur cet appareil. Récupérez-la là où vous l'avez sauvegardée, ou affichez-la sur le premier ordinateur (Fichier > « Chiffrement de l'espace... »).
- **« Envoi bloqué : secret détecté »** : une note contient un mot de passe ou un token. Carnet indique la note et la ligne ; retirez le secret, ou acceptez-le par « Ignorer ce secret ».
- **Une note ne peut pas être récupérée sous Windows** : Windows refuse certains noms de fichiers, par exemple avec `:` ou `?`. Renommez la note sur un autre appareil.
- **Un verrou Git est signalé** : Carnet ou Git a été interrompu brutalement. Le message indique quoi faire.
- **Un appareil est perdu ou remplacé** : vos notes sont sur GitHub. Supprimez dans GitHub la clé SSH ou le token de cet appareil, puis refaites l'étape 3 ou 4 sur le nouveau. Pour un espace chiffré, il vous faut la clé sauvegardée.

Le détail de chaque mécanisme est dans le [guide complet](guide.md).
