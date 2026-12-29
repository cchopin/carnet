import { afterEach, describe, expect, it } from "vitest";
import { adresseConfidentialite } from "./confidentialite";
import { definirLangue } from "./langue";

const PAGES = Object.keys(import.meta.glob("../../site/pages/*.md"));

describe("page de confidentialité", () => {
  afterEach(() => definirLangue("fr"));

  it("suit la langue de l'interface, et mène à une page du dépôt", () => {
    for (const [langue, page] of [["fr", "confidentialite.md"], ["en", "privacy.md"]] as const) {
      definirLangue(langue);
      expect(adresseConfidentialite()).toBe(`https://github.com/cchopin/carnet/blob/main/site/pages/${page}`);
      expect(PAGES).toContain(`../../site/pages/${page}`);
    }
  });
});
