<script lang="ts">
  // Mise en forme sous le pouce : un téléphone n'a ni raccourcis clavier ni barre de menus.
  import { tr } from "../langue";
  import { pont } from "../etat.svelte";
  import Icone, { type NomIcone } from "./Icone.svelte";

  const OUTILS: { genre: string; nom: string; icone?: NomIcone; signe?: string }[] = [
    { genre: "titre", nom: tr("Titre"), signe: "#" },
    { genre: "gras", nom: tr("Gras"), signe: "B" },
    { genre: "italique", nom: tr("Italique"), signe: "I" },
    { genre: "case", nom: tr("Case à cocher"), icone: "case" },
    { genre: "puce", nom: tr("Liste"), icone: "liste" },
    { genre: "lien", nom: tr("Lien vers une note"), icone: "lien" },
    { genre: "code", nom: tr("Code"), icone: "code" },
    { genre: "annuler", nom: tr("Annuler"), icone: "annuler" },
  ];

  let choix: HTMLInputElement;
</script>

<div class="outils" role="toolbar" aria-label={tr("Mise en forme")}>
  {#each OUTILS as outil (outil.genre)}
    <!-- L'appui ne prend pas le focus : sinon le clavier se refermerait à chaque bouton. -->
    <button class={outil.genre} aria-label={outil.nom} onpointerdown={(e) => e.preventDefault()} onclick={() => pont.formater(outil.genre)}>
      {#if outil.icone}<Icone nom={outil.icone} taille={20} />{:else}{outil.signe}{/if}
    </button>
  {/each}
  <button aria-label={tr("Joindre une image ou un fichier")} onclick={() => choix.click()}><Icone nom="image" taille={20} /></button>
  <input
    bind:this={choix}
    type="file"
    multiple
    hidden
    onchange={() => {
      pont.joindre([...(choix.files ?? [])]);
      choix.value = "";
    }}
  />
</div>

<style>
  .outils {
    display: flex;
    flex-shrink: 0;
    overflow-x: auto;
    scrollbar-width: none;
    padding: 0 4px;
    border-top: 1px solid var(--bord);
    background: var(--fond-lateral);
  }
  button {
    display: grid;
    place-items: center;
    flex: 1 0 40px;
    height: 44px;
    padding: 0;
    border: none;
    background: transparent;
    font-size: 17px;
  }
  .gras {
    font-weight: 700;
  }
  .italique {
    font-style: italic;
    font-family: Georgia, serif;
  }
</style>
