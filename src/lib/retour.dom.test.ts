// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

window.matchMedia = vi.fn().mockReturnValue({ matches: false });
const { ecran } = await import("./ecran.svelte");
const { revenir, suivreRetour } = await import("./retour");

describe("bouton Retour d'Android", () => {
  beforeEach(() => {
    ecran.etroit = true;
    ecran.liste = false;
  });
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("ferme le dialogue du dessus avant de quitter la note", () => {
    document.body.innerHTML = `<div class="voile" id="a"></div><div class="voile" id="b"><input></div>`;
    document.querySelector("input")!.focus();
    const recus: string[] = [];
    for (const id of ["a", "b"]) {
      document.getElementById(id)!.addEventListener("keydown", (e) => recus.push(id + e.key));
    }
    expect(revenir()).toBe(true);
    expect(recus).toEqual(["bEscape"]);
    expect(ecran.liste).toBe(false);
  });

  it("ramène à la liste, puis laisse l'application s'effacer", () => {
    expect(revenir()).toBe(true);
    expect(ecran.liste).toBe(true);
    expect(revenir()).toBe(false);
  });

  it("ne change rien sur une tablette, où la liste est toujours visible", () => {
    ecran.etroit = false;
    expect(revenir()).toBe(false);
    expect(ecran.liste).toBe(false);
  });

  it("se met en service et s'arrête", () => {
    const arreter = suivreRetour();
    expect(window.carnetRetour).toBe(revenir);
    arreter();
    expect(window.carnetRetour).toBeUndefined();
  });
});
