import { describe, expect, it } from "vitest";
import { annotable, assezGrande, bordure, carreaux, copieAnnotee, couleursDuTour, epaisseur, moyenne, pointe, rectangle, type Trace } from "./annotation";

const trace = (outil: Trace["outil"], dx: number, dy: number): Trace => ({ outil, de: { x: 10, y: 10 }, a: { x: 10 + dx, y: 10 + dy }, couleur: "#e5484d" });

describe("annotation d'une image", () => {
  it("retient la zone quel que soit le sens du geste, sans sortir de l'image", () => {
    expect(rectangle({ de: { x: 90, y: 60 }, a: { x: 20, y: 10 } }, 100, 80)).toEqual({ x: 20, y: 10, l: 70, h: 50 });
    expect(rectangle({ de: { x: -20, y: 70 }, a: { x: 30.2, y: 200 } }, 100, 80)).toEqual({ x: 0, y: 70, l: 31, h: 10 });
  });

  it("ne garde pas un simple clic", () => {
    expect(assezGrande(trace("fleche", 1, 1), 5)).toBe(false);
    expect(assezGrande(trace("fleche", 0, 9), 5)).toBe(true);
    expect(assezGrande(trace("cadre", 0, 9), 5)).toBe(false);
    expect(assezGrande(trace("masque", -9, 9), 5)).toBe(true);
  });

  it("adapte le trait à la taille de l'image", () => {
    expect(epaisseur(300, 200)).toBe(3);
    expect(epaisseur(2600, 1600)).toBe(10);
  });

  it("dirige la pointe de la flèche vers son but", () => {
    const { ailes, creux } = pointe({ x: 0, y: 0 }, { x: 100, y: 0 }, 4);
    expect(ailes[0]).toEqual({ x: 80, y: 10 });
    expect(ailes[1]).toEqual({ x: 80, y: -10 });
    expect(creux).toEqual({ x: 85, y: 0 });
    // Une flèche plus courte que sa pointe ne part pas en arrière.
    expect(pointe({ x: 0, y: 0 }, { x: 6, y: 0 }, 4).ailes[0].x).toBe(0);
  });

  it("ne lit, pour un masque, que des pixels hors de la zone", () => {
    const zone = { x: 10, y: 10, l: 30, h: 20 };
    for (const b of bordure(zone, 100, 80)) {
      const dehors = b.x + b.l <= zone.x || b.x >= zone.x + zone.l || b.y + b.h <= zone.y || b.y >= zone.y + zone.h;
      expect(dehors).toBe(true);
    }
    expect(bordure(zone, 100, 80)).toHaveLength(4);
    expect(bordure({ x: 0, y: 0, l: 100, h: 80 }, 100, 80)).toEqual([]);
    expect(moyenne([])).toEqual([128, 128, 128]);
    expect(moyenne([[0, 10, 20, 255, 100, 30, 40, 255]])).toEqual([50, 20, 30]);
  });

  it("ne lit jamais un pixel caché par un masque voisin", () => {
    // Le secret est noir, le reste de l'image est blanc.
    const zones = [{ x: 10, y: 10, l: 20, h: 20 }, { x: 30, y: 10, l: 20, h: 20 }];
    const lire = (b: { x: number; y: number; l: number; h: number }) =>
      Array.from({ length: b.l * b.h }, (_, i) => {
        const [x, y] = [b.x + (i % b.l), b.y + Math.floor(i / b.l)];
        const cache = x >= 10 && x < 50 && y >= 10 && y < 30;
        return cache ? [0, 0, 0, 255] : [255, 255, 255, 255];
      }).flat();
    expect(couleursDuTour(zones, 100, 80, lire)).toEqual([[255, 255, 255], [255, 255, 255]]);
  });

  it("couvre toute la zone de carreaux, sans déborder", () => {
    const zone = { x: 5, y: 7, l: 50, h: 23 };
    const liste = carreaux(zone, [255, 255, 255], 12);
    expect(liste.reduce((aire, c) => aire + c.l * c.h, 0)).toBe(50 * 23);
    expect(Math.max(...liste.map((c) => c.x + c.l))).toBe(55);
    expect(Math.max(...liste.map((c) => c.y + c.h))).toBe(30);
  });

  it("nomme la copie d'après l'original", () => {
    expect(copieAnnotee("Projets/assets/capture.png", "annotée")).toEqual({ nom: "capture-annotée.png", type: "image/png" });
    expect(copieAnnotee("assets/photo.JPEG", "annotée")).toEqual({ nom: "photo-annotée.jpg", type: "image/jpeg" });
    expect(copieAnnotee("assets/capture-annotée-2.png", "annotée").nom).toBe("capture-annotée.png");
  });

  it("n'annote ni image animée ni dessin vectoriel", () => {
    expect(["a.png", "a.JPG", "a.webp?x"].every(annotable)).toBe(true);
    expect(["a.gif", "a.svg", "a"].some(annotable)).toBe(false);
  });
});
