// @vitest-environment jsdom
import { flushSync, mount, unmount } from "svelte";
import { afterEach, expect, it, vi } from "vitest";

const { ecrites } = vi.hoisted(() => ({ ecrites: [] as unknown[] }));
const NOTES = [
  { chemin: "a.md", tags: ["sql"], liens: [{ ligne: 3, cible: "b" }, { ligne: 4, cible: "absente" }] },
  { chemin: "b.md", tags: [], liens: [] },
  { chemin: "seule.md", tags: [], liens: [] },
];
vi.mock("@tauri-apps/api/core", () => ({
  convertFileSrc: (c: string) => c,
  invoke: vi.fn(async (commande: string, args: unknown) => {
    if (commande === "liens_des_notes") return NOTES;
    if (commande === "lister_notes") return NOTES.map((n) => ({ espace: "e", chemin: n.chemin }));
    if (commande === "lire_note") return "# B\n";
    if (commande === "ecrire_note") ecrites.push(args);
    return [];
  }),
}));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

import VueCarte from "./composants/VueCarte.svelte";
import { etat, lierNotes } from "./etat.svelte";

globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

let carte: ReturnType<typeof mount>;
HTMLElement.prototype.setPointerCapture = () => {};
const clic = (type: string, cible: Element) => cible.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0, clientX: 5, clientY: 5 }));

afterEach(() => void unmount(carte));

it("montre les notes reliées et ce qui manque, puis les voisines d'une note", async () => {
  etat.espaces = [{ id: "e", nom: "E", chemin: "/e" } as (typeof etat.espaces)[number]];
  etat.espaceActif = "e";
  // Lier deux notes relit aussi l'annuaire, qui sert à résoudre les liens.
  await lierNotes("e", "b.md", "a.md");
  expect(ecrites).toEqual([{ espace: "e", chemin: "b.md", contenu: "# B\n\n## Voir aussi\n\n- [[a]]\n" }]);

  etat.onglets = [{ id: 1, espace: "e", chemin: "a.md", contenu: "", modifie: false } as (typeof etat.onglets)[number]];
  etat.actif = 1;
  carte = mount(VueCarte, { target: document.body });
  await vi.waitFor(() => expect(document.querySelectorAll("[data-chemin]")).toHaveLength(2));
  const cote = document.querySelector(".cote")!.textContent!;
  expect(cote).toContain("absente");
  expect(cote).toContain("seule");

  expect(document.querySelector('.choix [aria-pressed="true"]')!.textContent).toBe("Tout l'espace");

  const note = document.querySelector('[data-chemin="b.md"]')!;
  document.elementFromPoint = () => note;
  clic("pointerdown", note);
  clic("pointerup", note);
  flushSync();
  expect(document.querySelector(".choisie h2")!.textContent).toBe("b");
  // Le clic d'un bouton posé sur la carte n'est pas pris pour un clic sur la note qui est dessous.
  const cadrer = [...document.querySelectorAll(".zoom button")][1];
  document.elementFromPoint = () => document.querySelector('[data-chemin="a.md"]');
  clic("pointerdown", cadrer);
  clic("pointerup", cadrer);
  flushSync();
  expect(document.querySelector(".choisie h2")!.textContent).toBe("b");
});
