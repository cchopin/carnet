<script lang="ts">
  import { ask } from "@tauri-apps/plugin-dialog";
  import { onMount } from "svelte";
  import { exporterFichier } from "../api";
  import { APPARENCE_CHANGEE, choisirApparence, enSombre, lireApparence, type Mode } from "../apparence";
  import { etat, signaler } from "../etat.svelte";
  import { tr } from "../langue";
  import { mobile } from "../plateforme";
  import { FAMILLES, THEME_CARNET, variables, type Theme } from "../themes";
  import { importerTheme, nomDeFichier, retirerTheme, themeChoisi, themesPerso, versFichier } from "../themes-perso";

  let choix = $state(lireApparence());
  let sombre = $state(enSombre());
  let perso = $state.raw(themesPerso());
  let message = $state("");
  let champ: HTMLInputElement;
  const familles = $derived(perso.length ? [{ nom: () => tr("Mes thèmes"), themes: perso }, ...FAMILLES] : FAMILLES);

  const MODES: [Mode, string][] = [
    ["systeme", tr("Comme le système")],
    ["clair", tr("Clair")],
    ["sombre", tr("Sombre")],
  ];

  const fermer = () => (etat.dialogueApparence = false);

  function choisir(nouveau: Partial<typeof choix>) {
    choix = { ...choix, ...nouveau };
    void choisirApparence($state.snapshot(choix)).catch(signaler);
  }

  /** Lance un geste sur les thèmes personnels. Son résultat s'affiche dans la fenêtre, qui cache le reste. */
  async function gerer(geste: () => Promise<string | null>) {
    message = "";
    try {
      message = (await geste()) ?? "";
    } catch (e) {
      message = e instanceof Error ? e.message : String(e);
    }
    perso = themesPerso();
  }

  async function importer() {
    const fichier = champ.files?.[0];
    // Vidé tout de suite : le même fichier, corrigé, doit pouvoir être choisi à nouveau.
    champ.value = "";
    if (!fichier) return;
    await gerer(async () => {
      const theme = await importerTheme(fichier);
      choisir({ theme: theme.id });
      return tr("Thème « {0} » importé", theme.nom());
    });
  }

  const enregistrer = () =>
    gerer(async () => {
      const theme = themeChoisi(choix.theme);
      const chemin = await exporterFichier(nomDeFichier(theme), new TextEncoder().encode(versFichier(theme)));
      return chemin && tr("Thème enregistré : {0}", chemin);
    });

  const retirer = (theme: Theme) =>
    gerer(async () => {
      const accord = await ask(tr("Retirer le thème « {0} » ? Sans son fichier, il faudra le refaire.", theme.nom()), {
        title: tr("Retirer le thème"),
        kind: "warning",
        okLabel: tr("Retirer"),
        cancelLabel: tr("Annuler"),
      });
      if (!accord) return null;
      retirerTheme(theme.id);
      if (choix.theme === theme.id) choisir({ theme: THEME_CARNET });
      return null;
    });

  /** Couleurs de l'aperçu. Celles de « Carnet » viennent de la classe `carnet`. */
  const style = (theme: Theme) =>
    Object.entries(variables(theme, sombre) ?? {}).map(([nom, valeur]) => `${nom}: ${valeur}`).join("; ");

  onMount(() => {
    const relire = () => (sombre = enSombre());
    window.addEventListener(APPARENCE_CHANGEE, relire);
    return () => window.removeEventListener(APPARENCE_CHANGEE, relire);
  });
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === "Escape") fermer();
  }}
/>

<div class="voile" role="presentation" onclick={fermer}>
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events -->
  <div class="cadre" role="dialog" tabindex="-1" aria-modal="true" aria-labelledby="titre-apparence" onclick={(e) => e.stopPropagation()}>
    <header>
      <h2 id="titre-apparence">{tr("Apparence")}</h2>
      <button onclick={fermer}>{tr("Fermer")}</button>
    </header>
    {#if !mobile}
      <div class="modes" role="group" aria-label={tr("Clair ou sombre")}>
        {#each MODES as [mode, nom] (mode)}
          <button aria-pressed={choix.mode === mode} onclick={() => choisir({ mode })}>{nom}</button>
        {/each}
      </div>
    {/if}
    <div class="personnels">
      <button onclick={() => champ.click()}>{tr("Importer un thème...")}</button>
      {#if !mobile}<button onclick={enregistrer}>{tr("Enregistrer ce thème dans un fichier...")}</button>{/if}
      <input bind:this={champ} type="file" accept=".json,application/json" hidden onchange={importer} />
      <p role="status">{message || tr("Pour créer le vôtre : enregistrez un thème, changez ses couleurs, importez-le.")}</p>
    </div>
    <div class="familles">
      {#each familles as famille (famille.nom())}
        <h3>{famille.nom()}</h3>
        <div class="themes" role="group" aria-label={famille.nom()}>
          {#each famille.themes as theme (theme.id)}
            <div class="carte">
              <button class="theme" aria-pressed={choix.theme === theme.id} onclick={() => choisir({ theme: theme.id })}>
                <span class="apercu" class:carnet={!variables(theme, sombre)} class:sombre style={style(theme)} aria-hidden="true">
                  <span class="lateral"><i class="actif"></i><i></i><i></i></span>
                  <span class="page">
                    <b>Aa</b>
                    <span class="ligne"></span>
                    <span class="ligne courte"></span>
                    <span class="points">
                      {#each ["--accent", "--code-motcle", "--code-chaine", "--code-nombre", "--code-type"] as couleur (couleur)}
                        <i style:background="var({couleur})"></i>
                      {/each}
                    </span>
                  </span>
                </span>
                {theme.nom()}
              </button>
              {#if perso.includes(theme)}
                <button class="retirer" aria-label={tr("Retirer le thème « {0} »", theme.nom())} title={tr("Retirer le thème")} onclick={() => retirer(theme)}>×</button>
              {/if}
            </div>
          {/each}
        </div>
      {/each}
    </div>
  </div>
</div>

<style>
  .voile {
    position: fixed;
    inset: 0;
    z-index: 10;
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding-top: 8vh;
    background: rgba(0, 0, 0, 0.3);
  }
  .cadre {
    width: min(720px, 92vw);
    max-height: 82vh;
    display: flex;
    flex-direction: column;
    background: var(--fond);
    border: 1px solid var(--bord);
    border-radius: 10px;
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.3);
  }
  .cadre:focus {
    outline: none;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 18px 10px;
  }
  h2 {
    margin: 0;
    font-size: 15px;
  }
  .modes {
    display: flex;
    gap: 6px;
    padding: 0 18px 12px;
  }
  .modes button[aria-pressed="true"] {
    border-color: var(--accent);
    background: var(--accent-doux);
  }
  .personnels {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 0 18px 12px;
  }
  .personnels p {
    flex-basis: 100%;
    margin: 2px 0 0;
    color: var(--texte-discret);
    font-size: 12px;
    overflow-wrap: anywhere;
    user-select: text;
    -webkit-user-select: text;
  }
  .carte {
    position: relative;
    display: flex;
    min-width: 0;
  }
  .retirer {
    position: absolute;
    top: 10px;
    right: 10px;
    width: 22px;
    height: 22px;
    padding: 0;
    background: var(--fond-flottant);
    line-height: 1;
  }
  .themes {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
    gap: 10px;
  }
  .familles {
    padding: 0 18px 18px;
    overflow-y: auto;
  }
  h3 {
    margin: 14px 0 8px;
    color: var(--texte-discret);
    font-size: 12px;
    font-weight: 600;
  }
  h3:first-child {
    margin-top: 0;
  }
  .theme {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 6px;
    text-align: left;
  }
  .theme[aria-pressed="true"] {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }
  .apercu {
    /* La texture du thème en cours ne doit pas déborder sur les autres aperçus. */
    --texture-laterale: none;
    --police: -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif;
    display: flex;
    height: 74px;
    overflow: hidden;
    border: 1px solid var(--bord);
    border-radius: 5px;
    background: var(--fond);
    color: var(--texte);
  }
  /* Couleurs de `app.css`, que le thème en cours recouvre sur la page. */
  .carnet {
    --fond: #ffffff;
    --fond-lateral: #f5f4f1;
    --fond-actif: #dfe3ea;
    --bord: #e0ddd6;
    --texte: #1f2328;
    --texte-discret: #6c7179;
    --accent: #2f66ad;
    --code-motcle: #a626a4;
    --code-chaine: #2f7d32;
    --code-nombre: #b5560b;
    --code-type: #0b6e99;
  }
  .carnet.sombre {
    --fond: #1c1d21;
    --fond-lateral: #232429;
    --fond-actif: #3a3f4c;
    --bord: #35373d;
    --texte: #e4e5e9;
    --texte-discret: #9a9da6;
    --accent: #7fb2ee;
    --code-motcle: #d19ae6;
    --code-chaine: #9bcf8a;
    --code-nombre: #e0a36a;
    --code-type: #7cc7e8;
  }
  .lateral {
    display: flex;
    flex-direction: column;
    gap: 5px;
    width: 30%;
    padding: 9px 5px;
    background: var(--fond-lateral) var(--texture-laterale, none) 0 0 / 300px;
    border-right: 1px solid var(--bord);
  }
  .lateral i {
    height: 7px;
    border-radius: 3px;
    background: var(--bord);
  }
  .lateral .actif {
    background: var(--fond-actif);
  }
  .page {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 6px 8px;
  }
  .page b {
    font-family: var(--police, -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif);
    font-size: 14px;
    line-height: 1.2;
  }
  .ligne {
    height: 3px;
    border-radius: 2px;
    background: var(--texte-discret);
  }
  .courte {
    width: 60%;
  }
  .points {
    display: flex;
    gap: 4px;
    margin-top: auto;
  }
  .points i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }
</style>
