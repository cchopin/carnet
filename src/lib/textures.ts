// Texture de fond d'un thème : deux nappes de couleur nuageuses, dessinées en SVG par le moteur
// d'affichage. Aucune image n'est fournie ni téléchargée.

import { melanger, transparente } from "./couleurs";

/** Les deux couleurs `#rrggbb` des nappes. */
export type Nappes = [string, string];

/** Côté du motif, en pixels. Il se répète sans raccord visible. */
const COTE = 900;

const canal = (couleur: string, i: number) => (parseInt(couleur.slice(i, i + 2), 16) / 255).toFixed(3);

/** Une nappe : un bruit dont seule l'opacité est gardée, de 0 à `opacite` et jamais plus. */
function nappe(couleur: string, graine: number, opacite: number): string {
  const teinte = [1, 3, 5].map((i) => `0 0 0 0 ${canal(couleur, i)}`).join(" ");
  return (
    `<filter id="n${graine}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="0.005 0.011" numOctaves="4" seed="${graine}" stitchTiles="stitch"/>` +
    `<feColorMatrix values="${teinte} 1 0 0 0 0"/>` +
    `<feComponentTransfer><feFuncA type="table" tableValues="0 0 0 ${opacite * 0.35} ${opacite} ${opacite} ${opacite}"/></feComponentTransfer>` +
    `</filter><rect width="100%" height="100%" filter="url(#n${graine})"/>`
  );
}

/** Valeur de `background-image`. */
export function texture(nappes: Nappes, opacite: number): string {
  const dessin = nappes.map((couleur, i) => nappe(couleur, 7 + i * 16, opacite)).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${COTE}" height="${COTE}">${dessin}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** Lignes d'un écran cathodique, ou bandes d'un papier d'imprimante en version claire. */
export function trame(couleur: string, opacite: number, sombre: boolean): string {
  const [ligne, pas] = sombre ? [1, 3] : [22, 44];
  return `repeating-linear-gradient(${transparente(couleur, opacite)} 0 ${ligne}px, transparent ${ligne}px ${pas}px)`;
}

/** Couleurs les plus éloignées de `fond` que la texture peut donner : un texte doit s'y lire aussi. */
export function extremes(fond: string, [a, b]: Nappes, opacite: number): string[] {
  const avecA = melanger(fond, a, opacite);
  return [fond, avecA, melanger(fond, b, opacite), melanger(avecA, b, opacite)];
}
