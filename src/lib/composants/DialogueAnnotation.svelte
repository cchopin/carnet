<script lang="ts">
  import { onMount } from "svelte";
  import * as api from "../api";
  import { assezGrande, copieAnnotee, COULEURS, dessiner, type Outil, type Point, type Trace } from "../annotation";
  import { dossierParent } from "../chemins";
  import { enregistrer, enregistrerTout, etat, informer, pont, signaler, type ImageAnnotee } from "../etat.svelte";
  import { tr } from "../langue";
  import { mobile } from "../plateforme";
  import Icone, { type NomIcone } from "./Icone.svelte";

  const { image }: { image: ImageAnnotee } = $props();

  const OUTILS: { outil: Outil; nom: string; icone: NomIcone }[] = [
    { outil: "fleche", nom: tr("Flèche"), icone: "fleche" },
    { outil: "cadre", nom: tr("Cadre"), icone: "cadre" },
    { outil: "masque", nom: tr("Masquer"), icone: "masque" },
  ];
  const NOMS_COULEURS = [tr("Rouge"), tr("Orange"), tr("Vert"), tr("Bleu")];

  let dialogue: HTMLDivElement;
  let toile: HTMLCanvasElement;
  let fond: ImageBitmap | undefined;
  let prete = $state(false);
  let outil = $state<Outil>("fleche");
  let couleur = $state<string>(COULEURS[0]);
  let traces = $state.raw<Trace[]>([]);
  let annulees = $state.raw<Trace[]>([]);
  let enDessin = $state.raw<Trace | null>(null);
  let jeter = $state(false);
  let enCours = $state(false);
  const avecMasque = $derived(traces.some((t) => t.outil === "masque"));

  onMount(() => {
    // Sans cela, le clavier écrirait encore dans la note, derrière.
    dialogue.focus();
    void charger();
    return () => fond?.close();
  });

  async function charger() {
    try {
      fond = await createImageBitmap(new Blob([await api.lireImage(image.espace, image.chemin)]));
      toile.width = fond.width;
      toile.height = fond.height;
      prete = true;
    } catch (e) {
      etat.annotation = null;
      signaler(e);
    }
  }

  $effect(() => {
    const visibles = enDessin ? [...traces, enDessin] : traces;
    const ctx = prete ? toile.getContext("2d", { willReadFrequently: true }) : null;
    if (ctx && fond) dessiner(ctx, fond, visibles);
  });

  function situer(e: PointerEvent): Point {
    const cadre = toile.getBoundingClientRect();
    return { x: ((e.clientX - cadre.left) * toile.width) / cadre.width, y: ((e.clientY - cadre.top) * toile.height) / cadre.height };
  }

  function poser(e: PointerEvent) {
    if (!prete || enCours || enDessin || e.button !== 0) return;
    toile.setPointerCapture(e.pointerId);
    const ici = situer(e);
    enDessin = { outil, couleur, de: ici, a: ici };
  }

  function tirer(e: PointerEvent) {
    if (enDessin) enDessin = { ...enDessin, a: situer(e) };
  }

  function lacher() {
    // Six pixels à l'écran, quelle que soit la taille de l'image.
    const seuil = (6 * toile.width) / toile.getBoundingClientRect().width;
    if (enDessin && assezGrande(enDessin, seuil)) {
      traces = [...traces, enDessin];
      annulees = [];
    }
    enDessin = null;
  }

  function annuler() {
    const derniere = traces.at(-1);
    if (!derniere) return;
    traces = traces.slice(0, -1);
    annulees = [...annulees, derniere];
  }

  function retablir() {
    const derniere = annulees.at(-1);
    if (!derniere) return;
    annulees = annulees.slice(0, -1);
    traces = [...traces, derniere];
  }

  function fermer() {
    if (!enCours) etat.annotation = null;
  }

  async function octets(type: string): Promise<Uint8Array> {
    const copie = await new Promise<Blob | null>((ok) => toile.toBlob(ok, type, 0.92));
    if (!copie) throw new Error(tr("l'image annotée n'a pas pu être enregistrée"));
    return new Uint8Array(await copie.arrayBuffer());
  }

  /** Met l'original à la corbeille, sauf si une note s'en sert encore. */
  async function retirerOriginal() {
    await enregistrerTout();
    const retire = await api.jeterImage(image.espace, image.chemin);
    if (!retire) informer(tr("Image annotée. L'original est gardé : une note s'en sert encore."));
    else informer(mobile ? tr("Image annotée. L'original est supprimé.") : tr("Image annotée. L'original est à la corbeille."));
  }

  async function valider() {
    if (traces.length === 0 || enCours) return;
    enCours = true;
    try {
      const { nom, type } = copieAnnotee(image.chemin, tr("annotée"));
      const chemin = await api.enregistrerImage(image.espace, dossierParent(image.note), nom, await octets(type));
      if (!pont.remplacerImage(image.onglet, image.src, image.position, chemin)) {
        throw new Error(tr("la note a changé : l'image annotée est enregistrée dans {0}, sans y être affichée", chemin));
      }
      await enregistrer(image.onglet);
      if (jeter) await retirerOriginal();
      etat.annotation = null;
    } catch (e) {
      signaler(e);
    } finally {
      enCours = false;
    }
  }

  function surTouche(e: KeyboardEvent) {
    if (e.key === "Escape") {
      // Un dessin commencé n'est pas perdu sur une touche : Échap en retire d'abord les traces.
      if (traces.length > 0) annuler();
      else fermer();
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) retablir();
      else annuler();
    }
  }
</script>

<svelte:window onkeydown={surTouche} />

<div class="voile">
  <div bind:this={dialogue} class="dialogue" role="dialog" aria-modal="true" aria-label={tr("Annoter l'image")} tabindex="-1">
    <div class="outils">
      <div class="groupe" role="group" aria-label={tr("Outil")}>
        {#each OUTILS as { outil: choix, nom, icone } (choix)}
          <button class:actif={outil === choix} aria-pressed={outil === choix} onclick={() => (outil = choix)}><Icone nom={icone} taille={15} />{nom}</button>
        {/each}
      </div>
      <div class="groupe couleurs" role="group" aria-label={tr("Couleur")} class:inactif={outil === "masque"}>
        {#each COULEURS as choix, i (choix)}
          <button
            class="pastille"
            class:actif={couleur === choix}
            style:--teinte={choix}
            aria-pressed={couleur === choix}
            aria-label={NOMS_COULEURS[i]}
            title={NOMS_COULEURS[i]}
            disabled={outil === "masque"}
            onclick={() => (couleur = choix)}
          ></button>
        {/each}
      </div>
      <div class="groupe">
        <button title={tr("Annuler la dernière annotation")} aria-label={tr("Annuler la dernière annotation")} disabled={traces.length === 0} onclick={annuler}><Icone nom="annuler" taille={15} /></button>
        <button class="retablir" title={tr("Rétablir")} aria-label={tr("Rétablir")} disabled={annulees.length === 0} onclick={retablir}><Icone nom="annuler" taille={15} /></button>
      </div>
      <span class="pousse"></span>
      <button onclick={fermer} disabled={enCours}>{tr("Annuler")}</button>
      <button class="principal" onclick={() => void valider()} disabled={traces.length === 0 || enCours}>{tr("Enregistrer")}</button>
    </div>
    <div class="plan">
      <canvas bind:this={toile} class:prete onpointerdown={poser} onpointermove={tirer} onpointerup={lacher} onpointercancel={() => (enDessin = null)}></canvas>
    </div>
    <div class="suite">
      <label><input type="checkbox" bind:checked={jeter} />{mobile ? tr("Supprimer l'image d'origine") : tr("Mettre l'image d'origine à la corbeille")}</label>
      {#if avecMasque && !jeter}
        <span class="attention">{tr("Sans cela, l'original reste dans l'espace, sans masque, et part avec lui à la synchronisation.")}</span>
      {:else if avecMasque}
        <span>{tr("Si l'original a déjà été synchronisé, il reste dans l'historique du dépôt.")}</span>
      {/if}
    </div>
  </div>
</div>

<style>
  .voile {
    position: fixed;
    inset: 0;
    z-index: 12;
    display: grid;
    place-items: center;
    padding: 24px;
    background: rgba(0, 0, 0, 0.45);
  }
  .dialogue {
    width: min(1100px, 100%);
    height: min(820px, 100%);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: var(--fond);
    border: 1px solid var(--bord);
    border-radius: 12px;
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.3);
    outline: none;
  }
  .outils,
  .suite {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
    padding: 10px 14px;
  }
  .outils {
    border-bottom: 1px solid var(--bord);
  }
  .suite {
    min-height: 44px;
    border-top: 1px solid var(--bord);
    color: var(--texte-discret);
    font-size: 12px;
  }
  .suite label {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--texte);
  }
  .attention {
    color: var(--erreur-texte);
  }
  .groupe {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .groupe button {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .groupe button.actif:not(.pastille) {
    border-color: var(--accent);
    background: var(--accent-doux);
    color: var(--accent);
  }
  .couleurs.inactif {
    opacity: 0.35;
  }
  .groupe .pastille {
    width: 22px;
    height: 22px;
    padding: 0;
    border: 3px solid var(--fond);
    border-radius: 50%;
    background: var(--teinte);
  }
  .groupe .pastille.actif {
    box-shadow: 0 0 0 2px var(--teinte);
  }
  .retablir {
    transform: scaleX(-1);
  }
  .pousse {
    flex: 1;
  }
  .plan {
    flex: 1;
    min-height: 0;
    display: grid;
    place-items: center;
    padding: 14px;
    background: var(--fond-lateral);
  }
  canvas {
    max-width: 100%;
    max-height: 100%;
    min-width: 0;
    min-height: 0;
    visibility: hidden;
    cursor: crosshair;
    touch-action: none;
    box-shadow: 0 1px 8px rgba(0, 0, 0, 0.25);
  }
  canvas.prete {
    visibility: visible;
  }
  @media (max-width: 700px) {
    .voile {
      padding: 0;
    }
    .dialogue {
      height: 100%;
      border: none;
      border-radius: 0;
      padding-top: env(safe-area-inset-top);
      padding-bottom: env(safe-area-inset-bottom);
    }
    .groupe .pastille {
      width: 30px;
      height: 30px;
    }
    /* Annuler et Enregistrer restent ensemble, sous les outils. */
    .pousse {
      flex-basis: 100%;
      height: 0;
      margin-top: -8px;
    }
    .pousse ~ button {
      flex: 1;
    }
  }
</style>
