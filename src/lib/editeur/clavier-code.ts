// Clavier dans un bloc de code : le refermer dès son ouverture, et en sortir.

import { ensureSyntaxTree, syntaxTree } from "@codemirror/language";
import { type EditorState, type Extension, type Line, Prec, type TransactionSpec } from "@codemirror/state";
import { type Command, keymap } from "@codemirror/view";
import type { SyntaxNode } from "@lezer/common";

/** Temps laissé à l'analyse d'une longue note, en millisecondes : une touche ne doit pas attendre. */
const PATIENCE = 50;
const CLOTURE = /^[\s>]*(?:(?:[-*+]|\d+[.)])\s+)*(?:`{3,}|~{3,})/;

interface Bloc {
  noeud: SyntaxNode;
  premiere: Line;
  /** Ligne des accents graves de fin, ou `null` si le bloc n'est pas refermé. */
  fermeture: Line | null;
  /** Début des lignes du bloc : retrait d'une liste, « > » d'une citation. */
  retrait: string;
  marque: string;
}

/** Bloc de code du curseur, sans rien de sélectionné. */
function blocDuCurseur(etat: EditorState): Bloc | null {
  const { ranges, main } = etat.selection;
  if (ranges.length !== 1 || !main.empty || etat.readOnly) return null;
  const arbre = ensureSyntaxTree(etat, etat.doc.length, PATIENCE) ?? syntaxTree(etat);
  let noeud: SyntaxNode | null = arbre.resolveInner(main.head, -1);
  while (noeud && noeud.name !== "FencedCode") noeud = noeud.parent;
  if (!noeud) return null;
  const [ouverture, fin] = noeud.getChildren("CodeMark");
  const premiere = etat.doc.lineAt(ouverture.from);
  return {
    noeud,
    premiere,
    fermeture: fin ? etat.doc.lineAt(fin.from) : null,
    retrait: premiere.text.slice(0, ouverture.from - premiere.from).replace(/[^\s>]/g, " "),
    marque: etat.sliceDoc(ouverture.from, ouverture.to),
  };
}

/**
 * Vrai si le bloc vient d'être ouvert. Au-dessus d'autres blocs, il prend pour fermeture l'ouverture
 * du suivant : il reste alors, à partir de lui, un nombre impair de lignes d'accents graves.
 */
function aRefermer(etat: EditorState, bloc: Bloc): boolean {
  if (!bloc.fermeture) return true;
  let clotures = 0;
  for (let n = bloc.premiere.number; n <= etat.doc.lines; n++) if (CLOTURE.test(etat.doc.line(n).text)) clotures++;
  return clotures % 2 === 1;
}

/** Entrée au bout de la ligne qui ouvre un bloc : écrit la fermeture, curseur entre les deux. */
export function refermer(etat: EditorState): TransactionSpec | null {
  const bloc = blocDuCurseur(etat);
  const { head } = etat.selection.main;
  if (!bloc || head !== bloc.premiere.to || !aRefermer(etat, bloc)) return null;
  // Le texte qui suit devient le contenu d'un bloc jamais refermé : il en ressort.
  const debut = `\n${bloc.retrait}`;
  return { changes: { from: head, insert: `${debut}${debut}${bloc.marque}` }, selection: { anchor: head + debut.length } };
}

/** Place le curseur sous le bloc, refermé au besoin après `derniere`. Les lignes de `vides` à `derniere` sont retirées. */
function sortir(etat: EditorState, bloc: Bloc, derniere: Line, vides?: Line): TransactionSpec {
  const { doc } = etat;
  const saut = `\n${bloc.retrait}`;
  const de = vides ? vides.from - 1 : derniere.to;
  if (!bloc.fermeture) {
    const insert = `${saut}${bloc.marque}${saut}`;
    return { changes: { from: de, to: derniere.to, insert }, selection: { anchor: de + insert.length } };
  }
  const { fermeture } = bloc;
  const retires = derniere.to - de;
  const suivante = fermeture.number < doc.lines ? doc.line(fermeture.number + 1) : null;
  const retrait = { from: de, to: derniere.to };
  if (suivante && !suivante.text.replace(/[\s>]/g, "")) return { changes: retrait, selection: { anchor: suivante.to - retires } };
  return { changes: [retrait, { from: fermeture.to, insert: saut }], selection: { anchor: fermeture.to - retires + saut.length } };
}

/** Cmd+Entrée : sort du bloc, où que soit le curseur. */
export function sortirDuBloc(etat: EditorState): TransactionSpec | null {
  const bloc = blocDuCurseur(etat);
  return bloc && sortir(etat, bloc, etat.doc.lineAt(etat.selection.main.head));
}

/** Entrée sur la seconde de deux lignes vides, à la fin du bloc : en sort, sans ces lignes. */
export function sortirParLignesVides(etat: EditorState): TransactionSpec | null {
  const bloc = blocDuCurseur(etat);
  if (!bloc) return null;
  const { doc } = etat;
  const ligne = doc.lineAt(etat.selection.main.head);
  const vide = (n: number) => !doc.line(n).text.replace(/[\s>]/g, "");
  if (ligne.number < bloc.premiere.number + 2 || !vide(ligne.number) || !vide(ligne.number - 1)) return null;
  const derniere = bloc.fermeture ? bloc.fermeture.number - 1 : doc.lineAt(bloc.noeud.to).number;
  if (ligne.number !== derniere) return null;
  return sortir(etat, bloc, ligne, doc.line(ligne.number - 1));
}

/** Flèche bas quand la note finit par un bloc : crée la ligne qui manque en dessous. */
export function descendreSousLeBloc(etat: EditorState): TransactionSpec | null {
  const bloc = blocDuCurseur(etat);
  const ligne = etat.doc.lineAt(etat.selection.main.head);
  return bloc?.fermeture && ligne.number === etat.doc.lines ? sortir(etat, bloc, ligne) : null;
}

const commande =
  (...essais: ((etat: EditorState) => TransactionSpec | null)[]): Command =>
  (vue) => {
    for (const essai of essais) {
      const changement = essai(vue.state);
      if (!changement) continue;
      vue.dispatch(changement, { scrollIntoView: true, userEvent: "input" });
      return true;
    }
    return false;
  };

/** Avant les touches du Markdown, qui continueraient la liste ou la citation. */
export const clavierCode: Extension = Prec.highest(
  keymap.of([
    { key: "Enter", run: commande(refermer, sortirParLignesVides) },
    { key: "Mod-Enter", run: commande(sortirDuBloc) },
    { key: "ArrowDown", run: commande(descendreSousLeBloc) },
  ]),
);
