// Case cochée à la main dans un déroulement : l'heure s'écrit au bout de l'étape, comme depuis le panneau.

import { EditorState, type Extension, type Transaction } from "@codemirror/state";
import { estDeroulement, heureDe, ligneMarquee } from "../deroulement";

const CASE = /^(\s*(?:[-*+]|\d+[.)])\s+)\[([ xX])\](?=\s)/;

/** Ligne dont la transaction n'a changé que la case, ou `null`. */
function caseChangee(transaction: Transaction): { avant: string; numero: number; cochee: boolean } | null {
  const { startState, newDoc } = transaction;
  let place = -1;
  let changements = 0;
  transaction.changes.iterChanges((de) => {
    place = de;
    changements++;
  });
  if (changements !== 1 || startState.doc.lines !== newDoc.lines) return null;
  const avant = startState.doc.lineAt(place);
  const apres = newDoc.line(avant.number).text;
  const [ancienne, nouvelle] = [CASE.exec(avant.text), CASE.exec(apres)];
  if (!ancienne || !nouvelle || (ancienne[2] === " ") === (nouvelle[2] === " ")) return null;
  if (avant.text.slice(ancienne[0].length) !== apres.slice(nouvelle[0].length)) return null;
  return { avant: avant.text, numero: avant.number, cochee: nouvelle[2] !== " " };
}

export const heuresDesCases: Extension = EditorState.transactionFilter.of((transaction) => {
  if (!transaction.docChanged || transaction.isUserEvent("undo") || transaction.isUserEvent("redo")) return transaction;
  const change = caseChangee(transaction);
  if (!change || !estDeroulement(transaction.startState.doc.toString())) return transaction;
  const ligne = transaction.newDoc.line(change.numero);
  const insert = ligneMarquee(change.avant, change.cochee ? "faite" : "afaire", heureDe(new Date()));
  return [transaction, { changes: { from: ligne.from, to: ligne.to, insert }, sequential: true }];
});
