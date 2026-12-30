// Apparence choisie : un thème, et le mode clair, sombre ou celui du système. Le choix reste sur
// l'appareil. Le mode est demandé au système pour la fenêtre : `prefers-color-scheme` le suit.

import { getCurrentWindow } from "@tauri-apps/api/window";
import { mobile } from "./plateforme";
import { THEME_CARNET, themeDe, variables } from "./themes";

export type Mode = "systeme" | "clair" | "sombre";
export interface Apparence {
  theme: string;
  mode: Mode;
}

const CLE = "apparence";
/** Envoyé à la fenêtre quand les couleurs affichées viennent de changer. */
export const APPARENCE_CHANGEE = "apparence-changee";

/** Choix enregistré. Ce qui est illisible ou inconnu redonne le réglage de départ. */
export function lireApparence(texte = localStorage.getItem(CLE)): Apparence {
  let lu: Partial<Apparence> | null = null;
  try {
    lu = JSON.parse(texte ?? "null") as Partial<Apparence> | null;
  } catch {
    // Réglage abîmé : celui de départ.
  }
  return { theme: themeDe(lu?.theme).id, mode: lu?.mode === "clair" || lu?.mode === "sombre" ? lu.mode : "systeme" };
}

const media = () => (typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null);
export const enSombre = (): boolean => media()?.matches ?? false;

let posees: string[] = [];

function poserCouleurs() {
  const style = document.documentElement.style;
  const couleurs = variables(themeDe(lireApparence().theme), enSombre()) ?? {};
  for (const nom of posees) if (!(nom in couleurs)) style.removeProperty(nom);
  for (const [nom, valeur] of Object.entries(couleurs)) style.setProperty(nom, valeur);
  posees = Object.keys(couleurs);
  window.dispatchEvent(new Event(APPARENCE_CHANGEE));
}

/** Un téléphone suit toujours son système, dont dépend la couleur de l'heure et de la batterie. */
async function poserMode(mode: Mode) {
  if (mobile) return;
  await getCurrentWindow().setTheme(mode === "systeme" ? null : mode === "sombre" ? "dark" : "light");
}

export async function choisirApparence(choix: Apparence): Promise<void> {
  const modeAvant = lireApparence().mode;
  localStorage.setItem(CLE, JSON.stringify(choix));
  poserCouleurs();
  if (choix.mode !== modeAvant) await poserMode(choix.mode);
}

/** Au lancement de chaque fenêtre : pose les couleurs, puis suit le système et l'autre fenêtre. */
export function suivreApparence(): void {
  poserCouleurs();
  const { mode } = lireApparence();
  if (mode !== "systeme") void poserMode(mode).catch(() => {});
  media()?.addEventListener("change", poserCouleurs);
  window.addEventListener("storage", (e) => {
    if (e.key === CLE) poserCouleurs();
  });
}

/** Ce qu'il faut pour dessiner un diagramme aux couleurs affichées, ou en clair pour un document. */
export function couleursDiagramme(clair: boolean): { cle: string; theme: "default" | "dark" | "base"; couleurs: Record<string, string | boolean> } {
  const sombre = !clair && enSombre();
  const { theme } = lireApparence();
  const v = clair ? null : variables(themeDe(theme), sombre);
  if (!v) return { cle: `${THEME_CARNET}-${sombre}`, theme: sombre ? "dark" : "default", couleurs: {} };
  return {
    cle: `${theme}-${sombre}`,
    theme: "base",
    couleurs: {
      darkMode: sombre,
      background: v["--fond"],
      primaryColor: v["--fond-actif"],
      primaryTextColor: v["--texte"],
      primaryBorderColor: v["--accent"],
      secondaryColor: v["--fond-survol"],
      tertiaryColor: v["--fond-lateral"],
      lineColor: v["--texte-discret"],
      textColor: v["--texte"],
      noteBkgColor: v["--code-fond"],
      noteTextColor: v["--texte"],
      noteBorderColor: v["--bord"],
    },
  };
}
