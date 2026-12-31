// Mode présentation : une note découpée en diapositives.

import { finEntete, remplirNote } from "./trous";

/**
 * Diapositives d'une note. Une note qui contient des filets `---` se découpe à ces filets, et à eux
 * seuls ; sinon, à chaque titre de niveau 1 ou 2. Rien n'est coupé dans un bloc de code.
 */
export function diapositives(texte: string): string[] {
  const rempli = remplirNote(texte);
  const lignes = rempli.slice(finEntete(rempli)).split("\n");
  const natures: ("filet" | "titre" | null)[] = [];
  let cloture: string | null = null;
  lignes.forEach((ligne, i) => {
    const barriere = /^\s{0,3}(`{3,}|~{3,})/.exec(ligne)?.[1];
    const code = cloture !== null || barriere !== undefined;
    if (barriere && !cloture) cloture = barriere;
    else if (barriere && cloture && barriere[0] === cloture[0] && barriere.length >= cloture.length) cloture = null;
    // Des tirets collés sous un texte en font un titre : ce n'est pas un filet.
    const filet = /^ {0,3}(?:-[ \t]*){3,}$/.test(ligne) && (lignes[i - 1] ?? "").trim() === "";
    natures.push(code ? null : filet ? "filet" : /^#{1,2}\s/.test(ligne) ? "titre" : null);
  });
  const coupe = natures.includes("filet") ? "filet" : "titre";
  const diapos: string[][] = [[]];
  lignes.forEach((ligne, i) => {
    if (natures[i] === coupe) diapos.push(coupe === "titre" ? [ligne] : []);
    else diapos[diapos.length - 1].push(ligne);
  });
  return diapos.map((d) => d.join("\n").trim()).filter((d) => d !== "");
}

/** Vrai pour une diapositive qui ne porte qu'un titre et peu de texte : elle se présente en grand, au centre. */
export function estOuverture(diapo: string): boolean {
  const lignes = diapo.split("\n").filter((l) => l.trim() !== "");
  return /^#{1,2}\s/.test(lignes[0] ?? "") && lignes.length <= 3 && lignes.slice(1).every((l) => !/^\s*([-*+>|`~#]|\d+[.)]|!\[)/.test(l));
}
