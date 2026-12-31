# Créer son thème

**Français** | [English](themes.en.md)

Un thème de Carnet est un petit fichier JSON : un nom et douze couleurs, pour le mode sombre, le mode clair ou les deux. Carnet en calcule toutes les autres couleurs de l'interface (survols, bordures, fonds de code, diagrammes...).

## Pas à pas

1. Ouvrez la fenêtre « Apparence » (Cmd+K ou Ctrl+K, puis « Apparence ») et choisissez le thème le plus proche de ce que vous voulez.
2. Cliquez « Enregistrer ce thème dans un fichier... ».
3. Ouvrez le fichier dans un éditeur de texte. Changez `name`, puis les couleurs.
4. Cliquez « Importer un thème... » et choisissez le fichier. Le thème s'applique aussitôt et apparaît sous « Mes thèmes ».
5. Pour le retoucher, modifiez le fichier et importez-le à nouveau : un thème du même nom est remplacé.

Sur un téléphone, on peut importer un thème, pas en enregistrer un : préparez le fichier sur un ordinateur. La version d'essai Android 0.8.0-beta.2 ne propose pas encore l'import.

## Un exemple complet

```json
{
  "name": "Forêt de nuit",
  "dark": {
    "background": "#10201a",
    "sidebar": "#0b1813",
    "text": "#d9e8df",
    "muted": "#8fa89a",
    "accent": "#6fcf97",
    "error": "#f28b82",
    "number": "#f2a65a",
    "property": "#e8d174",
    "string": "#8fd694",
    "type": "#74d3c9",
    "function": "#82b7f0",
    "keyword": "#c3a1f0"
  },
  "light": {
    "background": "#f6faf6",
    "sidebar": "#e8f0e9",
    "text": "#22332a",
    "muted": "#5f7366",
    "accent": "#1f7a4d",
    "error": "#b3372f",
    "number": "#b05a14",
    "property": "#8a6d00",
    "string": "#2f7d3b",
    "type": "#0f7c78",
    "function": "#2a63b5",
    "keyword": "#7b46b8"
  }
}
```

Les douze couleurs sont obligatoires dans chaque mode présent, au format `#rrggbb`.

| Clé | Où elle sert |
|---|---|
| `background` | fond de la note |
| `sidebar` | fond de la barre latérale |
| `text` | texte |
| `muted` | texte discret, commentaires dans le code |
| `accent` | liens, sélection, boutons actifs |
| `error` | messages d'erreur, code en ligne |
| `number` | nombres dans le code, synchronisation en attente |
| `property` | icônes de dossier, propriétés dans le code |
| `string` | chaînes de caractères dans le code, synchronisation réussie |
| `type` | types dans le code |
| `function` | fonctions dans le code |
| `keyword` | mots-clés dans le code |

Les noms de la version 0.9.0 (`red`, `orange`, `yellow`, `green`, `cyan`, `blue`, `purple`, dans l'ordre des sept dernières lignes) sont encore acceptés : un thème déjà écrit s'importe sans changement. À l'inverse, un fichier qui emploie les nouveaux noms demande Carnet 0.9.1 ou plus récent.

## Un seul mode

Vous pouvez n'écrire que `dark` ou que `light`. Dans l'autre mode, Carnet garde ses couleurs habituelles. Sur un ordinateur, choisissez « Sombre » ou « Clair » en haut de la fenêtre « Apparence » pour rester dans le mode de votre thème.

## Fond nuageux et allure de terminal

Deux clés facultatives :

- `clouds` ajoute un fond nuageux : deux couleurs par mode, franches dans la barre latérale et discrètes sous la note.
- `terminal`, avec la valeur `true`, met toute l'interface en police à chasse fixe, avec des lignes d'écran en sombre et des rangées de papier d'imprimante en clair.

```json
{
  "name": "Orage",
  "dark": {
    "background": "#12131a",
    "sidebar": "#171923",
    "text": "#dfe3f0",
    "muted": "#959cb5",
    "accent": "#8fb4ff",
    "error": "#ff8a8a",
    "number": "#ffb07a",
    "property": "#f0d880",
    "string": "#9adfa0",
    "type": "#7fdcec",
    "function": "#8fb4ff",
    "keyword": "#c9a6ff"
  },
  "clouds": { "dark": ["#2f4a8a", "#5a3a7a"] }
}
```

## Lisibilité

Carnet rapproche un texte du blanc ou du noir quand il se lirait mal sur votre fond. Une couleur affichée peut donc différer un peu de celle du fichier. `background` et `sidebar` doivent être tous les deux clairs ou tous les deux sombres : aucun texte ne se lirait à la fois sur du blanc et sur du noir, et Carnet refuse alors le thème.

## Si l'import est refusé

Le message dit quoi corriger, et rien n'est changé.

| Message | Que faire |
|---|---|
| « Ce fichier n'est pas du JSON valide » | Il manque souvent une virgule entre deux lignes, ou il y en a une de trop après la dernière. |
| « dark.error : une couleur comme #1a2b3c est attendue » | La couleur est absente ou mal écrite. `red`, `#f00` et `rgb(...)` ne sont pas acceptés. |
| « name : un nom de 1 à 40 caractères est attendu » | Donnez un nom au thème, ou raccourcissez-le. |
| « aucun texte ne se lit à la fois sur... » | Rapprochez `background` et `sidebar`. |

## Partager un thème

- Envoyez le fichier : l'autre personne l'importe de la même façon. Un thème ne contient que des couleurs et un nom, jamais de code.
- Pour le proposer à tout le monde, ouvrez [une demande sur GitHub](https://github.com/cchopin/carnet/issues) et collez-y le contenu du fichier. S'il est retenu, il rejoindra les thèmes fournis avec Carnet.

Les thèmes importés restent sur l'appareil, comme le choix du thème : ils ne partent pas dans votre dépôt. Importez le fichier sur chacun de vos appareils, et gardez-le : pour retirer un thème, cliquez la croix sur son aperçu.
