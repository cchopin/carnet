// @vitest-environment jsdom
import { history, undo } from "@codemirror/commands";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { afterEach, describe, expect, it, vi } from "vitest";
import { heuresDesCases } from "./deroulement";
import { basculerCase } from "./mise-en-forme";

let vue: EditorView;
const monter = (doc: string) => (vue = new EditorView({ state: EditorState.create({ doc, selection: { anchor: doc.length }, extensions: [history(), heuresDesCases] }) }));
const fin = () => vue.state.doc.line(vue.state.doc.lines).text;

afterEach(() => {
  vue.destroy();
  vi.useRealTimers();
});

describe("heure des cases d'un déroulement", () => {
  it("s'écrit en cochant, part en décochant, et s'annule d'un coup", () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 31, 9, 7) });
    monter("---\ntype: déroulement\n---\n1. [ ] Arrêter");
    vue.dispatch(basculerCase(vue.state));
    expect(fin()).toBe("1. [x] Arrêter (09:07)");
    vue.dispatch(basculerCase(vue.state));
    expect(fin()).toBe("1. [ ] Arrêter");
    undo(vue);
    undo(vue);
    expect(fin()).toMatch(/^1\. \[ \] Arrêter$/);
  });

  it("n'écrit rien dans une autre note, ni pour une autre modification", () => {
    monter("- [ ] a");
    vue.dispatch(basculerCase(vue.state));
    expect(fin()).toBe("- [x] a");
    vue.destroy();
    monter("---\ntype: run\n---\n- [ ] a");
    vue.dispatch({ changes: { from: vue.state.doc.length, insert: "b" } });
    expect(fin()).toBe("- [ ] ab");
  });
});
