<script lang="ts">
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { openUrl } from "@tauri-apps/plugin-opener";
  import { onMount } from "svelte";
  import { classerLien } from "../editeur/liens";
  import { etat, ongletActif, pont, signaler } from "../etat.svelte";
  import { tr } from "../langue";
  import { mobile } from "../plateforme";
  import { diapositives, estOuverture } from "../presentation";
  import { afficher } from "../rendu";
  import Icone from "./Icone.svelte";

  const onglet = ongletActif();
  const diapos = onglet ? diapositives(pont.texte(onglet.id) ?? onglet.contenu) : [];
  let rang = $state(0);
  let commandes = $state(true);
  let repos: ReturnType<typeof setTimeout> | undefined;
  let scene: HTMLElement;

  const aller = (n: number) => (rang = Math.max(0, Math.min(diapos.length - 1, n)));
  const fermer = () => (etat.presentation = false);

  onMount(() => {
    if (diapos.length === 0) fermer();
    remuer();
    const arreterPleinEcran = mobile ? () => {} : pleinEcran();
    return () => {
      clearTimeout(repos);
      arreterPleinEcran();
    };
  });

  /** Passe la fenêtre en plein écran, et la rend comme elle était à la fin. */
  function pleinEcran(): () => void {
    const fenetre = getCurrentWindow();
    let avant = false;
    // Refusé par le système, le plein écran manque sans empêcher de présenter.
    const entree = (async () => {
      avant = await fenetre.isFullscreen();
      if (!avant) await fenetre.setFullscreen(true);
    })().catch(() => {});
    return () => void entree.then(() => (avant ? undefined : fenetre.setFullscreen(false))).catch(() => {});
  }

  /** Les commandes et le pointeur s'effacent quand la souris ne bouge plus. */
  function remuer() {
    commandes = true;
    clearTimeout(repos);
    repos = setTimeout(() => (commandes = false), 2500);
  }

  const PAS: Record<string, () => void> = {
    ArrowRight: () => aller(rang + 1),
    ArrowDown: () => aller(rang + 1),
    PageDown: () => aller(rang + 1),
    " ": () => aller(rang + 1),
    Enter: () => aller(rang + 1),
    ArrowLeft: () => aller(rang - 1),
    ArrowUp: () => aller(rang - 1),
    PageUp: () => aller(rang - 1),
    Backspace: () => aller(rang - 1),
    Home: () => aller(0),
    End: () => aller(diapos.length - 1),
    Escape: fermer,
  };

  function surTouche(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // Sur un bouton, Entrée et Espace gardent leur rôle.
    if ((e.key === "Enter" || e.key === " ") && e.target instanceof HTMLButtonElement) return;
    const pas = PAS[e.key];
    if (!pas) return;
    e.preventDefault();
    pas();
  }

  /** Au doigt, balayer vers la gauche avance, vers la droite recule. */
  let doigt: { x: number; y: number } | null = null;
  function poserDoigt(e: TouchEvent) {
    doigt = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }
  function leverDoigt(e: TouchEvent) {
    if (!doigt) return;
    const [dx, dy] = [e.changedTouches[0].clientX - doigt.x, e.changedTouches[0].clientY - doigt.y];
    doigt = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) aller(rang + (dx < 0 ? 1 : -1));
  }

  /** Donne à la diapositive la plus grande taille qui tient dans l'écran ; trop longue, elle défile. */
  function ajuster(zone: HTMLElement) {
    let echelle = 1.4;
    zone.style.setProperty("--echelle", String(echelle));
    while (echelle > 0.45 && zone.scrollHeight > scene.clientHeight - 24) {
      echelle -= 0.05;
      zone.style.setProperty("--echelle", String(echelle));
    }
  }

  function montrer(zone: HTMLElement, diapo: string) {
    let demande = 0;
    const rendre = async (markdown: string) => {
      if (!onglet) return;
      const actuelle = ++demande;
      const provisoire = document.createElement("div");
      await afficher(provisoire, markdown, onglet.espace, onglet.chemin).catch(signaler);
      await Promise.all([...provisoire.querySelectorAll("img")].map((image) => image.decode().catch(() => {})));
      if (actuelle !== demande) return;
      zone.replaceChildren(...provisoire.childNodes);
      scene.scrollTop = 0;
      ajuster(zone);
    };
    const redimensionner = () => ajuster(zone);
    window.addEventListener("resize", redimensionner);
    void rendre(diapo);
    return {
      update: (suivante: string) => void rendre(suivante),
      destroy() {
        demande++;
        window.removeEventListener("resize", redimensionner);
      },
    };
  }

  /** Un lien du web s'ouvre dans le navigateur ; les autres n'ont pas de sens pendant une présentation. */
  function surClic(e: MouseEvent) {
    const lien = e.target instanceof Element ? e.target.closest("a") : null;
    if (lien) {
      e.preventDefault();
      const cible = classerLien(lien.getAttribute("href") ?? "", "");
      if (cible.genre === "externe") openUrl(cible.url).catch(signaler);
      return;
    }
    if (window.getSelection()?.isCollapsed === false) return;
    aller(rang + (e.clientX < window.innerWidth / 4 ? -1 : 1));
  }
</script>

<svelte:window onkeydown={surTouche} />

<div class="voile" class:repos={!commandes} role="presentation" onpointermove={remuer}>
  <div class="cadre" role="dialog" aria-modal="true" aria-label={tr("Présentation")} tabindex="-1">
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="scene" bind:this={scene} onclick={surClic} ontouchstart={poserDoigt} ontouchend={leverDoigt}>
      {#if diapos.length > 0}
        <div class="diapo rendu-note" class:ouverture={estOuverture(diapos[rang])} aria-live="polite" use:montrer={diapos[rang]}></div>
      {/if}
    </div>
    <footer>
      <button title={tr("Précédente")} aria-label={tr("Précédente")} disabled={rang === 0} onclick={() => aller(rang - 1)}>
        <Icone nom="chevron-gauche" taille={16} />
      </button>
      <span>{rang + 1} / {diapos.length}</span>
      <button title={tr("Suivante")} aria-label={tr("Suivante")} disabled={rang === diapos.length - 1} onclick={() => aller(rang + 1)}>
        <Icone nom="chevron-droit" taille={16} />
      </button>
      <button title={tr("Quitter la présentation (Échap)")} aria-label={tr("Quitter la présentation")} onclick={fermer}>
        <Icone nom="croix" taille={14} />
      </button>
    </footer>
    <div class="progres" style:width="{diapos.length > 1 ? (rang / (diapos.length - 1)) * 100 : 100}%"></div>
  </div>
</div>

<style>
  .voile {
    position: fixed;
    inset: 0;
    z-index: 25;
    padding: 0 !important;
    background: var(--fond);
    background-image: var(--texture-page, none);
  }
  .repos {
    cursor: none;
  }
  .cadre {
    width: 100%;
    height: 100%;
    max-height: none !important;
    outline: none;
  }
  .scene {
    box-sizing: border-box;
    height: 100%;
    display: flex;
    overflow-y: auto;
    touch-action: pan-y pinch-zoom;
    padding: 12px 7vw;
  }
  .diapo {
    width: 100%;
    max-width: 1500px;
    margin: auto;
    font-size: calc(clamp(18px, 2.3vw, 44px) * var(--echelle, 1));
    user-select: text;
    -webkit-user-select: text;
  }
  .diapo.ouverture {
    text-align: center;
    font-size: calc(clamp(24px, 3.4vw, 64px) * var(--echelle, 1));
  }
  .diapo :global(:is(img, figure svg)) {
    max-height: 62vh;
    width: auto;
  }
  footer {
    position: absolute;
    right: 18px;
    bottom: 16px;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px;
    border: 1px solid var(--bord);
    border-radius: 9px;
    background: var(--fond-flottant);
    color: var(--texte-discret);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    transition: opacity 0.2s;
  }
  .repos footer:not(:focus-within) {
    opacity: 0;
  }
  footer button {
    display: grid;
    place-items: center;
    padding: 5px;
    border: none;
    background: transparent;
  }
  footer button:hover:enabled {
    background: var(--fond-survol);
  }
  .progres {
    position: absolute;
    left: 0;
    bottom: 0;
    height: 3px;
    background: var(--accent);
    transition: width 0.2s;
  }
</style>
