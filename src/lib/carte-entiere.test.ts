import { describe, expect, it } from "vitest";
import type { Place, Reseau } from "./carte";
import { nomsVisibles, placerTout, rayon } from "./carte-entiere";

const reseau = (...liens: string[]): Reseau => ({
  notes: [],
  aretes: liens.map((l) => ({ de: l[0], vers: l[1] })),
  casses: [],
  isolees: [],
});
const etendue = (places: Map<string, Place>, axe: "x" | "y") => {
  const valeurs = [...places.values()].map((p) => p[axe]);
  return Math.max(...valeurs) - Math.min(...valeurs);
};

describe("placement de tout l'espace", () => {
  it("ne superpose aucune note, toujours pareil", () => {
    const r = reseau("ab", "ac", "ad", "bc", "de", "xy");
    const places = placerTout(r);
    const points = [...places.values()];
    expect(points.length).toBe(7);
    for (const [i, p] of points.entries()) {
      expect(Number.isFinite(p.x + p.y)).toBe(true);
      for (const q of points.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(40);
    }
    expect(placerTout(r)).toEqual(places);
    expect(placerTout(reseau()).size).toBe(0);
  });

  it("suit le sens de la zone, sur un écran large ou haut", () => {
    const r = reseau("ab", "bc", "cd", "de", "xy", "yz");
    const [large, haut] = [placerTout(r, 1.8), placerTout(r, 0.6)];
    expect(etendue(large, "x")).toBeGreaterThan(etendue(large, "y"));
    expect(etendue(haut, "y")).toBeGreaterThan(etendue(haut, "x"));
  });
});

describe("noms affichés", () => {
  const nom = () => "un nom assez long";
  const poids = new Map([["a", 1], ["b", 5], ["c", 1]]);

  it("cherche une place libre autour de la note avant de renoncer", () => {
    const places = new Map([["a", { x: 0, y: 0 }], ["b", { x: 30, y: 0 }], ["c", { x: 400, y: 0 }]]);
    const noms = nomsVisibles(places, poids, 1, nom, new Set());
    expect(noms.get("b")).toEqual({ x: 0, y: rayon(5) + 13, ancre: "middle" });
    expect(noms.get("a")!.ancre).toBe("end");
    expect(noms.size).toBe(3);
  });

  it("ne pose pas un nom sur une autre note, ni hors de la carte", () => {
    const places = new Map([["a", { x: 0, y: 0 }], ["b", { x: 0, y: 22 }], ["c", { x: 0, y: -22 }]]);
    expect(nomsVisibles(places, poids, 1, nom, new Set()).get("a")!.ancre).toBe("start");
    expect(nomsVisibles(places, poids, 1, nom, new Set(), 20).size).toBe(0);
    expect(nomsVisibles(places, poids, 1, nom, new Set(["a"]), 20).has("a")).toBe(true);
  });

  it("nomme d'abord une note urgente", () => {
    const places = new Map([["a", { x: 0, y: 0 }], ["b", { x: 0, y: 14 }]]);
    const noms = (urgentes: string[]) => [...nomsVisibles(places, poids, 1, nom, new Set(), Infinity, new Set(urgentes)).keys()][0];
    expect(noms([])).toBe("b");
    expect(noms(["a"])).toBe("a");
  });
});
