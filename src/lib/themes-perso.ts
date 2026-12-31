// Thèmes personnels : un fichier JSON écrit à la main, importé depuis la fenêtre « Apparence ».
// Le fichier peut venir d'un inconnu : seules des couleurs `#rrggbb` et un nom court en sont gardés.
// Son format, dont les clés sont en anglais dans les deux langues, est décrit dans docs/themes.md.

import { contraste } from "./couleurs";
import { tr } from "./langue";
import type { Nappes } from "./textures";
import { CONTRASTE_TEXTE, themeDe, variables, type Theme } from "./themes";

/** Dans l'ordre des palettes de `themes.ts`. */
const COULEURS = ["background", "sidebar", "text", "muted", "accent", "error", "number", "property", "string", "type", "function", "keyword"];
/** Noms de la 0.9.0, encore acceptés : des thèmes ont pu être écrits et gardés avec eux. */
const ANCIENS_NOMS: Record<string, string> = { error: "red", number: "orange", property: "yellow", string: "green", type: "cyan", function: "blue", keyword: "purple" };
const MODES = [["clair", "light"], ["sombre", "dark"]] as const;

/** Clé du stockage local, suivie par toutes les fenêtres. */
export const CLE_THEMES = "themes-perso";
const TAILLE_MAX = 64 * 1024;
const NOMBRE_MAX = 50;
const NOM_MAX = 40;

/** Le thème « Carnet » en douze couleurs, pour servir de point de départ. Tirées de `app.css`. */
export const PALETTES_CARNET = {
  clair: "ffffff f5f4f1 1f2328 6c7179 2f66ad a03a52 b5560b 9a4a00 2f7d32 0b6e99 2459c2 a626a4",
  sombre: "1c1d21 232429 e4e5e9 9a9da6 7fb2ee f09bb0 e0a36a e6b673 9bcf8a 7cc7e8 8db4ff d19ae6",
};

type Objet = Record<string, unknown>;
const estObjet = (v: unknown): v is Objet => typeof v === "object" && v !== null && !Array.isArray(v);

function couleur(valeur: unknown, endroit: string): string {
  if (typeof valeur === "string" && /^#[0-9a-f]{6}$/i.test(valeur)) return valeur.toLowerCase();
  throw new Error(tr("{0} : une couleur comme #1a2b3c est attendue", endroit));
}

function lirePalette(valeur: unknown, mode: string): string | undefined {
  if (valeur === undefined) return undefined;
  if (!estObjet(valeur)) throw new Error(tr("{0} : une liste de couleurs est attendue", mode));
  return COULEURS.map((nom) => {
    const ancien = ANCIENS_NOMS[nom];
    const cle = ancien && !(nom in valeur) && ancien in valeur ? ancien : nom;
    return couleur(valeur[cle], `${mode}.${cle}`).slice(1);
  }).join(" ");
}

function lireNappes(valeur: unknown, mode: string): Nappes | undefined {
  if (valeur === undefined) return undefined;
  if (!Array.isArray(valeur) || valeur.length !== 2) throw new Error(tr("{0} : deux couleurs sont attendues", `clouds.${mode}`));
  return [couleur(valeur[0], `clouds.${mode}`), couleur(valeur[1], `clouds.${mode}`)];
}

/** Lit un thème déjà décodé. Lève une erreur qui dit quoi corriger. */
function lireTheme(source: unknown): Theme {
  if (!estObjet(source)) throw new Error(tr("Ce fichier n'est pas un thème de Carnet"));
  // Les caractères de contrôle pourraient déguiser le nom affiché.
  const nom = typeof source.name === "string" ? source.name.replace(/\p{C}/gu, "").trim() : "";
  if (!nom || nom.length > NOM_MAX) throw new Error(tr("name : un nom de 1 à {0} caractères est attendu", NOM_MAX));
  const palettes = { clair: lirePalette(source.light, "light"), sombre: lirePalette(source.dark, "dark") };
  if (!palettes.clair && !palettes.sombre) throw new Error(tr("Le thème doit contenir « light », « dark » ou les deux"));
  const nuages = estObjet(source.clouds) ? source.clouds : null;
  const nappes = nuages ? { clair: lireNappes(nuages.light, "light"), sombre: lireNappes(nuages.dark, "dark") } : undefined;
  return { id: `perso:${nom.toLowerCase()}`, nom: () => nom, palettes, nappes, terminal: source.terminal === true };
}

/** Les textes sont ajustés aux fonds, sauf quand aucun texte ne peut se lire à la fois sur tous. */
function verifierLisible(theme: Theme) {
  for (const [mode, cle] of MODES) {
    const v = variables(theme, mode === "sombre");
    if (!v) continue;
    const fonds = ["--fond", "--fond-lateral", "--fond-flottant", "--fond-survol", "--fond-actif"];
    const textes = ["--texte", "--texte-discret", "--accent"];
    if (fonds.some((fond) => textes.some((texte) => contraste(v[texte], v[fond]) < CONTRASTE_TEXTE)))
      throw new Error(tr("{0} : aucun texte ne se lit à la fois sur « background » et « sidebar ». Prenez deux fonds clairs, ou deux fonds sombres.", cle));
  }
}

/** Thème au format du fichier, pour l'enregistrer ou en faire un nouveau. */
export function versFichier(theme: Theme): string {
  const { clair, sombre } = theme.palettes ?? PALETTES_CARNET;
  const nommer = (palette?: string) => palette && Object.fromEntries(palette.split(" ").map((c, i) => [COULEURS[i], `#${c}`]));
  const { nappes, terminal } = theme;
  const contenu = {
    name: theme.nom(),
    light: nommer(clair),
    dark: nommer(sombre),
    clouds: nappes && { light: nappes.clair, dark: nappes.sombre },
    terminal: terminal || undefined,
  };
  return JSON.stringify(contenu, null, 2) + "\n";
}

/** Nom proposé pour le fichier, sans rien qu'un système refuserait. */
export function nomDeFichier(theme: Theme): string {
  const nom = theme.nom().normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `theme-${nom || "carnet"}.json`;
}

/** Thèmes importés sur cet appareil. Ce qui est abîmé est ignoré. */
export function themesPerso(): Theme[] {
  try {
    const lus: unknown = JSON.parse(localStorage.getItem(CLE_THEMES) ?? "[]");
    if (!Array.isArray(lus)) return [];
    return lus.flatMap((source) => {
      try {
        return [lireTheme(source)];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}

export const themeChoisi = (id: string | null | undefined): Theme => themeDe(id, themesPerso());

const garder = (themes: Theme[]) =>
  localStorage.setItem(CLE_THEMES, JSON.stringify(themes.map((t): unknown => JSON.parse(versFichier(t)))));

/** Ajoute le thème, ou remplace celui du même nom. */
export async function importerTheme(fichier: File): Promise<Theme> {
  if (fichier.size > TAILLE_MAX) throw new Error(tr("Ce fichier n'est pas un thème de Carnet"));
  let source: unknown;
  try {
    source = JSON.parse((await fichier.text()).replace(/^\uFEFF/, ""));
  } catch {
    throw new Error(tr("Ce fichier n'est pas du JSON valide : vérifiez les virgules et les guillemets"));
  }
  const theme = lireTheme(source);
  verifierLisible(theme);
  const themes = themesPerso();
  const place = themes.findIndex((t) => t.id === theme.id);
  if (place >= 0) themes[place] = theme;
  else if (themes.length >= NOMBRE_MAX) throw new Error(tr("Carnet garde {0} thèmes personnels au plus : retirez-en un", NOMBRE_MAX));
  else themes.push(theme);
  garder(themes);
  return theme;
}

export const retirerTheme = (id: string): void => garder(themesPerso().filter((t) => t.id !== id));
