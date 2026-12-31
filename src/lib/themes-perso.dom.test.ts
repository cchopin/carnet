// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import css from "../app.css?raw";
import guideEn from "../../docs/themes.en.md?raw";
import guideFr from "../../docs/themes.md?raw";
import { THEMES, themeDe, variables } from "./themes";
import { CLE_THEMES, importerTheme, nomDeFichier, PALETTES_CARNET, retirerTheme, themeChoisi, themesPerso, versFichier } from "./themes-perso";

const importer = (contenu: unknown) => importerTheme(new File([typeof contenu === "string" ? contenu : JSON.stringify(contenu)], "theme.json"));
const moka = () => JSON.parse(versFichier(themeDe("moka"))) as { name: string; light?: Record<string, string>; dark: Record<string, string>; clouds?: unknown };

beforeEach(() => localStorage.clear());

describe("thèmes personnels", () => {
  it.each(THEMES.map((t) => [t.id, t] as const))("%s : enregistré puis importé, il garde ses couleurs", async (_id, theme) => {
    const relu = await importer(versFichier(theme));
    expect(relu.nom()).toBe(theme.nom());
    if (theme.palettes) for (const sombre of [false, true]) expect(variables(relu, sombre)).toEqual(variables(theme, sombre));
    expect(themeChoisi(relu.id).id).toBe(relu.id);
  });

  it("donne au thème « Carnet » les couleurs de app.css", () => {
    const noms = ["fond", "fond-lateral", "texte", "texte-discret", "accent", "code-en-ligne", "code-nombre", "code-propriete", "code-chaine", "code-type", "code-fonction", "code-motcle"];
    const coupe = css.indexOf("@media");
    const lire = (texte: string) => noms.map((nom) => new RegExp(`--${nom}: #([0-9a-f]{6})`).exec(texte)![1]).join(" ");
    expect(PALETTES_CARNET).toEqual({ clair: lire(css.slice(0, coupe)), sombre: lire(css.slice(coupe)) });
  });

  it("accepte encore les noms de couleurs de la 0.9.0", async () => {
    const anciens = { error: "red", number: "orange", property: "yellow", string: "green", type: "cyan", function: "blue", keyword: "purple" };
    let texte = versFichier(themeDe("moka"));
    for (const [nom, ancien] of Object.entries(anciens)) texte = texte.replaceAll(`"${nom}":`, `"${ancien}":`);
    expect(texte).not.toContain('"keyword"');
    const relu = await importer(texte);
    for (const sombre of [false, true]) expect(variables(relu, sombre)).toEqual(variables(themeDe("moka"), sombre));
    expect(localStorage.getItem(CLE_THEMES)).toContain('"keyword"');
    await expect(importer(texte.replace(/"red": "[^"]*"/, '"red": "x"'))).rejects.toThrow(".red");
  });

  it("remplace le thème du même nom, et le retire", async () => {
    const theme = moka();
    await importer(theme);
    theme.dark.background = "#000000";
    const { id } = await importer(theme);
    expect(themesPerso()).toHaveLength(1);
    expect(variables(themeChoisi(id), true)!["--fond"]).toBe("#000000");
    retirerTheme(id);
    expect(themesPerso()).toEqual([]);
    expect(themeChoisi(id).id).toBe("carnet");
  });

  it("laisse les couleurs de Carnet au mode absent", async () => {
    const theme = moka();
    delete theme.light;
    const relu = await importer(theme);
    expect(variables(relu, false)).toBeNull();
    expect(variables(relu, true)).not.toBeNull();
  });

  it("refuse ce qui n'est pas un thème, en disant quoi corriger", async () => {
    const avec = (changement: object) => ({ ...moka(), ...changement });
    const cas: [unknown, string][] = [
      ["{", "JSON valide"],
      ["[]", "pas un thème"],
      ["null", "pas un thème"],
      [`"${"a".repeat(70000)}"`, "pas un thème"],
      [avec({ name: "" }), "name"],
      [avec({ name: "a".repeat(41) }), "name"],
      [{ name: "x" }, "light"],
      [avec({ dark: [] }), "dark"],
      [avec({ dark: { ...moka().dark, error: "red" } }), "dark.error"],
      // Une valeur ne doit rien pouvoir ajouter à la feuille de style ni au dessin du fond.
      [avec({ dark: { ...moka().dark, error: "#ff0000;background:url(//x)" } }), "dark.error"],
      [avec({ clouds: { dark: ["#ff0000"] } }), "clouds.dark"],
      [avec({ clouds: { dark: ["#ff0000", '"/><script>'] } }), "clouds.dark"],
      [avec({ dark: { ...moka().dark, background: "#ffffff", sidebar: "#000000" } }), "sidebar"],
    ];
    for (const [contenu, extrait] of cas) await expect(importer(contenu), extrait).rejects.toThrow(extrait);
    expect(themesPerso()).toEqual([]);
  });

  it("ignore un stockage abîmé sans perdre les thèmes valides", async () => {
    for (const texte of ["{", "null", "3", "[1, null, {}]"]) {
      localStorage.setItem(CLE_THEMES, texte);
      expect(themesPerso()).toEqual([]);
    }
    localStorage.setItem(CLE_THEMES, JSON.stringify([{}, moka()]));
    expect(themesPerso()).toHaveLength(1);
  });

  it("propose un nom de fichier sans danger", async () => {
    expect(nomDeFichier(themeDe("nebuleuse"))).toBe("theme-nebuleuse.json");
    expect(nomDeFichier(await importer({ ...moka(), name: "../../x" }))).toBe("theme-x.json");
    expect(nomDeFichier(await importer({ ...moka(), name: "夜" }))).toBe("theme-carnet.json");
  });

  it.each([["fr", guideFr], ["en", guideEn]])("la documentation (%s) donne des exemples qui s'importent", async (_langue, guide) => {
    const exemples = [...guide.matchAll(/```json\n([\s\S]*?)```/g)].map((t) => t[1]);
    expect(exemples.length).toBeGreaterThanOrEqual(2);
    for (const exemple of exemples) await importer(exemple);
  });
});
