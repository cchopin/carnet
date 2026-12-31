// Thèmes de couleurs. Chacun a une version claire et une version sombre, écrites en douze couleurs ;
// les autres couleurs de l'interface en sont calculées. Le thème « Carnet » est celui de `app.css`.

import { lisible, melanger, transparente } from "./couleurs";
import { tr } from "./langue";
import { extremes, texture, trame, type Nappes } from "./textures";

/** Fond, barre latérale, texte, texte discret, accent, rouge, orange, jaune, vert, cyan, bleu, violet. */
type Palette = string;

export interface Theme {
  id: string;
  /** Une fonction : la langue n'est connue qu'après le chargement de ce fichier. */
  nom: () => string;
  /** Absentes pour le thème « Carnet », qui donne aussi ses couleurs au mode qu'un thème personnel n'a pas. */
  palettes?: { clair?: Palette; sombre?: Palette };
  /** Texture du fond, pour les thèmes qui en ont une. */
  nappes?: { clair?: Nappes; sombre?: Nappes };
  /** Allure de terminal : police à chasse fixe et lignes d'écran. */
  terminal?: boolean;
}

export const THEME_CARNET = "carnet";

const theme = (id: string, nom: () => string, clair: Palette, sombre: Palette, nappes?: Theme["nappes"]): Theme => ({ id, nom, palettes: { clair, sombre }, nappes });

const terminal = (id: string, nom: () => string, clair: Palette, sombre: Palette): Theme => ({ ...theme(id, nom, clair, sombre), terminal: true });

export const THEMES: Theme[] = [
  { id: THEME_CARNET, nom: () => "Carnet" },
  theme("moka", () => tr("Moka"),
    "eff1f5 e6e9ef 4c4f69 6c6f85 8839ef d20f39 fe640b df8e1d 40a02b 179299 1e66f5 8839ef",
    "1e1e2e 181825 cdd6f4 a6adc8 cba6f7 f38ba8 fab387 f9e2af a6e3a1 94e2d5 89b4fa cba6f7"),
  theme("banquise", () => tr("Banquise"),
    "f5f7fa e9edf3 2e3440 5b677d 4a76a8 b04a56 bf6a4c a88232 5f8a48 3f8c8a 4a76a8 95648c",
    "2e3440 292e39 e5e9f0 a9b3c5 88c0d0 e08a93 d9977f ebcb8b a3be8c 8fbcbb 88a9cc c49bbd"),
  theme("brique", () => tr("Brique"),
    "fbf1c7 f2e5bc 3c3836 766a60 af3a03 9d0006 af3a03 b57614 79740e 427b58 076678 8f3f71",
    "282828 1f2021 ebdbb2 a99a86 fe8019 fb4934 fe8019 fabd2f b8bb26 8ec07c 83a598 d3869b"),
  theme("lagune", () => tr("Lagune"),
    "fdf6e3 f1ead6 3f565e 6b7c82 268bd2 dc322f cb4b16 b58900 859900 2aa198 268bd2 6c71c4",
    "002b36 073642 c9d3d3 8fa3a6 2aa198 ef6a67 e07a4a d0a215 a3b520 3fbdb3 4ba3e0 9296dc"),
  theme("bruyere", () => tr("Bruyère"),
    "faf4ed f2e9e1 575279 797593 b4637a b4637a d7827e ea9d34 4f8064 56949f 286983 907aa9",
    "191724 1f1d2e e0def4 9f9bb8 ebbcba eb6f92 ebbcba f6c177 95c5a5 9ccfd8 6fa9c4 c4a7e7"),
  theme("sous-bois", () => tr("Sous-bois"),
    "fbf5e4 f1ecd6 4b585f 748077 6f8a1c e05a55 e07b3a c99a1e 7d931a 35a77c 3a94c5 cc6bab",
    "2d353b 272e33 d3c6aa 9da9a0 a7c080 e67e80 e69875 dbbc7f a7c080 83c092 7fbbb3 d699b6"),
  theme("minuit", () => tr("Minuit"),
    "e9eaf0 dcdee7 343b58 5f6684 2e7de9 c64343 b15c00 8c6c3e 587539 007197 2e7de9 7847bd",
    "1a1b26 16161e c0caf5 8a93b8 7aa2f7 f7768e ff9e64 e0af68 9ece6a 7dcfff 7aa2f7 bb9af7"),
  theme("crepuscule", () => tr("Crépuscule"),
    "fdfaf3 f1ecdf 2c2838 6c664b 7a4fd0 cb3a2a a34d14 846e15 14710a 036a96 4a5fc0 a3144d",
    "282a36 21222c f8f8f2 a5aac5 bd93f9 ff6e6e ffb86c f1fa8c 50fa7b 8be9fd 9db4ff ff79c6"),
  theme("estampe", () => tr("Estampe"),
    "f7f1d9 ebe3c4 43436c 716e61 4d699b c84053 cc6d00 77713f 6f894e 4e8ca2 4d699b 766b90",
    "1f1f28 16161d dcd7ba a09c86 7e9cd8 e46876 ffa066 e6c384 98bb6c 7aa89f 7e9cd8 a892c8"),
  theme("abricot", () => tr("Abricot"),
    "fcfcfc f3f4f5 454b52 7a8087 f2811d f07171 fa8d3e d99a17 6f9a00 4cbf99 399ee6 a37acc",
    "0d1017 131721 d0cec7 8a919c e6b450 f07178 ff8f40 ffb454 aad94c 95e6cb 59c2ff d2a6ff"),
  theme("atelier", () => tr("Atelier"),
    "fafafa f0f0f1 383a42 70727a 4078f2 e45649 c1701a b98500 50a14f 0184bc 4078f2 a626a4",
    "282c34 21252b c5cad4 8f96a3 61afef e06c75 d19a66 e5c07b 98c379 56b6c2 61afef c678dd"),
  theme("encre", () => tr("Encre"),
    "fffcf0 f2f0e5 100f0f 6f6e69 24837b af3029 bc5215 ad8301 66800b 24837b 205ea6 5e409d",
    "100f0f 1c1b1a cecdc3 98968f 3aa99f d14d41 da702c d0a215 879a39 3aa99f 4385be 8b7ec8"),
  theme("hibou", () => tr("Hibou"),
    "fbfbfb f0f0f0 403f53 72748a 0c969b d3423e bc5454 c08a00 08916a 0c969b 4876d6 994cc3",
    "011627 0b2136 d6deeb 8ba2b5 7fdbca ff5874 f78c6c ecc48d addb67 7fdbca 82aaff c792ea"),
  theme("craie", () => tr("Craie"),
    "ffffff f6f6f6 2a2a2a 707070 4a4a4a 8c4a4a 8a6040 7d6c35 547048 47716f 4c6485 6d5785",
    "1f1f1f 272727 dcdcdc 9c9c9c c8c8c8 d29a9a d0ab8c cfc08e a5c098 9ac2c0 9fb6d4 bba8d2"),
  theme("neon", () => tr("Néon"),
    "fdf6fb f5e8f2 3b2350 7a6188 d6249f d1254f c65a11 a37b00 128a5c 0b88a3 4b5fd6 9a35c9",
    "241b2f 1d1626 f4eef9 a99bbd ff7edb fe5f6a ff8b39 fede5d 72f1b8 36f9f6 7fb0ff c792ff"),
  theme("tropiques", () => tr("Tropiques"),
    "fbfaf4 f0eee3 33342c 74736a 5f8c00 d81e61 cc6a0c a18a00 5f8c00 1a8fae 1a8fae 7d56d6",
    "272822 1f201b f8f8f2 a9a797 a6e22e f92672 fd971f e6db74 a6e22e 66d9ef 66d9ef ae81ff"),
  theme("abysse", () => tr("Abysse"),
    "f7fafb eaf0f2 33434c 687b85 00897b d64545 d9733a b98a00 4f8f3c 1a94a6 4a72c9 8a55c0",
    "0f111a 0b0d14 ccd3e8 858daa 80cbc4 f07178 f78c6c ffcb6b c3e88d 89ddff 82aaff c792ea"),
  theme("sepia", () => tr("Sépia"),
    "f8f0e0 eee3cd 4a3a2a 7d6a55 9a5b2c a83c32 b2601f 97731a 64752c 3f7a72 4b6a92 85527a",
    "2a2119 231b14 e6d8c3 ab9a84 d9a066 e07a66 e09a5c dcb96a adb870 8fbdb0 98b0cf c79bbd"),
  theme("contraste", () => tr("Contraste élevé"),
    "ffffff f2f2f2 000000 3d3d3d 0040c0 a80000 8f3a00 6b5000 005c00 00566b 0040c0 6a00a8",
    "000000 0d0d0d ffffff cfcfcf ffd60a ff8f8f ffb570 ffe566 8cf08c 7ff0ff 9cc4ff e0a8ff"),
  theme("braise", () => tr("Braise"),
    "fdf7f2 f7e9df 46302a 86695c c4541a b83a30 c4541a a87414 6b7a2a 1f8a84 2f7f96 8a4f9e",
    "14100f 1a100c e8ded6 a08c80 e8843c e0605a f0904a e8b85a a8b86a 5fc9c0 6fc4d0 b89af0",
    { clair: ["#f0a878", "#f5cf9a"], sombre: ["#8a3a14", "#5a3a10"] }),
  theme("aurore", () => tr("Aurore"),
    "f5fbf9 e6f3ef 26403c 5f7a76 0f8a66 c04458 c06a30 9a8010 2a8a50 0f8a8a 3070b8 7a50b8",
    "0c1418 0d1a1e d8e8e4 8ba5a3 5fe0b0 f07f8f f0a070 e8d27a 7fe0a0 66dcd8 7ab8f5 b898f5",
    { clair: ["#9fe0c8", "#cdbff0"], sombre: ["#1f7a5c", "#4a3a8a"] }),
  theme("nebuleuse", () => tr("Nébuleuse"),
    "faf7fd f0e8f7 382c50 75688e 9a3cc0 c0385e c0652e 967610 2f8554 1a82a0 4a62c8 8a48c8",
    "100e1a 140f22 e4def2 9a90b8 e08af0 f57a9a f5a07a f0d080 90dca8 7fd8f0 8aa8f8 c89af8",
    { clair: ["#e0b0ec", "#b4c6f5"], sombre: ["#6a2a7a", "#24408a"] }),
  terminal("phosphore", () => tr("Phosphore"),
    "f7faf4 eaf2e6 17351d 55705a 14803a a83a2a 8a6412 7a7010 14803a 137a6c 2a6a86 5a6a1a",
    "050a06 081009 b6f5c0 6fa87a 39ff6a ff6b5e d8e05a e6f06a 39ff6a 5ff0c0 7fe0a0 a8ff60"),
  terminal("ambre", () => tr("Ambre"),
    "fdf8ec f5ecd6 40300f 7d6a42 a86200 b03a20 a86200 8f7000 6a7420 2a7a70 4a6a8a 9a5030",
    "0c0803 140d05 ffd08a b08a50 ffb000 ff7a4a ffb000 ffd75a d8c050 f0c890 ffc870 ff9a40"),
  terminal("intrusion", () => tr("Intrusion"),
    "fbf6f6 f3e8e8 3a1a1c 7d5f61 c01828 c01828 b0501a 8f6a10 3f7a40 20788a 3a62a0 8a3a7a",
    "0a0607 120a0b ecd6d6 a07c7e ff3b4a ff3b4a ff8a4a f0c060 8fd88a 6ad0dc 8ab4f0 f07ab8"),
  terminal("reseau", () => tr("Réseau"),
    "f5fafc e6f0f5 152c3a 56707e 007a9e c02468 b85a1a 8a7510 1a8060 007a9e 2a5ec0 b0208a",
    "04080f 070e18 c4ecf8 6f9ab0 00e5ff ff4f8b ff9a5a f5e663 4dffb0 00e5ff 6aa8ff ff5fd2"),
];

/** Les thèmes par famille, dans l'ordre de la fenêtre « Apparence ». */
export const FAMILLES: { nom: () => string; themes: Theme[] }[] = [
  { nom: () => tr("Classiques"), themes: THEMES.filter((t) => !t.nappes && !t.terminal) },
  { nom: () => tr("Nuageux"), themes: THEMES.filter((t) => t.nappes) },
  { nom: () => tr("Terminal"), themes: THEMES.filter((t) => t.terminal) },
];

export const themeDe = (id: string | null | undefined, personnels: Theme[] = []): Theme =>
  [...THEMES, ...personnels].find((t) => t.id === id) ?? THEMES[0];

/** Contraste minimal d'un texte : celui que le W3C demande pour un texte de taille courante. */
export const CONTRASTE_TEXTE = 4.5;

/** Opacité de la texture : franche dans la barre latérale, discrète sous le texte de la note. */
export const TEXTURE_LATERALE = 0.5;
export const TEXTURE_PAGE = 0.2;
export const TRAME = 0.06;
/** Part de la couleur du texte dans le fond du code. */
const VOILE_CODE = 0.045;

/** Variables CSS d'un thème, ou `null` quand ce sont les couleurs de « Carnet », écrites dans `app.css`. */
export function variables(theme: Theme, sombre: boolean): Record<string, string> | null {
  const mode = sombre ? "sombre" : "clair";
  const palette = theme.palettes?.[mode];
  if (!palette) return null;
  const [fond, lateral, texte, discret, accent, rouge, orange, jaune, vert, cyan, bleu, violet] = palette.split(" ").map((c) => `#${c}`);
  const flottant = sombre ? melanger(fond, texte, 0.06) : melanger(fond, "#ffffff", 0.5);
  const survol = melanger(lateral, texte, 0.07);
  const actif = melanger(lateral, accent, sombre ? 0.24 : 0.18);
  const codeFond = melanger(fond, texte, VOILE_CODE);
  const erreurFond = melanger(fond, rouge, 0.16);
  const nappes = theme.nappes?.[mode];
  const avecTrame = (couleur: string) => (theme.terminal ? [couleur, melanger(couleur, accent, TRAME)] : [couleur]);
  const pages = nappes ? extremes(fond, nappes, TEXTURE_PAGE) : avecTrame(fond);
  const cotes = nappes ? extremes(lateral, nappes, TEXTURE_LATERALE) : avecTrame(lateral);
  const surFonds = (couleur: string) => lisible(couleur, [...pages, ...cotes, flottant, survol, actif], CONTRASTE_TEXTE);
  const code = (couleur: string) => lisible(couleur, [codeFond, ...pages, ...pages.map((page) => melanger(page, texte, VOILE_CODE))], CONTRASTE_TEXTE);
  const accentLisible = surFonds(accent);
  return {
    "--fond": fond,
    "--fond-lateral": lateral,
    "--fond-flottant": flottant,
    "--fond-survol": survol,
    "--fond-actif": actif,
    "--bord": melanger(lateral, texte, 0.14),
    "--texte": surFonds(texte),
    "--texte-discret": surFonds(discret),
    "--accent": accentLisible,
    "--accent-texte": lisible(fond, [accentLisible], CONTRASTE_TEXTE),
    "--accent-doux": transparente(accent, 0.15),
    "--dossier": jaune,
    "--succes": vert,
    "--attente": orange,
    "--code-fond": codeFond,
    "--code-voile": transparente(texte, VOILE_CODE),
    "--code-en-ligne": code(rouge),
    "--code-motcle": code(violet),
    "--code-chaine": code(vert),
    "--code-commentaire": code(discret),
    "--code-nombre": code(orange),
    "--code-type": code(cyan),
    "--code-fonction": code(bleu),
    "--code-propriete": code(jaune),
    "--code-variable": code(texte),
    "--erreur-fond": erreurFond,
    "--erreur-texte": lisible(rouge, [erreurFond, fond], CONTRASTE_TEXTE),
    "--erreur-bord": melanger(fond, rouge, 0.45),
    ...(theme.terminal && {
      "--police": "var(--police-code)",
      // En clair, un papier d'imprimante : une note sur deux est teintée, sans jamais couper un texte.
      ...(sombre ? { "--texture-laterale": trame(accent, TRAME), "--texture-page": trame(accent, TRAME) } : { "--rangee": transparente(accent, TRAME) }),
    }),
    ...(nappes && { "--texture-laterale": texture(nappes, TEXTURE_LATERALE), "--texture-page": texture(nappes, TEXTURE_PAGE) }),
  };
}
