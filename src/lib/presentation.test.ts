import { describe, expect, it } from "vitest";
import { diapositives, estOuverture } from "./presentation";

describe("diapositives d'une note", () => {
  it("coupe aux titres de niveau 1 et 2, pas dans le code", () => {
    expect(diapositives("---\nx: 1\n---\nintro\n\n# A\n\n### détail\n\n```sh\n# commentaire\n```\n\n## B\nb")).toEqual([
      "intro",
      "# A\n\n### détail\n\n```sh\n# commentaire\n```",
      "## B\nb",
    ]);
  });

  it("coupe aux filets seulement, s'il y en a", () => {
    expect(diapositives("# A\n\n## a\n\n---\n\n# B\n\n- - -\n\n---\n")).toEqual(["# A\n\n## a", "# B"]);
    expect(diapositives("Titre\n---\ntexte")).toEqual(["Titre\n---\ntexte"]);
  });

  it("remplit les trous", () => {
    expect(diapositives("---\nbase: PAIE\n---\n# {{base}}")).toEqual(["# PAIE"]);
    expect(diapositives("")).toEqual([]);
  });

  it("reconnaît une diapositive de titre", () => {
    expect(estOuverture("# A\n\nsous-titre")).toBe(true);
    expect(estOuverture("# A\n\n- point")).toBe(false);
    expect(estOuverture("texte")).toBe(false);
  });
});
