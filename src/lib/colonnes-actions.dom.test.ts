// @vitest-environment jsdom
import { flushSync, mount, unmount } from "svelte";
import { expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ convertFileSrc: (c: string) => c, invoke: vi.fn(async () => []) }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

import type { ActionSituee } from "./actions";
import ColonnesActions from "./composants/ColonnesActions.svelte";
import { etat } from "./etat.svelte";

it("ouvre le menu d'une carte sans que le même clic le referme", async () => {
  const action = { espace: "e", chemin: "a.md", ligne: 1, texte: "relire", etape: "todo", echeance: null, personnes: [] } as unknown as ActionSituee;
  const changer = vi.fn(async () => true);
  const vue = mount(ColonnesActions, {
    target: document.body,
    props: { actions: [action], aujourdhui: "2027-01-02", nomNote: (c: string) => c, ouvrir: () => {}, suivre: () => {}, changer },
  });
  // Le menu se referme à tout clic qui atteint la fenêtre.
  const fermer = vi.fn();
  window.addEventListener("click", fermer);
  flushSync();
  document.querySelector<HTMLElement>(".carte .plus")!.click();
  expect(etat.menu?.entrees.map((e) => e.libelle)).toEqual(["À faire", "En cours", "Fait", "Ouvrir la note"]);
  expect(fermer).not.toHaveBeenCalled();

  etat.menu!.entrees[1].action();
  await vi.waitFor(() => expect(changer).toHaveBeenCalledWith(action, "doing"));
  window.removeEventListener("click", fermer);
  void unmount(vue);
});
