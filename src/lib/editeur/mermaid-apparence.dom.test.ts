// @vitest-environment jsdom
import type { EditorView } from "@codemirror/view";
import { expect, it, vi } from "vitest";

let fond = "";
vi.mock("mermaid", () => ({
  default: {
    initialize: (c: { themeVariables: { background?: string } }) => void (fond = c.themeVariables.background ?? "carnet"),
    render: async () => ({ svg: `<svg data-fond="${fond}"></svg>` }),
  },
}));
vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({ setTheme: async () => {} }) }));

const { choisirApparence } = await import("../apparence");
const { suivreTheme } = await import("./mermaid");

it("garde les couleurs du dernier thème quand un dessin arrive en retard", async () => {
  const dom = document.createElement("div");
  dom.innerHTML = '<div class="cm-mermaid"><div class="cm-mermaid-dessin"></div><div class="cm-mermaid-erreur"></div></div>';
  document.body.append(dom);
  Object.assign(dom.firstElementChild!, { code: "flowchart LR", svg: null });
  const affiche = () => dom.querySelector("svg")?.getAttribute("data-fond");
  const arreter = suivreTheme({ dom, requestMeasure: () => {} } as unknown as EditorView);

  await choisirApparence({ theme: "carnet", mode: "systeme" });
  await vi.waitFor(() => expect(affiche()).toBe("carnet"));
  // « Carnet » est en cache et revient tout de suite ; « Moka », à dessiner, arrive après lui.
  void choisirApparence({ theme: "moka", mode: "systeme" });
  void choisirApparence({ theme: "carnet", mode: "systeme" });
  await new Promise((fin) => setTimeout(fin, 50));
  expect(affiche()).toBe("carnet");
  arreter();
});
