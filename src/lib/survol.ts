// Aperçu d'une note au survol d'un lien : ce qu'on en montre et où.

import { finEntete } from "./trous";

const LIGNES_MAX = 60;

/**
 * Début d'une note, en-tête compris : ses soixante premières lignes de texte. Un bloc de code coupé
 * est refermé, pour que la suite ne passe pas pour du code.
 */
export function debutDeNote(texte: string, lignesMax = LIGNES_MAX): string {
  const entete = finEntete(texte);
  const lignes = texte.slice(entete).split("\n");
  if (lignes.length <= lignesMax) return texte;
  const gardees = lignes.slice(0, lignesMax);
  let cloture: string | null = null;
  for (const ligne of gardees) {
    const barriere = /^\s*(`{3,}|~{3,})/.exec(ligne)?.[1];
    if (!barriere) continue;
    if (!cloture) cloture = barriere;
    else if (barriere[0] === cloture[0] && barriere.length >= cloture.length) cloture = null;
  }
  return texte.slice(0, entete) + [...gardees, ...(cloture ? [cloture] : []), "", "..."].join("\n");
}

export interface Cadre {
  gauche: number;
  /** Bord haut, ou bord bas quand l'aperçu se place au-dessus du lien. */
  haut?: number;
  bas?: number;
  hauteurMax: number;
}

/** Place de l'aperçu : sous le lien, ou au-dessus s'il y a plus de place, sans sortir de la fenêtre. */
export function placer(lien: { left: number; top: number; bottom: number }, fenetre: { largeur: number; hauteur: number }, largeur: number): Cadre {
  const marge = 10;
  const ecart = 6;
  const dessous = fenetre.hauteur - lien.bottom - ecart - marge;
  const dessus = lien.top - ecart - marge;
  const gauche = Math.max(marge, Math.min(lien.left, fenetre.largeur - largeur - marge));
  if (dessous >= 260 || dessous >= dessus) return { gauche, haut: lien.bottom + ecart, hauteurMax: Math.min(360, dessous) };
  return { gauche, bas: fenetre.hauteur - lien.top + ecart, hauteurMax: Math.min(360, dessus) };
}
