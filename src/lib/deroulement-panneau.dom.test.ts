// @vitest-environment jsdom
import { flushSync, mount, unmount } from "svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(async () => []), convertFileSrc: (c: string) => c }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

import PanneauDeroulement from "./composants/PanneauDeroulement.svelte";
import { suivre, type Changement } from "./deroulement";
import { etat, pont } from "./etat.svelte";

let texte: string;
let panneau: ReturnType<typeof mount>;
const bouton = (nom: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === nom)!;

beforeEach(() => {
  texte = "---\ntype: déroulement\ndébut: 2026-12-31 14:05\nfin:\n---\n# P\n\n- [ ] un\n- [ ] deux\n";
  etat.onglets = [{ id: 1, espace: "e", chemin: "p.md", contenu: texte, modifie: false } as (typeof etat.onglets)[number]];
  etat.actif = 1;
  pont.texte = () => texte;
  pont.modifier = (changements: Changement[]) => {
    for (const c of [...changements].sort((a, b) => b.from - a.from)) texte = texte.slice(0, c.from) + c.insert + texte.slice(c.to);
    etat.deroulement = suivre(texte);
  };
  etat.deroulement = suivre(texte);
  panneau = mount(PanneauDeroulement, { target: document.body });
  flushSync();
});

afterEach(() => void unmount(panneau));

it("avance d'étape en étape, puis écrit la fin", () => {
  expect(document.body.textContent).toContain("Étape 1 sur 2");
  bouton("Fait").click();
  flushSync();
  expect(texte).toMatch(/- \[x\] un \(\d\d:\d\d\)/);
  expect(document.body.textContent).toContain("Étape 2 sur 2");
  bouton("Passer").click();
  flushSync();
  expect(texte).toMatch(/deux \(passée à \d\d:\d\d\)/);
  bouton("Terminer et écrire le bilan").click();
  flushSync();
  expect(texte).toMatch(/^fin: \d{4}-\d\d-\d\d \d\d:\d\d$/m);
  expect(document.querySelector("section")).toBeNull();
});
