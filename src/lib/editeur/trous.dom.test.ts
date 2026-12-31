// @vitest-environment jsdom
import { history, undo } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { yamlFrontmatter } from "@codemirror/lang-yaml";
import { forceParsing } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apercu } from "./apercu";
import { annoncer, debutDeSaisie, trous } from "./trous";

let vue: EditorView | undefined;
const messages: string[] = [];
const copies: string[] = [];
vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: async (t: string) => void copies.push(t) } });

const NOTE = "---\ntags: [procedure]\nbase: PAIE\nserveur:\n---\n# Bascule\n\nSur {{serveur}}\n\n```sql\nUSE {{base}}; -- {{serveur}}\n```\n\nfin";

function monter(doc: string) {
  vue = new EditorView({
    parent: document.body,
    state: EditorState.create({
      doc,
      selection: { anchor: doc.length },
      extensions: [
        history(),
        yamlFrontmatter({ content: markdown({ base: markdownLanguage }) }),
        apercu({ urlImage: () => null, ouvrirLien: () => {}, menu: () => {}, exporter: async () => {}, signaler: () => {} }),
        trous,
        annoncer.of((m) => void messages.push(m)),
      ],
    }),
  });
  forceParsing(vue, vue.state.doc.length, 5000);
  return vue;
}

const champs = () => [...vue!.dom.querySelectorAll<HTMLInputElement>(".cm-formulaire input")];
const texte = () => vue!.state.doc.toString();
function saisir(champ: HTMLInputElement, valeur: string) {
  champ.focus();
  champ.value = valeur;
  champ.dispatchEvent(new Event("input", { bubbles: true }));
}

afterEach(() => {
  vue?.destroy();
  messages.length = 0;
  copies.length = 0;
});

describe("formulaire des trous", () => {
  it("montre les champs employés, à la place de l'en-tête", () => {
    monter(NOTE);
    expect(champs().map((c) => [c.dataset.champ, c.value])).toEqual([["base", "PAIE"], ["serveur", ""]]);
    expect(vue!.dom.querySelector(".cm-entete")).toBeNull();
  });

  it("n'apparaît pas dans une note sans trou", () => {
    monter("---\nbase: PAIE\n---\ntexte\n\nfin");
    expect(champs()).toEqual([]);
    expect(vue!.dom.querySelector(".cm-entete")).not.toBeNull();
  });

  it("écrit dans l'en-tête sans perdre le clavier, et s'annule", () => {
    monter(NOTE);
    const champ = champs()[1];
    saisir(champ, "srv");
    saisir(champ, "srv-01: a");
    expect(texte()).toContain('\nserveur: "srv-01: a"\n---');
    expect(document.activeElement).toBe(champ);
    expect(champs()[1]).toBe(champ);
    saisir(champ, "");
    expect(texte()).toBe(NOTE);
    undo(vue!);
    expect(champs()[1].value).not.toBe("");
  });

  it("montre les valeurs dans le texte et signale les trous vides", () => {
    monter(NOTE);
    expect([...vue!.dom.querySelectorAll(".cm-trou")].map((t) => t.textContent)).toEqual(["{{serveur}}", "PAIE", "{{serveur}}"]);
    vue!.dispatch({ selection: { anchor: texte().indexOf("USE") } });
    expect(vue!.dom.textContent).toContain("USE {{base}}");
  });

  it("montre l'en-tête à la demande, puis le formulaire quand le curseur en sort", () => {
    monter(NOTE);
    vue!.dom.querySelector<HTMLButtonElement>(".cm-formulaire button")!.click();
    expect(champs()).toEqual([]);
    expect(vue!.dom.textContent).toContain("tags: [procedure]");
    vue!.dispatch({ selection: { anchor: texte().length } });
    expect(champs()).toHaveLength(2);
  });

  it("copie un bloc rempli et dit ce qui manque", () => {
    monter(NOTE);
    const copier = () => vue!.dom.querySelector<HTMLButtonElement>(".cm-code-outils button")!.click();
    copier();
    saisir(champs()[1], "srv-01");
    copier();
    expect(copies).toEqual(["USE PAIE; -- {{serveur}}", "USE PAIE; -- srv-01"]);
    expect(messages).toEqual(["Copié, mais il reste à remplir : serveur"]);
  });

  it("place le curseur sous le formulaire à l'ouverture", () => {
    expect(NOTE.slice(debutDeSaisie(NOTE))).toMatch(/^# Bascule/);
    expect(debutDeSaisie("---\na: 1\n---\nx")).toBe(0);
  });
});
