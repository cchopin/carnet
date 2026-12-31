import { describe, expect, it } from "vitest";
import { champsDeclares, champsEmployes, ecrireValeur, finEntete, remplirNote, remplirTrous, valeursDe } from "./trous";

const NOTE = `---
tags: [procedure]
base: PAIE
serveur:
gens:
  - Paul
note: "a: b" 
---
# Titre {{base}}

{{ base }} sur {{serveur}}, {{inconnu}} et {{ item.nom }}
`;

describe("trous d'une note", () => {
  it("lit les textes simples de l'en-tête, pas les listes", () => {
    expect(champsDeclares(NOTE).map((c) => [c.nom, c.valeur])).toEqual([["base", "PAIE"], ["serveur", ""], ["note", "a: b"]]);
    for (const c of champsDeclares(NOTE)) expect(NOTE.slice(0, c.debut).endsWith(`${c.nom}:`)).toBe(true);
  });

  it("ne propose que les champs employés dans le texte", () => {
    expect(champsEmployes(NOTE).map((c) => c.nom)).toEqual(["base", "serveur"]);
    expect(champsEmployes("---\nbase: x\n---\ntexte")).toEqual([]);
    expect(champsEmployes("{{base}} sans en-tête")).toEqual([]);
  });

  it("remplit les trous et laisse les autres accolades", () => {
    expect(remplirNote(NOTE)).toContain("# Titre PAIE\n\nPAIE sur {{serveur}}, {{inconnu}} et {{ item.nom }}");
    expect(remplirTrous("{{base}} {{serveur}} {{serveur}}", valeursDe(champsDeclares(NOTE)))).toEqual({
      texte: "PAIE {{serveur}} {{serveur}}",
      manquants: ["serveur"],
    });
  });

  it("ne prend pas un signe dollar de la valeur pour un motif", () => {
    expect(remplirNote("---\na: $& $1\n---\n{{a}}")).toBe("---\na: $& $1\n---\n$& $1");
  });

  it("laisse les variables d'un modèle à Carnet", () => {
    expect(champsDeclares("---\ndate: {{date}}\n---\n{{date}}")).toEqual([]);
  });

  it.each(["PAIE", "", "srv-01\\PROD", "a: b", " bord ", "#1", "[x]", 'dit "oui"', "l'été", "https://a.b/c", "x #y", "- a", "fin:"])(
    "relit la valeur écrite %j",
    (valeur) => {
      expect(champsDeclares(`---\nv: ${ecrireValeur(valeur)}\n---\n`)[0].valeur).toBe(valeur);
    },
  );

  it("trouve la fin de l'en-tête", () => {
    expect(finEntete("texte\n---\n")).toBe(0);
    expect(finEntete("---\na: 1\n---\nx")).toBe(13);
    expect(finEntete("---\n---\nx")).toBe(8);
    expect(finEntete("---\nsans fin")).toBe(0);
  });
});
