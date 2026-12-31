import { afterEach, describe, expect, it } from "vitest";
import { type Changement, corpsEtape, estDeroulement, estProcedure, etapesDe, ligneMarquee, marquerEtape, nomDeroulement, preparerDeroulement, suivre, terminer } from "./deroulement";
import { definirLangue } from "./langue";

const PROCEDURE = `---
tags: [procedure, sql]
base: PAIE
---
# Bascule de {{base}}

- Durée : 10 min

## Avant de commencer

- [x] Prévenir l'équipe

## Étapes

1. Arrêter les travaux

   \`\`\`sql
   1. pas une étape
   USE {{base}};
   \`\`\`
2. Basculer
   - détail

## Retour arrière

1. Rebasculer
- [ ] Vérifier le retour

## Déroulements

| Date |
|---|
`;
const QUAND = new Date(2026, 11, 31, 14, 5);
const copie = () => preparerDeroulement(PROCEDURE, "Bascule", "Bascule", QUAND);

function appliquer(texte: string, changements: Changement[]): string {
  return [...changements].sort((a, b) => b.from - a.from).reduce((t, c) => t.slice(0, c.from) + c.insert + t.slice(c.to), texte);
}

afterEach(() => definirLangue("fr"));

describe("déroulement d'une procédure", () => {
  it("reconnaît une procédure et un déroulement", () => {
    expect(estProcedure(PROCEDURE)).toBe(true);
    expect(estProcedure("---\ntags:\n  - procédure\n---\n")).toBe(true);
    expect(estProcedure("---\ntype: procédure\n---\n")).toBe(true);
    expect(estProcedure("---\ntags: [sql]\n---\nprocedure")).toBe(false);
    expect(estDeroulement(copie())).toBe(true);
    expect(estProcedure(copie())).toBe(false);
  });

  it("prépare une copie datée, étapes numérotées comprises, sans toucher au code ni au retour arrière", () => {
    expect(copie()).toBe(`---
type: déroulement
début: 2026-12-31 14:05
tags: [déroulement, sql]
base: PAIE
---
# Bascule de {{base}}, 31/12/2026 à 14:05

Procédure suivie : [[Bascule]]

- Durée : 10 min

## Avant de commencer

- [ ] Prévenir l'équipe

## Étapes

1. [ ] Arrêter les travaux

   \`\`\`sql
   1. pas une étape
   USE {{base}};
   \`\`\`
2. [ ] Basculer
   - détail

## Retour arrière

1. Rebasculer
- [ ] Vérifier le retour
`);
  });

  it("donne un titre à une procédure qui n'en a pas, même sans en-tête", () => {
    expect(preparerDeroulement("1. a\n", "Nom", "dossier/Nom", QUAND)).toBe(
      "---\ntype: déroulement\ndébut: 2026-12-31 14:05\n---\n# Nom, 31/12/2026 à 14:05\n\nProcédure suivie : [[dossier/Nom]]\n\n1. [ ] a\n",
    );
    expect(nomDeroulement("Nom", QUAND)).toBe("Nom - 2026-12-31 14h05");
  });

  it("lit une procédure aux fins de ligne Windows", () => {
    const texte = preparerDeroulement("---\r\nbase: X\r\n---\r\n# P\r\n\r\n1. Arrêter {{base}}\r\n2. Relancer\r\n", "P", "P", QUAND);
    expect(texte).not.toContain("\r");
    expect(suivre(texte)!.etapes.map((e) => e.texte)).toEqual(["Arrêter {{base}}", "Relancer"]);
  });

  it("remplit une ligne de fin vide aux fins de ligne Windows, sans la doubler", () => {
    const texte = "---\r\ntype: run\r\nfin:\r\n---\r\n- [x] a\r\n";
    const [entete] = terminer(texte, QUAND);
    expect(texte.slice(entete.from, entete.to)).toBe("fin:\r\n");
  });

  it("ne perd pas une valeur qui porte le nom d'un champ de Carnet", () => {
    const texte = preparerDeroulement("---\nfin: 22:00\nbase: X\n---\n1. Avant {{fin}}, sur {{base}}\n", "P", "P", QUAND);
    expect(texte).toContain("1. [ ] Avant 22:00, sur {{base}}");
    expect(suivre(texte)!.fin).toBeNull();
  });

  it("suit les étapes dans l'ordre, sans celles du retour arrière", () => {
    const texte = copie();
    const suivi = suivre(texte)!;
    expect(suivi.etapes.map((e) => [e.section, e.texte, e.etat])).toEqual([
      ["Avant de commencer", "Prévenir l'équipe", "afaire"],
      ["Étapes", "Arrêter les travaux", "afaire"],
      ["Étapes", "Basculer", "afaire"],
    ]);
    expect(corpsEtape(texte, suivi.etapes[1])).toBe("Arrêter les travaux\n\n```sql\n1. pas une étape\nUSE {{base}};\n```");
    expect(suivre(PROCEDURE)).toBeNull();
  });

  it("marque une étape faite ou passée, avec une remarque, et la rend", () => {
    let texte = copie();
    texte = appliquer(texte, marquerEtape(texte, etapesDe(texte)[0], "passee", QUAND));
    texte = appliquer(texte, marquerEtape(texte, etapesDe(texte)[1], "faite", QUAND, "lent\nmais bon"));
    expect(texte).toContain("- [x] Prévenir l'équipe (passée à 14:05)");
    expect(texte).toContain("1. [x] Arrêter les travaux (14:05)");
    expect(texte).toContain("   ```\n\n   Remarque : lent mais bon\n2. [ ]");
    expect(etapesDe(texte).map((e) => [e.texte, e.etat, e.heure])).toEqual([
      ["Prévenir l'équipe", "passee", "14:05"],
      ["Arrêter les travaux", "faite", "14:05"],
      ["Basculer", "afaire", null],
    ]);
    expect(suivre(texte)!.courante).toBe(2);
    texte = appliquer(texte, marquerEtape(texte, etapesDe(texte)[0], "afaire", QUAND));
    expect(texte).toContain("- [ ] Prévenir l'équipe\n");
  });

  it("garde une heure écrite dans le texte de l'étape", () => {
    const faite = ligneMarquee("- [ ] Couper (22:00)", "faite", "22:03");
    expect(faite).toBe("- [x] Couper (22:00) (22:03)");
    expect(ligneMarquee(faite, "afaire", "")).toBe("- [ ] Couper (22:00)");
  });

  it("termine avec un bilan, une seule fois", () => {
    let texte = copie();
    texte = appliquer(texte, marquerEtape(texte, etapesDe(texte)[0], "faite", QUAND));
    texte = appliquer(texte, terminer(texte, new Date(2027, 0, 1, 0, 10)));
    expect(texte).toContain("base: PAIE\nfin: 2027-01-01 00:10\n---\n");
    expect(texte).toContain(
      "[[Bascule]]\n\n## Bilan\n\n- Début : 31/12/2026 à 14:05\n- Fin : 01/01/2027 à 00:10\n- Durée : 10 h 05\n- Étapes faites : 1\n- Étapes passées : 0\n- Étapes laissées : 2\n\n- Durée",
    );
    expect(suivre(texte)!.fin).toBe("2027-01-01 00:10");
    expect(terminer(texte, QUAND)).toEqual([]);
  });

  it("écrit en anglais et relit les deux langues", () => {
    definirLangue("en");
    const texte = preparerDeroulement("---\ntags: procedure\n---\n# Failover\n\n1. Stop\n", "Failover", "Failover", QUAND);
    expect(texte).toContain("type: run\nstart: 2026-12-31 14:05\ntags: run\n");
    expect(texte).toContain("# Failover, 31/12/2026 at 14:05\n\nProcedure followed: [[Failover]]");
    definirLangue("fr");
    expect(suivre(texte)!.debut).toBe("2026-12-31 14:05");
  });
});
