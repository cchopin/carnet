import { expect, it } from "vitest";
import { blocsDeCode } from "./blocs";

it("donne les blocs de code remplis, même dans une liste, et ce qui leur manque", () => {
  const note = "---\nbase: PAIE\nfichier:\n---\n1. a\n\n   ```sql\n   USE {{base}};\n   ```\n\n~~~\n{{fichier}}\n~~~\n";
  expect(blocsDeCode(note)).toEqual([
    { texte: "USE PAIE;", manquants: [] },
    { texte: "{{fichier}}", manquants: ["fichier"] },
  ]);
});
