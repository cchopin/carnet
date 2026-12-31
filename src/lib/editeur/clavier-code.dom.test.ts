// @vitest-environment jsdom
import { defaultKeymap, history, undo } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, runScopeHandlers } from "@codemirror/view";
import { afterEach, describe, expect, it } from "vitest";
import { clavierCode } from "./clavier-code";

let vue: EditorView | undefined;
afterEach(() => vue?.destroy());
// jsdom ne mesure pas le texte, et l'éditeur le demande pour suivre le curseur.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;

const montrer = () => {
  const { doc, selection } = vue!.state;
  return `${doc.sliceString(0, selection.main.head)}|${doc.sliceString(selection.main.head)}`;
};

/** Presse des touches dans un texte où `|` marque le curseur, et rend le texte obtenu. */
function presser(source: string, ...touches: KeyboardEventInit[]): string {
  const curseur = source.indexOf("|");
  vue?.destroy();
  vue = new EditorView({
    parent: document.body,
    state: EditorState.create({
      doc: source.replace("|", ""),
      selection: { anchor: curseur },
      extensions: [history(), markdown({ base: markdownLanguage }), clavierCode, keymap.of(defaultKeymap)],
    }),
  });
  for (const touche of touches) runScopeHandlers(vue, new KeyboardEvent("keydown", touche), "editor");
  return montrer();
}

const ENTREE = { key: "Enter", keyCode: 13 };
const SORTIE = { key: "Enter", keyCode: 13, ctrlKey: true };
const BAS = { key: "ArrowDown", keyCode: 40 };

describe("clavier dans un bloc de code", () => {
  it.each([
    ["en fin de note", "```|", "```\n|\n```"],
    ["avec son langage", "a\n\n```c|", "a\n\n```c\n|\n```"],
    ["avec du texte en dessous", "```|\nsuite", "```\n|\n```\nsuite"],
    ["au-dessus d'un autre bloc", "```|\n\n```\nx\n```", "```\n|\n```\n\n```\nx\n```"],
    ["au-dessus d'un bloc avec langage", "```|\n\n```c\nx\n```", "```\n|\n```\n\n```c\nx\n```"],
    ["dans une liste", "- a\n\n  ```|", "- a\n\n  ```\n  |\n  ```"],
    ["sur une puce", "- ```|", "- ```\n  |\n  ```"],
    ["dans une citation", "> ~~~~|", "> ~~~~\n> |\n> ~~~~"],
  ])("Entrée referme le bloc %s", (_cas, avant, apres) => {
    expect(presser(avant, ENTREE)).toBe(apres);
    undo(vue!);
    expect(vue!.state.doc.toString()).toBe(avant.replace("|", ""));
  });

  it("Entrée ne double pas une fermeture déjà là", () => {
    expect(presser("```c|\nx\n```", ENTREE)).toBe("```c\n|\nx\n```");
    expect(presser("```c\nx\n```|", ENTREE)).toBe("```c\nx\n```\n|");
    expect(presser("```\na\n```\n\n```c|\nx\n```", ENTREE)).toBe("```\na\n```\n\n```c\n|\nx\n```");
  });

  it("Entrée sur deux lignes vides en fin de bloc en sort", () => {
    expect(presser("```\nx|\n```", ENTREE, ENTREE)).toBe("```\nx\n\n|\n```");
    expect(presser("```\nx|\n```", ENTREE, ENTREE, ENTREE)).toBe("```\nx\n```\n|");
    expect(presser("```\nx|\n```\n\nsuite", ENTREE, ENTREE, ENTREE)).toBe("```\nx\n```\n|\nsuite");
    expect(presser("```\nx\n\n|", ENTREE)).toBe("```\nx\n```\n|");
    // Au milieu du code, les lignes vides restent.
    expect(presser("```\nx\n\n|\ny\n```", ENTREE)).toBe("```\nx\n\n\n|\ny\n```");
  });

  it("Cmd+Entrée sort du bloc, refermé s'il ne l'était pas", () => {
    expect(presser("```\nx|y\nz\n```", SORTIE)).toBe("```\nxy\nz\n```\n|");
    expect(presser("```\nx|\n```\nsuite", SORTIE)).toBe("```\nx\n```\n|\nsuite");
    expect(presser("```\nx|\nsuite", SORTIE)).toBe("```\nx\n```\n|\nsuite");
    expect(presser("> ```\n> x|\n> ```", SORTIE)).toBe("> ```\n> x\n> ```\n> |");
  });

  it("flèche bas crée une ligne sous un bloc qui finit la note", () => {
    expect(presser("```\nx\n```|", BAS)).toBe("```\nx\n```\n|");
  });

  it("laisse les touches à l'éditeur hors d'un bloc de code", () => {
    expect(presser("- a|", ENTREE)).toBe("- a\n- |");
    expect(presser("Fin|.", ENTREE, ENTREE)).toBe("Fin\n\n|.");
    expect(presser("```\nx\n```\n\n|", ENTREE)).toBe("```\nx\n```\n\n\n|");
    expect(presser("`a`|", ENTREE)).toBe("`a`\n|");
  });
});
