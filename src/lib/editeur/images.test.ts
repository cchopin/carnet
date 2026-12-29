import { describe, expect, it } from "vitest";
import { nomCapture, nomImage, nomPiece, separerDeLaSuite } from "./images";

const DATE = new Date(2026, 11, 9, 8, 5, 3);

describe("images", () => {
  it("nomme les captures avec la date et l'heure locales", () => {
    expect(nomCapture(DATE)).toBe("capture-20261209-080503");
  });

  it("garde le nom des fichiers déposés, nettoyé", () => {
    expect(nomImage("Schéma réseau (v2).PNG", DATE)).toBe("Schéma-réseau-v2");
    expect(nomImage("plan_salle-serveurs.jpeg", DATE)).toBe("plan_salle-serveurs");
    expect(nomImage("../../etc/passwd.png", DATE)).toBe("etc-passwd");
  });

  it("horodate les images sans nom utile", () => {
    expect(nomImage("image.png", DATE)).toBe("capture-20261209-080503");
    expect(nomImage("", DATE)).toBe("capture-20261209-080503");
    expect(nomImage("???.png", DATE)).toBe("capture-20261209-080503");
  });

});

describe("pièces jointes", () => {
  it("garde le nom et l'extension, nettoyés", () => {
    const date = new Date(2026, 11, 9, 8, 5, 3);
    expect(nomPiece("Requête lente (v2).SQL", date)).toBe("Requête-lente-v2.sql");
    expect(nomPiece("rapport.final.pdf", date)).toBe("rapport-final.pdf");
    expect(nomPiece("Makefile", date)).toBe("Makefile");
  });
});

describe("liens insérés", () => {
  it("les sépare d'un titre ou d'un paragraphe qui suit", () => {
    expect(separerDeLaSuite("![](a.png)", "", "# Titre")).toBe("![](a.png)\n\n");
  });
  it("les laisse dans la phrase, ou seuls sur leur ligne", () => {
    expect(separerDeLaSuite("![](a.png)", "Voir ", "ici")).toBe("![](a.png)");
    expect(separerDeLaSuite("![](a.png)", "", "")).toBe("![](a.png)");
  });
});
