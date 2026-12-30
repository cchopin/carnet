// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const demandes: (string | null)[] = [];
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ setTheme: async (theme: string | null) => void demandes.push(theme) }),
}));

const { APPARENCE_CHANGEE, choisirApparence, couleursDiagramme, lireApparence } = await import("./apparence");
const couleur = (nom: string) => document.documentElement.style.getPropertyValue(nom);

beforeEach(async () => {
  await choisirApparence({ theme: "carnet", mode: "systeme" });
  demandes.length = 0;
});

describe("apparence", () => {
  it("pose les couleurs du thème, puis les retire en revenant à Carnet", async () => {
    let annonces = 0;
    window.addEventListener(APPARENCE_CHANGEE, () => annonces++);
    await choisirApparence({ theme: "moka", mode: "systeme" });
    expect(couleur("--fond")).toBe("#eff1f5");
    await choisirApparence({ theme: "carnet", mode: "systeme" });
    expect(couleur("--fond")).toBe("");
    expect(annonces).toBe(2);
    expect(demandes).toEqual([]);
  });

  it("demande une fenêtre claire ou sombre, puis la rend au système", async () => {
    await choisirApparence({ theme: "moka", mode: "sombre" });
    await choisirApparence({ theme: "moka", mode: "systeme" });
    expect(demandes).toEqual(["dark", null]);
  });

  it("ignore un choix abîmé ou inconnu", () => {
    const depart = { theme: "carnet", mode: "systeme" };
    for (const texte of [null, "{", "null", "3", '{"theme":"disparu","mode":"rose"}']) expect(lireApparence(texte)).toEqual(depart);
  });

  it("dessine les diagrammes aux couleurs du thème, et en clair dans un document", async () => {
    await choisirApparence({ theme: "moka", mode: "systeme" });
    expect(couleursDiagramme(false)).toMatchObject({ theme: "base", couleurs: { background: "#eff1f5" } });
    expect(couleursDiagramme(true)).toMatchObject({ theme: "default", couleurs: {} });
  });
});
