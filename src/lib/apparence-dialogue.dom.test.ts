// @vitest-environment jsdom
import { flushSync, mount, unmount } from "svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const demander = vi.fn(async () => true);
const exporter = vi.fn(async (_nom: string, _octets: Uint8Array): Promise<string | null> => "/tmp/theme.json");
vi.mock("@tauri-apps/plugin-dialog", () => ({ ask: demander }));
vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({ setTheme: async () => {} }) }));
vi.mock("./api", async (original) => ({ ...(await original<object>()), exporterFichier: exporter }));

const { default: Dialogue } = await import("./composants/DialogueApparence.svelte");
const { lireApparence } = await import("./apparence");
const { themeDe } = await import("./themes");
const { themesPerso, versFichier } = await import("./themes-perso");

let fenetre: object;
beforeEach(() => {
  localStorage.clear();
  fenetre = mount(Dialogue, { target: document.body });
  flushSync();
});
afterEach(() => unmount(fenetre));

const message = () => document.querySelector("[role=status]")!.textContent;
const bouton = (texte: string) => [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent)!.includes(texte));

function choisirFichier(contenu: string) {
  const champ = document.querySelector<HTMLInputElement>("input[type=file]")!;
  Object.defineProperty(champ, "files", { value: [new File([contenu], "t.json")], configurable: true });
  champ.dispatchEvent(new Event("change", { bubbles: true }));
}

it("importe un thème, l'applique, l'enregistre puis le retire", async () => {
  const source = { ...(JSON.parse(versFichier(themeDe("moka"))) as object), name: "Le mien" };
  choisirFichier(JSON.stringify(source));
  await vi.waitFor(() => expect(message()).toContain("Le mien"));
  expect(lireApparence().theme).toBe("perso:le mien");
  expect(document.body.textContent).toContain("Mes thèmes");

  bouton("Enregistrer ce thème")!.click();
  await vi.waitFor(() => expect(message()).toContain("/tmp/theme.json"));
  const [nom, octets] = exporter.mock.calls[0];
  expect(nom).toBe("theme-le-mien.json");
  expect(JSON.parse(new TextDecoder().decode(octets))).toEqual(source);

  bouton("Retirer le thème « Le mien »")!.click();
  await vi.waitFor(() => expect(themesPerso()).toEqual([]));
  expect(lireApparence().theme).toBe("carnet");
});

it("garde le thème si on renonce à le retirer, et montre l'erreur d'un mauvais fichier", async () => {
  choisirFichier(versFichier(themeDe("moka")));
  await vi.waitFor(() => expect(themesPerso()).toHaveLength(1));
  await vi.waitFor(() => expect(bouton("Retirer le thème")).toBeDefined());
  demander.mockResolvedValueOnce(false);
  bouton("Retirer le thème")!.click();
  await vi.waitFor(() => expect(demander).toHaveBeenCalled());
  choisirFichier("{");
  await vi.waitFor(() => expect(message()).toContain("JSON valide"));
  expect(themesPerso()).toHaveLength(1);
});
