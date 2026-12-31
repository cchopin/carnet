import { describe, expect, it } from "vitest";
import { debutDeNote, placer } from "./survol";

describe("aperçu d'un lien", () => {
  it("garde une note courte entière", () => {
    expect(debutDeNote("a\nb")).toBe("a\nb");
  });

  it("coupe une note longue et referme son bloc de code", () => {
    expect(debutDeNote("---\nx: 1\n---\na\n```sql\nb\nc\nd", 3)).toBe("---\nx: 1\n---\na\n```sql\nb\n```\n\n...");
    expect(debutDeNote("```\na\n```\nb\nc", 4)).toBe("```\na\n```\nb\n\n...");
  });

  it("se place sous le lien, au-dessus en bas de fenêtre, et reste dans la fenêtre", () => {
    const fenetre = { largeur: 1000, hauteur: 800 };
    expect(placer({ left: 100, top: 90, bottom: 110 }, fenetre, 420)).toEqual({ gauche: 100, haut: 116, hauteurMax: 360 });
    expect(placer({ left: 900, top: 700, bottom: 720 }, fenetre, 420)).toEqual({ gauche: 570, bas: 106, hauteurMax: 360 });
    expect(placer({ left: 900, top: 10, bottom: 20 }, { largeur: 300, hauteur: 200 }, 420).gauche).toBe(10);
  });
});
