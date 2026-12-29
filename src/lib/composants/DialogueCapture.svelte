<script lang="ts">
  // Capture rapide sur téléphone : la petite fenêtre du bureau, dans la page.
  import Capture from "../../Capture.svelte";
  import { etat } from "../etat.svelte";

  const fermer = () => (etat.dialogueCapture = false);
</script>

<div class="voile" role="presentation" onclick={fermer}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="cadre" onclick={(e) => e.stopPropagation()}><Capture dansLaPage={fermer} /></div>
</div>

<style>
  .voile {
    position: fixed;
    inset: 0;
    z-index: 10;
    display: flex;
    align-items: flex-start;
    justify-content: center;
    background: rgba(0, 0, 0, 0.35);
  }
  .cadre {
    width: 100%;
    height: 260px;
    margin-top: env(safe-area-inset-top);
    border-radius: 12px;
    overflow: hidden;
  }
</style>
