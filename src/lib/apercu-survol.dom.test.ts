// @vitest-environment jsdom
import { flushSync, mount, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./api", () => ({
  lireNote: async (_espace: string, chemin: string) => {
    if (chemin === "Cassée.md") throw new Error("illisible");
    return chemin === "Cible.md" ? '# Cible\n\n<img src=x onerror="alert(1)">\n\n```sql\nSELECT 1\n```\n\n[web](https://exemple.fr)' : "";
  },
  listerNotes: async () => ["Source.md", "Cible.md", "Cassée.md"].map((chemin) => ({ espace: "e", chemin })),
  listerTags: async () => [],
}));
vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({}) }));

const { etat, annuaire } = await import("./etat.svelte");
const { default: ApercuSurvol } = await import("./composants/ApercuSurvol.svelte");

let composant: object;
const editeur = document.createElement("div");
editeur.className = "editeur";
document.body.append(editeur);

function survoler(attributs: string) {
  editeur.innerHTML = `<span class="cm-lien" ${attributs}>lien</span>`;
  const e = new MouseEvent("pointerover", { bubbles: true });
  Object.defineProperty(e, "pointerType", { value: "mouse" });
  editeur.firstElementChild!.dispatchEvent(e);
}
const carte = () => document.querySelector<HTMLElement>(".apercu-survol");
async function attendre(ms = 400) {
  await vi.advanceTimersByTimeAsync(ms);
  flushSync();
}

beforeEach(() => {
  vi.useFakeTimers();
  etat.onglets = [{ id: 1, espace: "e", chemin: "Source.md", contenu: "", modifie: false }];
  etat.actif = 1;
  etat.espaceActif = "e";
  annuaire("e");
  vi.spyOn(annuaire("e"), "resoudre").mockImplementation((cible) => (cible === "Absente" ? null : `${cible}.md`));
  composant = mount(ApercuSurvol, { target: document.body });
  flushSync();
});
afterEach(() => {
  void unmount(composant);
  vi.useRealTimers();
});

describe("aperçu au survol d'un lien", () => {
  it("montre la note après un temps d'arrêt, sans exécuter son HTML", async () => {
    survoler('data-interne="Cible"');
    await attendre(200);
    expect(carte()).toBeNull();
    await attendre();
    expect(carte()!.querySelector("h1")!.textContent).toBe("Cible");
    expect(carte()!.querySelector("img")).toBeNull();
    expect(carte()!.querySelector("pre span")).not.toBeNull();
  });

  it("ne quitte pas la page par un lien de l'aperçu", async () => {
    survoler('data-interne="Cible"');
    await attendre();
    const clic = new MouseEvent("click", { bubbles: true, cancelable: true });
    carte()!.querySelector("a")!.dispatchEvent(clic);
    expect(clic.defaultPrevented).toBe(true);
    flushSync();
    expect(carte()).toBeNull();
  });

  it("dit qu'une note n'existe pas, et ignore les liens du web", async () => {
    survoler('data-interne="Absente"');
    await attendre();
    expect(carte()!.textContent).toContain("Absente");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    flushSync();
    expect(carte()).toBeNull();
    survoler('data-url="https://exemple.fr"');
    await attendre();
    expect(carte()).toBeNull();
  });

  it("disparaît si la note ne se lit pas", async () => {
    survoler('data-interne="Cassée"');
    await attendre();
    expect(carte()).toBeNull();
  });
});
