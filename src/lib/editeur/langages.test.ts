import { highlightTree, tagHighlighter, tags as t } from "@lezer/highlight";
import { describe, expect, it } from "vitest";
import guideEn from "../../../docs/guide.en.md?raw";
import guideFr from "../../../docs/guide.md?raw";
import { langageDuBloc, langagesProposes, propositionPour } from "./langages";

const genres = tagHighlighter([
  { tag: [t.keyword, t.operatorKeyword, t.modifier, t.controlKeyword], class: "motcle" },
  { tag: [t.string, t.special(t.string)], class: "chaine" },
  { tag: t.comment, class: "commentaire" },
  { tag: [t.number, t.bool, t.null, t.atom], class: "nombre" },
  { tag: [t.typeName, t.className, t.namespace], class: "type" },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.standard(t.name)], class: "fonction" },
  { tag: [t.propertyName, t.attributeName], class: "propriete" },
]);

/** Passages colorés d'un extrait : « genre:texte ». */
function colorer(nom: string, code: string): string[] {
  const passages: string[] = [];
  highlightTree(langageDuBloc(nom)!.parser.parse(code), genres, (de, a, genre) => passages.push(`${genre}:${code.slice(de, a).trim()}`));
  return passages;
}

describe("coloration des blocs de code", () => {
  it("colore les types et les appels de l'API Windows en C", () => {
    const code = "HANDLE hThread = OpenThread(THREAD_ALL_ACCESS, FALSE, 12); // reprend\nif (!hThread) return 1;";
    for (const nom of ["c", "cpp", "C++"])
      expect(colorer(nom, code)).toEqual(expect.arrayContaining(["type:HANDLE", "fonction:OpenThread", "nombre:12", "commentaire:// reprend", "motcle:if", "motcle:return"]));
  });

  it("colore l'assembleur, étiquettes et données comprises", () => {
    const passages = colorer("nasm", 'section .data\nmsg db "salut", 0x0A\nstart:\n  mov rax, 60 ; sortie\n  syscall');
    expect(passages).toEqual(
      expect.arrayContaining(["motcle:section", "motcle:db", 'chaine:"salut"', "nombre:0x0A", "fonction:mov", "type:rax", "nombre:60", "commentaire:; sortie", "fonction:syscall"]),
    );
    expect(passages).not.toContain("fonction:msg");
  });

  it.each([
    ["csharp", 'public class A { string s = "x"; }', "motcle:public"],
    ["rust", "fn main() { let x = 1; }", "motcle:fn"],
    ["go", "func main() { return }", "motcle:func"],
    ["java", "public class A {}", "motcle:public"],
    ["kotlin", "fun main() {}", "motcle:fun"],
    ["js", "const a = 1;", "motcle:const"],
    ["ts", "let a: number = 1;", "type:number"],
    ["tsx", "const a = <b>1</b>;", "motcle:const"],
    ["php", '$a = "x";', 'chaine:"x"'],
    ["php", '<?php\n$a = "x";', 'chaine:"x"'],
    ["html", "<p class='a'>b</p>", "type:p"],
    ["css", "a { color: red; }", "propriete:color"],
    ["ruby", "def a; end", "motcle:def"],
    ["lua", "local a = 1", "motcle:local"],
    ["ini", "; note\na=1", "commentaire:; note"],
    ["vba", "Dim a", "motcle:Dim"],
  ])("colore %s", (nom, code, attendu) => expect(colorer(nom, code)).toContain(attendu));

  it("propose chaque langage une fois, sous un nom que son étiquette retrouve", () => {
    const proposes = langagesProposes();
    expect(new Set(proposes.map((p) => p.nom)).size).toBe(proposes.length);
    for (const p of proposes) expect(propositionPour(p.etiquette)).toEqual(p);
    expect(propositionPour("H")?.nom).toBe("C");
    expect(propositionPour("mermaid")).toBeUndefined();
  });

  it("reconnaît toutes les étiquettes citées dans le guide", () => {
    for (const guide of [guideFr, guideEn]) {
      const ligne = guide.split("\n").find((l) => l.startsWith("| Étiquettes") || l.startsWith("| Labels"));
      const debut = guide.indexOf(ligne!);
      const tableau = guide.slice(debut, guide.indexOf("\n\n", debut));
      const noms = [...tableau.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
      expect(noms.length).toBeGreaterThan(50);
      for (const nom of noms) expect(langageDuBloc(nom), nom).not.toBeNull();
    }
  });
});
