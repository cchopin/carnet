// Coloration de l'assembleur x86 et ARM (NASM, MASM) : les modes fournis avec CodeMirror ne
// connaissent que la syntaxe de GNU, où le point-virgule n'ouvre pas un commentaire.

import { simpleMode } from "@codemirror/legacy-modes/mode/simple-mode";
import { tags } from "@lezer/highlight";

const REGISTRES = /%?(?:[er]?(?:ax|bx|cx|dx|si|di|sp|bp|ip)|[abcd][hl]|(?:si|di|sp|bp)l|r(?:[89]|1[0-5])[dwb]?|[cdefgs]s|[xyz]mm\d{1,2}|cr\d|dr\d|[wx]\d{1,2}|lr|pc)\b/i;
const DIRECTIVES = /(?:section|segment|global|extern|extrn|public|bits|org|align|times|equ|proc|endp|ends|end|macro|endm|include|invoke|assume|offset|ptr|byte|word|dword|qword|d[bwdqt]|res[bwdq])\b/i;

const mode = simpleMode({
  start: [
    { regex: /;.*|\/\/.*/, token: "comment" },
    { regex: /"[^"]*"?|'[^']*'?/, token: "string" },
    { regex: /[.\w$@?]+:/, token: "labelName" },
    { regex: DIRECTIVES, token: "keyword" },
    // Premier mot de la ligne : une instruction, sauf s'il nomme une donnée ou une procédure.
    { regex: /\s*[a-z]\w*(?![\w.:])(?!\s+(?:equ|proc|endp|ends|macro|d[bwdqt]|res[bwdq])\b)/i, sol: true, token: "instruction" },
    { regex: REGISTRES, token: "typeName" },
    { regex: /(?:0x[\da-f]+|\d[\da-f]*h|\d+)\b/i, token: "number" },
    { regex: /[.\w$@?]+/, token: "variableName" },
  ],
});

export const assembleur = { ...mode, tokenTable: { instruction: tags.function(tags.variableName) } };
