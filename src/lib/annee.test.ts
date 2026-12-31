import { describe, expect, it } from "vitest";
import { anneeEnCarres, notesParJour, premierJour } from "./annee";

describe("année en carrés", () => {
  it("couvre cinquante-trois semaines, du lundi à aujourd'hui", () => {
    expect(premierJour("2026-12-31")).toBe("2025-12-29");
    const { semaines, mois } = anneeEnCarres(new Map(), "2026-12-31");
    expect(semaines).toHaveLength(53);
    expect(semaines.slice(0, -1).every((s) => s.length === 7)).toBe(true);
    expect(semaines.at(-1)!.map((c) => c.jour)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"]);
    expect(mois[0]).toEqual({ colonne: 0, jour: "2026-01-01" });
    expect(mois).toHaveLength(12);
  });

  it("compte les notes qui existent encore, et le journal", () => {
    const parJour = notesParJour(
      [{ jour: "2026-12-30", chemins: ["a.md", "disparue.md"] }, { jour: "2026-12-31", chemins: ["Journal/2026/2026-12-31.md"] }],
      ["a.md", "Journal/2026/2026-12-31.md", "Journal/2026/2026-12-30.md", "Journal/2026/2026-12-01.md"],
    );
    expect(parJour.get("2026-12-30")).toEqual(["a.md", "Journal/2026/2026-12-30.md"]);
    expect(parJour.get("2026-12-31")).toHaveLength(1);
    const { semaines, joursActifs } = anneeEnCarres(parJour, "2026-12-31");
    expect(joursActifs).toBe(3);
    expect(semaines.at(-1)!.map((c) => c.niveau)).toEqual([0, 0, 2, 1]);
  });
});
