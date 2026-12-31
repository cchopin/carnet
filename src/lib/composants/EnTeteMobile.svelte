<script lang="ts">
  import { tr } from "../langue";
  import { nomDeBase, titre } from "../chemins";
  import { ecran } from "../ecran.svelte";
  import { etat, ongletActif, ouvrirPalette, pont, renommerChemin, renommerNoteOuverte, type VueEspace } from "../etat.svelte";
  import { appelerLeClavier } from "../clavier";
  import Icone from "./Icone.svelte";
  import IndicateurSynchro from "./IndicateurSynchro.svelte";

  const VUES: Record<VueEspace, string> = { accueil: tr("Accueil"), actions: tr("Actions ouvertes"), tags: tr("Tags"), carte: tr("Carte des notes") };

  const onglet = $derived(ongletActif());
  const nom = $derived(
    etat.vue !== "notes" ? VUES[etat.vue] : onglet ? titre(nomDeBase(onglet.chemin)) : tr("Accueil"),
  );
  let annule = false;

  function preparer(champ: HTMLInputElement) {
    annule = false;
    champ.focus();
    champ.select();
  }

  async function valider(saisie: string) {
    etat.renommage = false;
    if (!annule && onglet) await renommerChemin(onglet.espace, onglet.chemin, saisie);
    pont.saisir();
  }
</script>

<header>
  <button class="retour" onclick={() => (ecran.liste = true)}>
    <Icone nom="chevron-gauche" taille={20} />
    {tr("Notes")}
  </button>
  {#if etat.renommage && onglet && etat.vue === "notes"}
    <input
      type="text"
      aria-label={tr("Nouveau nom de la note")}
      enterkeyhint="done"
      value={nom}
      use:preparer
      onkeydown={(e) => {
        if (e.key === "Escape") annule = true;
        // Le relais prend le curseur au champ, et le garde pour la note pendant le renommage.
        if (e.key === "Enter") appelerLeClavier();
        if (e.key === "Escape") e.currentTarget.blur();
      }}
      onblur={(e) => void valider(e.currentTarget.value)}
    />
  {:else}
    <button class="nom" disabled={!onglet || etat.vue !== "notes"} aria-label={tr("Renommer la note")} onclick={renommerNoteOuverte}>
      {nom}
    </button>
  {/if}
  <IndicateurSynchro />
  <button class="plus" aria-label={tr("Toutes les commandes")} onclick={() => ouvrirPalette()}>
    <Icone nom="points" taille={20} />
  </button>
</header>

<style>
  header {
    display: flex;
    align-items: center;
    gap: 2px;
    flex-shrink: 0;
    height: 48px;
    padding: 0 4px;
    border-bottom: 1px solid var(--bord);
    background: var(--fond-lateral);
  }
  header button {
    border: none;
    background: transparent;
  }
  .retour,
  .plus {
    display: flex;
    align-items: center;
    flex-shrink: 0;
    height: 44px;
    padding: 0 8px 0 4px;
    color: var(--accent);
    font-size: 16px;
  }
  .plus {
    justify-content: center;
    width: 44px;
    padding: 0;
  }
  .nom,
  input {
    flex: 1;
    min-width: 0;
    height: 36px;
    font-size: 16px;
    font-weight: 600;
  }
  .nom {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .nom:disabled {
    opacity: 1;
  }
  /* La place manque pour le libellé : le voyant suffit, le nom complet reste lu par VoiceOver. */
  header :global(.indicateur) {
    min-width: 32px;
    height: 44px;
    margin: 0;
    justify-content: center;
  }
  header :global(.indicateur > span:not(.voyant):not(.rotation)) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
</style>
