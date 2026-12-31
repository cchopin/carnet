import { describe, expect, it } from "vitest";
import { ajouterLien, construireReseau, degres, placerVoisines, type Reseau } from "./carte";

const note = (chemin: string, ...cibles: string[]) => ({ chemin, tags: [], liens: cibles.map((cible, i) => ({ ligne: i + 1, cible })) });
const reseau = (...notes: ReturnType<typeof note>[]): Reseau => {
  const connus = new Set(notes.map((n) => n.chemin));
  return construireReseau(notes, (cible) => (cible.startsWith("autre:") ? undefined : connus.has(cible) ? cible : null));
};

describe("réseau des notes", () => {
  it("relève les liens une fois, les liens cassés et les notes isolées", () => {
    const r = reseau(note("a", "b", "b", "a", "absente", "autre:x"), note("b", "a"), note("c"), note("Journal/2026/2026-12-31.md"));
    expect(r.aretes).toEqual([{ de: "a", vers: "b" }, { de: "b", vers: "a" }]);
    expect(r.casses).toEqual([{ chemin: "a", ligne: 4, cible: "absente" }]);
    expect(r.isolees).toEqual(["c"]);
    expect(degres(r.aretes).get("a")).toBe(2);
  });
});

describe("placement", () => {
  it("met à gauche les notes qui citent, à droite les notes citées", () => {
    const r = reseau(note("centre", "citee", "mutuelle"), note("citee", "loin"), note("mutuelle", "centre"), note("citante", "centre"), note("loin"));
    const proches = placerVoisines(r, "centre", 1);
    expect([...proches.keys()].sort()).toEqual(["centre", "citante", "citee", "mutuelle"]);
    expect(proches.get("citante")!.x).toBeLessThan(0);
    expect(proches.get("citee")!.x).toBeGreaterThan(0);
    expect(proches.get("mutuelle")!.x).toBeGreaterThan(0);
    expect(placerVoisines(r, "centre", 2).get("loin")!.x).toBeGreaterThan(proches.get("citee")!.x);
  });

  it("continue une longue colonne plus loin, sans superposer deux notes", () => {
    const r = reseau(note("centre"), ...Array.from({ length: 40 }, (_, i) => note(`n${i}`, "centre")));
    const places = [...placerVoisines(r, "centre", 1).values()];
    expect(new Set(places.map((p) => `${p.x} ${p.y}`)).size).toBe(41);
    expect(Math.max(...places.map((p) => Math.abs(p.y)))).toBeLessThan(300);
  });

  it("empile les voisines dans une zone étroite", () => {
    const places = placerVoisines(reseau(note("centre", "citee"), note("citee"), note("citante", "centre")), "centre", 1, true);
    expect(places.get("citante")!.y).toBeLessThan(0);
    expect(places.get("citee")!.y).toBeGreaterThan(0);
    expect([...places.values()].every((p) => p.x === 0)).toBe(true);
  });
});

describe("lien ajouté depuis la carte", () => {
  it("crée la section « Voir aussi » à la fin", () => {
    expect(ajouterLien("# A\n\ntexte\n", "B", "Voir aussi")).toBe("# A\n\ntexte\n\n## Voir aussi\n\n- [[B]]\n");
    expect(ajouterLien("", "B", "See also")).toBe("## See also\n\n- [[B]]\n");
  });

  it("complète la section existante, dans une langue ou l'autre, hors du code", () => {
    expect(ajouterLien("## See also\n\n- [[A]]\n\n## Suite\nx\n", "B", "Voir aussi")).toBe("## See also\n\n- [[A]]\n- [[B]]\n\n## Suite\nx\n");
    expect(ajouterLien("```\n## Voir aussi\n```\n", "B", "Voir aussi")).toContain("```\n\n## Voir aussi\n\n- [[B]]");
    expect(ajouterLien("## Voir aussi\n\n- [[B]]\n", "B", "Voir aussi")).toBe("## Voir aussi\n\n- [[B]]\n");
    expect(ajouterLien("## Voir aussi\r\n\r\n- [[A]]\r\n", "B", "Voir aussi")).toBe("## Voir aussi\r\n\r\n- [[A]]\r\n- [[B]]\r\n");
    expect(ajouterLien("## Voir aussi", "B", "Voir aussi")).toBe("## Voir aussi\n\n- [[B]]\n");
  });
});
