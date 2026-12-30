import { describe, expect, it } from "vitest";
import css from "../app.css?raw";
import dialogue from "./composants/DialogueApparence.svelte?raw";
import { contraste, lisible, melanger } from "./couleurs";
import { extremes } from "./textures";
import { CONTRASTE_TEXTE, TEXTURE_LATERALE, TEXTURE_PAGE, THEMES, themeDe, variables } from "./themes";

const nomsCss = [...css.slice(0, css.indexOf("@media")).matchAll(/^\s+(--[a-z-]+): (?:#|rgba)/gm)].map((t) => t[1]);

describe("couleurs", () => {
  it("mélange et mesure le contraste", () => {
    expect(melanger("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(contraste("#ffffff", "#000000")).toBeCloseTo(21);
  });

  it("ne touche pas une couleur déjà lisible et corrige les autres", () => {
    expect(lisible("#000000", ["#ffffff"], 4.5)).toBe("#000000");
    expect(contraste(lisible("#ffff00", ["#ffffff"], 4.5), "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(contraste(lisible("#101010", ["#000000"], 4.5), "#000000")).toBeGreaterThanOrEqual(4.5);
  });
});

describe("thèmes", () => {
  it("ont chacun leur nom et leur identifiant", () => {
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length);
    expect(new Set(THEMES.map((t) => t.nom())).size).toBe(THEMES.length);
    expect(themeDe("inconnu").id).toBe("carnet");
  });

  it("montre « Carnet » avec ses vraies couleurs dans la fenêtre Apparence", () => {
    const lire = (texte: string) => [...texte.matchAll(/(--[a-z-]+): (#[0-9a-f]{6});/g)].map((t) => `${t[1]} ${t[2]}`);
    const coupe = css.indexOf("@media");
    const [claires, sombres] = dialogue.slice(dialogue.indexOf(".carnet {")).split(".carnet.sombre {");
    expect(lire(claires).length).toBeGreaterThan(8);
    for (const couleur of lire(claires)) expect(lire(css.slice(0, coupe))).toContain(couleur);
    for (const couleur of lire(sombres)) expect(lire(css.slice(coupe))).toContain(couleur);
  });

  const cas = THEMES.filter((t) => t.palettes).flatMap((t) => [false, true].map((sombre) => ({ id: t.id, sombre, t })));

  it.each(cas)("$id (sombre : $sombre) : complet et lisible", ({ t, sombre }) => {
    for (const palette of Object.values(t.palettes!)) expect(palette).toMatch(/^([0-9a-f]{6} ){11}[0-9a-f]{6}$/);
    const v = variables(t, sombre)!;
    // Toute couleur de `app.css` est redéfinie, sauf l'ombre, commune à tous.
    expect(Object.keys(v).filter((n) => !n.startsWith("--texture")).sort()).toEqual([...nomsCss].sort());
    const lisibles = (texte: string, fond: string) => expect(contraste(v[texte], v[fond]), `${texte} sur ${fond}`).toBeGreaterThanOrEqual(CONTRASTE_TEXTE);
    for (const fond of ["--fond", "--fond-lateral", "--fond-flottant", "--fond-survol", "--fond-actif"])
      for (const texte of ["--texte", "--texte-discret", "--accent"]) lisibles(texte, fond);
    for (const texte of Object.keys(v).filter((n) => /^--code-(?!fond)/.test(n))) lisibles(texte, "--code-fond");
    lisibles("--accent-texte", "--accent");
    lisibles("--erreur-texte", "--erreur-fond");
    expect(contraste(v["--fond"], "#ffffff") > 7).toBe(sombre);
  });

  it.each(cas.filter(({ t }) => t.nappes))("$id (sombre : $sombre) : lisible sur sa texture, dessinée sans rien télécharger", ({ t, sombre }) => {
    const v = variables(t, sombre)!;
    const nappes = t.nappes![sombre ? "sombre" : "clair"];
    const fonds = [...extremes(v["--fond"], nappes, TEXTURE_PAGE), ...extremes(v["--fond-lateral"], nappes, TEXTURE_LATERALE)];
    for (const fond of fonds)
      for (const texte of ["--texte", "--texte-discret", "--accent"]) expect(contraste(v[texte], fond)).toBeGreaterThanOrEqual(CONTRASTE_TEXTE);
    for (const nom of ["--texture-page", "--texture-laterale"]) expect(v[nom]).toMatch(/^url\("data:image\/svg\+xml,[^"]+"\)$/);
  });
});
