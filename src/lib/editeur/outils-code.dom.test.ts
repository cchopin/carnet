// @vitest-environment jsdom
import { history, undo } from "@codemirror/commands";
import { forceParsing } from "@codemirror/language";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { afterEach, describe, expect, it } from "vitest";
import { apercu } from "./apercu";
import { langageDuBloc } from "./langages";

let vue: EditorView | undefined;

function monter(doc: string, lectureSeule = false) {
  vue = new EditorView({
    parent: document.body,
    state: EditorState.create({
      doc: `${doc}\n\nfin`,
      selection: { anchor: doc.length + 3 },
      extensions: [
        history(),
        EditorState.readOnly.of(lectureSeule),
        markdown({ base: markdownLanguage, codeLanguages: langageDuBloc }),
        apercu({ urlImage: () => null, ouvrirLien: () => {}, menu: () => {}, exporter: async () => {}, signaler: () => {} }),
      ],
    }),
  });
  forceParsing(vue, vue.state.doc.length, 5000);
  return vue;
}

const liste = () => vue!.dom.querySelector<HTMLSelectElement>(".cm-code-choix select")!;
const affiche = () => vue!.dom.querySelector(".cm-code-langue")!.textContent;
const texte = () => vue!.state.doc.toString().replace(/\n\nfin$/, "");

function choisir(etiquette: string) {
  liste().value = etiquette;
  expect(liste().value).toBe(etiquette);
  liste().dispatchEvent(new Event("change", { bubbles: true }));
}

afterEach(() => vue?.destroy());

describe("menu du langage d'un bloc de code", () => {
  it.each([
    ["sans étiquette", "```\nmov rax, 1\n```", "asm", "```asm\nmov rax, 1\n```"],
    ["avec une étiquette", "```c\nx\n```", "rust", "```rust\nx\n```"],
    ["en gardant la suite", "```PowerShell {1,3}\nx\n```", "bash", "```bash {1,3}\nx\n```"],
    ["pour retirer l'étiquette", "```c\nx\n```", "", "```\nx\n```"],
    ["avec une étiquette inconnue", "```truc\nx\n```", "c", "```c\nx\n```"],
    ["dans une liste", "- a\n\n  ```\n  x\n  ```", "c", "- a\n\n  ```c\n  x\n  ```"],
    ["dans une citation", "> ~~~\n> x\n> ~~~", "c", "> ~~~c\n> x\n> ~~~"],
  ])("écrit le choix %s", (_cas, avant, choix, apres) => {
    monter(avant);
    choisir(choix);
    expect(texte()).toBe(apres);
    undo(vue!);
    expect(texte()).toBe(avant);
  });

  it("montre le langage du bloc, et l'étiquette telle quelle s'il est inconnu", () => {
    for (const [etiquette, nom, valeur] of [["", "Langage", ""], ["js", "JavaScript", "javascript"], ["Truc {2}", "Truc", "Truc"]]) {
      monter(`\`\`\`${etiquette}\nx\n\`\`\``);
      expect(affiche()).toBe(nom);
      expect(liste().value).toBe(valeur);
      vue!.destroy();
    }
  });

  it("ne change que le bloc voulu, et garde le clavier dans la liste", () => {
    monter("```\na\n```\n\n```\nb\n```");
    const seconde = vue!.dom.querySelectorAll<HTMLSelectElement>(".cm-code-choix select")[1];
    seconde.focus();
    seconde.value = "go";
    seconde.dispatchEvent(new Event("change", { bubbles: true }));
    expect(texte()).toBe("```\na\n```\n\n```go\nb\n```");
    expect(document.activeElement).toBe(seconde);
  });

  it("ne modifie pas une note en lecture seule", () => {
    monter("```\nx\n```", true);
    choisir("c");
    expect(texte()).toBe("```\nx\n```");
  });
});
