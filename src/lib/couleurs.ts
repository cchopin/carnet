// Calculs sur les couleurs `#rrggbb` des thèmes : mélange et contraste.

type Rvb = [number, number, number];

const lire = (couleur: string): Rvb => [1, 3, 5].map((i) => parseInt(couleur.slice(i, i + 2), 16)) as Rvb;

/** `part` de `b` dans `a` : 0 donne `a`, 1 donne `b`. */
export function melanger(a: string, b: string, part: number): string {
  const [de, vers] = [lire(a), lire(b)];
  return "#" + de.map((v, i) => Math.round(v + (vers[i] - v) * part).toString(16).padStart(2, "0")).join("");
}

export function transparente(couleur: string, opacite: number): string {
  return `rgba(${lire(couleur).join(", ")}, ${opacite})`;
}

function luminance(couleur: string): number {
  const [r, v, b] = lire(couleur).map((n) => {
    const c = n / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * v + 0.0722 * b;
}

/** Rapport de contraste entre deux couleurs, de 1 à 21, selon la définition du W3C. */
export function contraste(a: string, b: string): number {
  const [clair, fonce] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (clair + 0.05) / (fonce + 0.05);
}

/** `couleur`, rapprochée du noir ou du blanc juste assez pour se lire sur tous les `fonds`. */
export function lisible(couleur: string, fonds: string[], rapport: number): string {
  const vers = contraste("#ffffff", fonds[0]) > contraste("#000000", fonds[0]) ? "#ffffff" : "#000000";
  for (let part = 0; part < 1; part += 0.02) {
    const essai = melanger(couleur, vers, part);
    if (fonds.every((fond) => contraste(essai, fond) >= rapport)) return essai;
  }
  return vers;
}
