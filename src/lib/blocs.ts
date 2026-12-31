// Blocs de code d'une note, prêts à copier : trous remplis, sans leurs accents graves.

import { Marked, type Tokens } from "marked";
import { champsDeclares, finEntete, remplirTrous, valeursDe, type Rempli } from "./trous";

const lecteur = new Marked({ gfm: true });

export function blocsDeCode(note: string): Rempli[] {
  const valeurs = valeursDe(champsDeclares(note));
  const blocs: Rempli[] = [];
  lecteur.walkTokens(lecteur.lexer(note.slice(finEntete(note))), (jeton) => {
    if (jeton.type === "code") blocs.push(remplirTrous((jeton as Tokens.Code).text, valeurs));
  });
  return blocs;
}
